import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { Session, request } from './store'
import { currentSession, scopeFor } from './uploadDraft'
import {
  locate,
  secureLocation,
  localAddress,
  preciseRange,
  validFix,
  type Duration,
  type LocationSnapshot,
  type Point,
} from './location'

type ShareState = {
  supported: boolean
  geocoder: boolean
  activeUntil: number
  mine: Point | null
  other: Point | null
  pendingStop: boolean
  busy: '' | 'start' | 'update' | 'stop'
  error: string
  authorized: boolean
  useTencent: boolean
}
const empty: ShareState = {
  supported: false,
  geocoder: false,
  activeUntil: 0,
  mine: null,
  other: null,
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
  private version = ''
  private newest = 0
  private serial = 0
  private revision = 0
  private received = 0
  private tick = 0
  private stopInMemory = false
  private nextUpdate = 0
  private nextStop = 0
  private timer = 0
  private destroyed = false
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
    const { activeUntil, mine, other } = this.state
    const patch: Partial<ShareState> = {}
    if (mine && mine.expiresAt <= now) patch.mine = null
    if (other && other.expiresAt <= now) patch.other = null
    if (activeUntil && activeUntil <= now) {
      sessionStorage.removeItem(this.key)
      Object.assign(patch, { mine: null, activeUntil: 0, authorized: false, useTencent: false })
    }
    if (Object.keys(patch).length) this.change(patch)
    const next = Math.min(
      ...[activeUntil, mine?.expiresAt ?? 0, other?.expiresAt ?? 0].filter((t) => t > now),
    )
    if (Number.isFinite(next)) this.timer = window.setTimeout(this.expire, next - now + 1)
  }
  attach() {
    const storage = (e: StorageEvent) => {
      if (e.key === this.stopKey && e.newValue) {
        this.epoch++
        sessionStorage.removeItem(this.key)
        this.change({ authorized: false, pendingStop: true, mine: null, busy: '', useTencent: false })
      }
    }
    const visibility = () => {
      this.expire()
      if (document.hidden) this.change({ other: null, mine: null })
    }
    window.addEventListener('storage', storage)
    document.addEventListener('visibilitychange', visibility)
    this.destroyed = false
    return () => {
      this.destroyed = true
      this.epoch++
      clearTimeout(this.timer)
      window.removeEventListener('storage', storage)
      document.removeEventListener('visibilitychange', visibility)
    }
  }
  forget() {
    this.epoch++
    sessionStorage.removeItem(this.key)
    localStorage.removeItem(this.stopKey)
    this.change(empty)
  }
  receive(snapshot: LocationSnapshot | undefined, started: number) {
    if (!this.current() || !this.secure) return
    if (!snapshot) {
      if (this.state.supported) {
        this.epoch++
        sessionStorage.removeItem(this.key)
        this.change({ ...empty, pendingStop: !!localStorage.getItem(this.stopKey) })
      }
      return
    }
    if (
      snapshot.serverNow < this.newest ||
      (snapshot.serverNow === this.newest && snapshot.serial <= this.serial)
    )
      return
    this.newest = snapshot.serverNow
    this.serial = snapshot.serial
    this.revision = snapshot.revision
    this.version = snapshot.version
    // Convert deadlines to the phone's clock. Counting network time towards
    // expiry avoids extending the life of a delayed response.
    const offset = started - snapshot.serverNow
    const now = Date.now()
    this.received = now
    this.tick = performance.now()
    const point = (p: Point | null) =>
      !document.hidden && p && p.expiresAt + offset > now
        ? { ...p, updatedAt: p.updatedAt + offset, expiresAt: p.expiresAt + offset }
        : null
    const pendingStop = this.stopInMemory || !!localStorage.getItem(this.stopKey)
    const activeUntil =
      snapshot.activeUntil && snapshot.activeUntil + offset > now ? snapshot.activeUntil + offset : 0
    const consent = sessionStorage.getItem(this.key)
    const authorized =
      !!activeUntil &&
      !pendingStop &&
      (consent === snapshot.version || consent === snapshot.version + ':address')
    if (!authorized && consent) sessionStorage.removeItem(this.key)
    this.change({
      supported: true,
      geocoder: snapshot.geocoder,
      activeUntil,
      authorized,
      useTencent: authorized && consent === snapshot.version + ':address',
      mine: pendingStop ? null : point(snapshot.mine),
      other: point(snapshot.other),
      pendingStop,
    })
    this.expire()
    if (this.state.busy || document.hidden || !navigator.onLine) return
    if (pendingStop) {
      if (now >= this.nextStop) void this.stop()
    } else if (authorized && now >= this.nextUpdate) {
      if (!this.nextUpdate && this.state.mine) this.nextUpdate = this.state.mine.updatedAt + 60000
      if (now >= this.nextUpdate) void this.publish(false)
    }
  }

  async publish(interactive: boolean, start?: { duration: Duration; address: boolean }) {
    if (
      !this.current() ||
      !this.secure ||
      !this.state.supported ||
      this.state.pendingStop ||
      this.state.busy
    )
      return
    if (!start && !this.state.authorized) return
    const op = ++this.epoch
    const version = this.version
    const revision = start ? undefined : this.revision
    const active = () => this.epoch === op && this.current() && !localStorage.getItem(this.stopKey)
    const check = () => {
      if (!active() || version !== this.version || document.hidden || (!start && !this.state.authorized))
        throw Error('定位已取消，请在前台重新操作。')
      if (!navigator.onLine) throw Error('网络已断开，恢复后可再次更新。')
    }
    const action = start ? 'start' : 'update'
    const useTencent = start ? start.address : this.state.useTencent
    this.nextUpdate = Date.now() + 60000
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
          const result = await this.send<{ address: string }>(
            'address',
            { latitude, longitude, version },
            this.session,
          )
          address = result.address
        } catch {
          /* Coordinates remain usable if the provider is unavailable. */
        }
        check()
      }
      if (!validFix(fix)) throw Error('定位已过时，请重试。')
      const started = Date.now()
      sending = true
      const snapshot = await this.send<LocationSnapshot>(
        'location',
        { action, version, revision, latitude, longitude, accuracy, address, duration: start?.duration },
        this.session,
      )
      if (!active()) return
      if (start) {
        try {
          sessionStorage.setItem(this.key, snapshot.version + (useTencent ? ':address' : ''))
        } catch {
          await this.stop('无法保存本次授权，已取消共享。请检查设备可用存储空间。')
          return
        }
      }
      this.nextUpdate = Date.now() + 60000
      this.receive(snapshot, started)
      if (this.version !== snapshot.version) sessionStorage.removeItem(this.key)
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
    sessionStorage.removeItem(this.key)
    try {
      localStorage.setItem(this.stopKey, '1')
    } catch {
      // Even if storage is full, revoke immediately and retry while this page is open.
      this.stopInMemory = true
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
      const snapshot = await this.send<LocationSnapshot>('location', { action: 'stop' }, this.session)
      if (op !== this.epoch || !this.current()) return
      this.stopInMemory = false
      localStorage.removeItem(this.stopKey)
      this.receive(snapshot, started)
      this.change({ pendingStop: false, error: reason })
    } catch {
      if (op === this.epoch)
        this.change({ error: '本机已停止定位，撤回尚未送达。联网后会重试，对方的旧位置最多保留 3 分钟。' })
    } finally {
      if (op === this.epoch) this.change({ busy: '' })
    }
  }
}

export function useSharing(session: Session | null, send: typeof request) {
  const controller = useMemo(() => new LocationController(session, send), [session?.token])
  const state = useSyncExternalStore(controller.subscribe, controller.get)
  useEffect(() => controller.attach(), [controller])
  return { controller, ...state }
}
