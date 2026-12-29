import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { AutoUpdates, type Runner } from './locationAuto'
import type { Session, request } from './store'
import { currentSession, scopeFor } from './uploadDraft'
import {
  locate,
  secureLocation,
  localAddress,
  preciseRange,
  validFix,
  type Duration,
  type ShareMode,
  type LocationSnapshot,
  type Point,
} from './location'

type ShareState = {
  supported: boolean
  geocoder: boolean
  activeUntil: number
  mine: Point | null
  other: Point | null
  otherUntil: number
  pendingStop: boolean
  busy: '' | 'start' | 'update' | 'stop' | 'mode'
  mode: ShareMode
  runner: Runner
  legacy: boolean
  error: string
  authorized: boolean
  useTencent: boolean
}
const empty: ShareState = {
  supported: false,
  mode: 'manual',
  legacy: false,
  runner: 'off',
  geocoder: false,
  activeUntil: 0,
  mine: null,
  other: null,
  otherUntil: 0,
  pendingStop: false,
  busy: '',
  error: '',
  authorized: false,
  useTencent: false,
}

// One controller per authenticated session. Only the consent version and an
// outstanding revocation flag may outlive the page. A point is never a record.
class LocationController {
  private state = empty
  private listeners = new Set<() => void>()
  private epoch = 0
  private latest?: Omit<LocationSnapshot, 'mine' | 'other'>
  private view?: symbol
  private received = 0
  private tick = 0
  private stopInMemory = ''
  private nextStop = 0
  private timer = 0
  private destroyed = false
  private displayed: Record<'mine' | 'other', string | null> = { mine: null, other: null }
  private reading = false
  private nextRead = 0
  private auto = new AutoUpdates(
    (runner) => this.change({ runner }),
    () => this.automatic(),
    (version) => {
      if (this.latest?.version === version) void this.stop('已从系统停止共享。')
    },
  )
  private key: string
  private stopKey: string
  readonly secure: boolean
  constructor(
    private session: Session | null,
    private send: typeof request,
  ) {
    this.secure = !!session && secureLocation(session.base)
    this.key = 'location:' + JSON.stringify(scopeFor(session, 'me'))
    this.stopKey = this.key + ':stop'
    if (session && localStorage.getItem(this.stopKey)) this.state = { ...empty, pendingStop: true }
  }
  get = () => this.state
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private change(patch: Partial<ShareState>) {
    if (this.destroyed) return
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
  private current() {
    return (
      !this.destroyed && !!this.session && currentSession(scopeFor(this.session, 'me'), this.session.token)
    )
  }
  private expire = () => {
    clearTimeout(this.timer)
    // Turning the clock back while offline must not keep an old fix visible.
    const now = Math.max(Date.now(), this.received + performance.now() - this.tick)
    const { activeUntil, mine, other, otherUntil } = this.state
    const patch: Partial<ShareState> = {}
    if (mine && mine.expiresAt <= now) patch.mine = null
    if (other && other.expiresAt <= now) patch.other = null
    if (otherUntil && otherUntil <= now) {
      patch.otherUntil = 0
      patch.other = null
    }
    if (activeUntil && activeUntil <= now) {
      sessionStorage.removeItem(this.key)
      this.auto.end()
      Object.assign(patch, {
        mine: null,
        activeUntil: 0,
        authorized: false,
        useTencent: false,
        mode: 'manual',
      })
    }
    if (Object.keys(patch).length) this.change(patch)
    const next = Math.min(
      ...[activeUntil, otherUntil, mine?.expiresAt ?? 0, other?.expiresAt ?? 0].filter((t) => t > now),
    )
    if (Number.isFinite(next)) this.timer = window.setTimeout(this.expire, next - now + 1)
  }
  attach() {
    const storage = (e: StorageEvent) => {
      if (e.key === this.stopKey && e.newValue) {
        this.epoch++
        this.auto.end()
        sessionStorage.removeItem(this.key)
        this.change({ authorized: false, pendingStop: true, mine: null, busy: '', useTencent: false })
      }
    }
    const visibility = () => {
      this.expire()
      if (document.hidden) this.change({ other: null, mine: null })
      this.auto.wake()
    }
    window.addEventListener('online', this.auto.wake)
    window.addEventListener('storage', storage)
    document.addEventListener('visibilitychange', visibility)
    this.destroyed = false
    return () => {
      this.destroyed = true
      this.epoch++
      this.auto.end(false)
      clearTimeout(this.timer)
      window.removeEventListener('online', this.auto.wake)
      window.removeEventListener('storage', storage)
      document.removeEventListener('visibilitychange', visibility)
    }
  }
  forget() {
    this.epoch++
    this.auto.end(true, this.latest?.version)
    sessionStorage.removeItem(this.key)
    localStorage.removeItem(this.stopKey)
    this.latest = undefined
    this.change(empty)
  }
  // A location panel may read points while it is on screen. The rest of the
  // app only needs to know whether a fresh location is available.
  enter() {
    const view = (this.view = Symbol())
    return () => {
      if (this.view !== view) return
      this.view = undefined
      this.change({ mine: null, other: null })
    }
  }

  receive(snapshot: LocationSnapshot | undefined, started: number, explicitAuto = false) {
    if (!this.current() || !this.secure) return
    // Older servers cannot retain the fix for the agreed sharing period.
    if (!snapshot || !('mode' in snapshot)) {
      if (this.state.supported) {
        this.epoch++
        this.auto.end()
        this.latest = undefined
        sessionStorage.removeItem(this.key)
        this.change({ ...empty, pendingStop: !!localStorage.getItem(this.stopKey) })
      }
      return
    }
    const { mine, other, ...status } = snapshot
    const last = this.latest
    const fresh =
      !last ||
      status.serverNow > last.serverNow ||
      (status.serverNow === last.serverNow && status.serial > last.serial)
    if (!fresh && !mine && !other) return
    // A status poll can overtake a user-requested response. Accept a delayed
    // point only if the most recent status still names that exact point.
    const latest = fresh || !last ? status : last
    this.latest = latest
    const offset = started - status.serverNow
    const now = Date.now()
    this.received = now
    this.tick = performance.now()
    const point = (side: 'mine' | 'other', p?: Point | null) => {
      const ref = side === 'mine' ? 'mineRef' : 'otherRef'
      if (!this.view || document.hidden || !latest[ref]) return null
      if (!p || status[ref] !== latest[ref]) {
        // Keep the map in place while fetching a moved pin, but never carry
        // a coordinate into a different or revoked grant.
        const deadline = side === 'mine' ? 'activeUntil' : 'otherExpiresAt'
        return last?.[deadline] === latest[deadline] ? this.state[side] : null
      }
      if (p.expiresAt + offset <= now) return null
      this.displayed[side] = latest[ref]
      return { ...p, updatedAt: p.updatedAt + offset, expiresAt: p.expiresAt + offset }
    }
    const deadline = (time: number) => (time && time + offset > now ? time + offset : 0)
    const activeUntil = fresh ? deadline(status.activeUntil) : this.state.activeUntil
    const otherUntil = fresh ? deadline(status.otherExpiresAt) : this.state.otherUntil
    const pendingStop = !!this.stopInMemory || !!localStorage.getItem(this.stopKey)
    const consent = sessionStorage.getItem(this.key)
    const grant = latest.version + (latest.mode === 'auto' ? ':auto' : '')
    const authorized =
      !!activeUntil &&
      !latest.legacy &&
      !pendingStop &&
      (consent === grant || consent === grant + ':address')
    if (!authorized && consent) sessionStorage.removeItem(this.key)
    this.change({
      supported: true,
      geocoder: latest.geocoder,
      activeUntil,
      otherUntil,
      authorized,
      mode: latest.mode,
      legacy: latest.legacy,
      useTencent: authorized && consent === grant + ':address',
      mine: !pendingStop && activeUntil ? point('mine', mine) : null,
      other: otherUntil ? point('other', other) : null,
      pendingStop,
    })
    this.expire()
    if (this.state.authorized && latest.mode === 'auto' && this.session) {
      void this.auto.begin(
        this.session,
        latest.version,
        this.state.activeUntil - now,
        this.state.useTencent,
        Math.max(0, latest.serverNow - latest.mineUpdatedAt),
        explicitAuto,
      )
      this.auto.wake()
    } else {
      this.auto.end()
      if (!pendingStop && activeUntil && latest.mode === 'auto' && !this.state.busy)
        this.auto.inspectOrphan(latest.version)
    }
    // A visible map follows new points. Reading the other person's update
    // must never cause a GPS lookup or write on this phone.
    if (
      this.view &&
      !document.hidden &&
      !this.reading &&
      !this.state.busy &&
      now >= this.nextRead &&
      ((!pendingStop &&
        activeUntil &&
        latest.mineRef &&
        (!this.state.mine || latest.mineRef !== this.displayed.mine)) ||
        (otherUntil && latest.otherRef && (!this.state.other || latest.otherRef !== this.displayed.other)))
    )
      void this.readMap()

    if (pendingStop && !this.state.busy && !document.hidden && navigator.onLine && now >= this.nextStop)
      void this.stop()
  }

  private async readMap() {
    const view = this.view
    const since = Date.now()
    this.reading = true
    try {
      const snapshot = await this.send<LocationSnapshot>('location', undefined, this.session)
      if (this.view === view && !document.hidden && this.current()) this.receive(snapshot, since)
    } catch {
      this.nextRead = Date.now() + 4000
    } finally {
      this.reading = false
    }
  }

  private async automatic() {
    this.expire()
    if (
      !this.current() ||
      this.state.busy ||
      !this.state.authorized ||
      this.state.mode !== 'auto' ||
      document.hidden ||
      !navigator.onLine
    )
      return
    // Recheck the grant before asking the OS, including after sleep or a lost connection.
    const op = this.epoch
    const version = this.latest?.version
    const started = Date.now()
    try {
      const snapshot = await this.send<LocationSnapshot>('location?status=1', undefined, this.session)
      if (op !== this.epoch || !this.current()) return
      this.receive(snapshot, started)
      if (
        this.latest?.version === version &&
        !document.hidden &&
        this.state.mode === 'auto' &&
        this.state.authorized &&
        !this.state.busy
      )
        await this.publish(false, undefined, true)
    } catch {
      if (op === this.epoch) this.change({ error: '自动更新未成功，仍显示上次位置。' })
    }
  }

  async refresh(interactive: boolean) {
    if (
      !this.current() ||
      !this.secure ||
      !this.view ||
      !this.state.supported ||
      document.hidden ||
      this.state.busy
    )
      return
    const started = Date.now()
    const op = this.epoch
    const view = this.view
    const version = this.latest?.version
    const update = this.state.authorized && (interactive || this.state.mode === 'manual')
    const snapshot = await this.send<LocationSnapshot>('location', undefined, this.session)
    if (this.view !== view || this.epoch !== op || !this.current() || document.hidden) return
    this.receive(snapshot, started)
    if (update && this.state.authorized && version === this.latest?.version) await this.publish(interactive)
  }

  // Also used for an explicitly requested photo check-in. Looking up a name
  // never grants sharing permission or publishes a point.
  async lookup(latitude: number, longitude: number): Promise<string> {
    if (!this.secure || !this.current() || !this.latest?.geocoder || document.hidden) return ''
    const result = await this.send<{ address: string }>(
      'address',
      { latitude, longitude, version: this.latest.version },
      this.session,
    )
    return this.current() ? result.address : ''
  }

  private saveGrant(snapshot: LocationSnapshot, address: boolean) {
    sessionStorage.setItem(
      this.key,
      snapshot.version + (snapshot.mode === 'auto' ? ':auto' : '') + (address ? ':address' : ''),
    )
  }

  async switchMode(mode: ShareMode) {
    if (
      !this.current() ||
      !this.latest ||
      !this.state.authorized ||
      this.state.pendingStop ||
      this.state.mode === mode ||
      (this.state.busy && this.state.busy !== 'update')
    )
      return
    const op = ++this.epoch
    const { version, revision } = this.latest
    const address = this.state.useTencent
    const started = Date.now()
    if (mode === 'manual') {
      sessionStorage.removeItem(this.key)
      this.auto.end()
    }
    this.change({ busy: 'mode', error: '' })
    try {
      const snapshot = await this.send<LocationSnapshot>(
        'location',
        { action: 'mode', mode, version, revision },
        this.session,
      )
      if (op !== this.epoch || !this.current()) return
      this.saveGrant(snapshot, address)
      this.receive(snapshot, started, mode === 'auto')
    } catch {
      if (op === this.epoch) await this.stop('未能确认新模式，已停止共享，请重新开启。')
    } finally {
      if (op === this.epoch) this.change({ busy: '' })
    }
  }

  async publish(
    interactive: boolean,
    start?: { duration: Duration; address: boolean; mode: ShareMode },
    automatic = false,
  ) {
    if (
      !this.current() ||
      !this.secure ||
      !this.state.supported ||
      !this.latest ||
      this.state.pendingStop ||
      this.state.busy
    )
      return
    if (!start && !this.state.authorized) return
    const op = ++this.epoch
    const view = this.view
    const version = this.latest.version
    const revision = start ? undefined : this.latest.revision
    const active = () => this.epoch === op && this.current() && !localStorage.getItem(this.stopKey)
    const check = () => {
      if (
        !active() ||
        version !== this.latest?.version ||
        (!interactive && !automatic && this.view !== view) ||
        (automatic && this.state.mode !== 'auto') ||
        document.hidden ||
        (!start && !this.state.authorized)
      )
        throw Error('定位已取消，请在前台重新操作。')
      if (!navigator.onLine) throw Error('网络已断开，恢复后可再次更新。')
    }
    const action = start ? 'start' : 'update'
    const useTencent = start ? start.address : this.state.useTencent
    this.change({ busy: action, error: '' })
    let sending = false
    try {
      check()
      const fix = await locate(interactive)
      check()
      if (!validFix(fix)) throw Error('没有获取到近期的有效位置，请重试。')
      const { latitude, longitude, accuracy } = fix
      let address = await localAddress(fix)
      check()
      if (!address && useTencent && this.state.geocoder && accuracy <= preciseRange) {
        try {
          address = await this.lookup(latitude, longitude)
        } catch {
          /* Coordinates remain usable if the provider is unavailable. */
        }
        check()
      }
      if (!validFix(fix)) throw Error('定位已过时，请重试。')
      const started = Date.now()
      sending = true
      const snapshot = await this.send<LocationSnapshot>(
        automatic && !this.view ? 'location?status=1' : 'location',
        {
          action: automatic ? 'auto' : action,
          version,
          revision,
          latitude,
          longitude,
          accuracy,
          address,
          duration: start?.duration,
          mode: start?.mode,
        },
        this.session,
      )
      if (!active()) return
      if (start) {
        try {
          this.saveGrant(snapshot, useTencent)
        } catch {
          await this.stop('无法保存本次授权，已取消共享。请检查设备可用存储空间。')
          return
        }
      }
      this.receive(snapshot, started, start?.mode === 'auto')
      if (!start) this.auto.sent()
      if (this.latest?.version !== snapshot.version) sessionStorage.removeItem(this.key)
    } catch (e) {
      if (!active()) return
      const denied = (e as { code?: string })?.code === 'denied'
      const message = e instanceof Error ? e.message : '暂时无法定位，请重试。'
      if ((denied && !start) || (start && sending && !(e as { code?: string })?.code)) {
        await this.stop(denied ? '定位权限已撤销，已停止共享。' : '开启结果未确认，已取消共享，请重试。')
      } else this.change({ error: message })
    } finally {
      if (op === this.epoch) this.change({ busy: '' })
    }
  }

  async stop(reason = '') {
    if (!this.current() || this.state.busy === 'stop') return
    const op = ++this.epoch
    // A delayed offline withdrawal must not stop a later grant. An
    // unacknowledged start has no known grant version yet.
    const marker =
      this.stopInMemory ||
      localStorage.getItem(this.stopKey) ||
      (this.state.activeUntil && this.state.busy !== 'start' && this.latest?.version) ||
      '1'
    const version = marker === '1' ? undefined : marker
    this.auto.end(true, version ?? this.latest?.version)
    sessionStorage.removeItem(this.key)
    try {
      localStorage.setItem(this.stopKey, marker)
    } catch {
      // Even if storage is full, revoke immediately and retry while this page is open.
      this.stopInMemory = marker
    }
    this.change({
      mine: null,
      pendingStop: true,
      authorized: false,
      useTencent: false,
      busy: 'stop',
      error: '',
    })
    const started = Date.now()
    this.nextStop = started + 10000
    try {
      if (!navigator.onLine) throw Error()
      const snapshot = await this.send<LocationSnapshot>(
        'location?status=1',
        { action: 'stop', version },
        this.session,
      )
      if (op !== this.epoch || !this.current()) return
      this.stopInMemory = ''
      localStorage.removeItem(this.stopKey)
      this.receive(snapshot, started)
      this.change({ pendingStop: false, error: reason })
    } catch (e) {
      if (op !== this.epoch) return
      if (version && (e as { code?: string })?.code === 'CONFLICT') {
        this.stopInMemory = ''
        localStorage.removeItem(this.stopKey)
        this.change({ pendingStop: false, activeUntil: 0, error: reason })
      } else
        this.change({
          error: '本机已停止定位。联网后将重试撤回，在送达或授权到期前，对方仍可看到上次位置。',
        })
    } finally {
      if (op === this.epoch) this.change({ busy: '' })
    }
  }
}

export function useSharing(session: Session | null, send: typeof request) {
  const controller = useMemo(() => new LocationController(session, send), [session?.token])
  const state = useSyncExternalStore(controller.subscribe, controller.get)
  useEffect(() => controller.attach(), [controller])
  return { controller, ...state, otherAvailable: !!state.otherUntil }
}
