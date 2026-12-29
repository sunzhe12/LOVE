import { randomUUID } from 'node:crypto'
import { ApiError, check, keys, string } from './validation.mjs'

// An old client did not ask for permission to keep a point until the
// sharing deadline, so its entire session retains the shorter lifetime.
const legacyMaxAge = 3 * 60_000
const fields = ['action', 'version', 'latitude', 'longitude', 'accuracy', 'address']

export function checkCoordinates({ latitude, longitude }) {
  check(Number.isFinite(latitude) && Math.abs(latitude) <= 90, '纬度无效')
  check(Number.isFinite(longitude) && Math.abs(longitude) <= 180, '经度无效')
}

// Only a new start can extend the deadline. No history of coordinates.
class Share {
  version = randomUUID()
  revision = 0
  mode = null
  activeUntil = 0
  point = null
  ref = null
  timer

  stop() {
    clearTimeout(this.timer)
    this.version = randomUUID()
    this.revision = 0
    this.mode = null
    this.activeUntil = 0
    this.point = null
    this.ref = null
  }

  expire(now) {
    if (this.activeUntil && this.activeUntil <= now) this.stop()
    else if (this.point && this.point.expiresAt <= now) {
      this.point = null
      this.ref = null
    }
  }

  schedule() {
    clearTimeout(this.timer)
    if (!this.activeUntil) return
    const deadline = this.point?.expiresAt ?? this.activeUntil
    this.timer = setTimeout(
      () => {
        this.expire(Date.now())
        this.schedule()
      },
      Math.max(1, deadline - Date.now()),
    ).unref()
  }

  checkVersion(version) {
    check(typeof version === 'string' && version.length === 36, '请提供位置版本')
    if (version !== this.version) throw new ApiError(409, 'CONFLICT', '共享已变化，请刷新后再操作')
  }

  write(body, now) {
    if (body.action === 'stop') {
      keys(body, ['action', 'version'])
      // A late notification from an old grant must not stop a new one.
      if (body.version !== undefined) this.checkVersion(body.version)
      this.stop()
      return
    }
    const start = body.action === 'start'
    const switching = body.action === 'mode'
    const automatic = body.action === 'auto'
    check(start || switching || automatic || body.action === 'update', '未知位置操作')
    if (switching) keys(body, ['action', 'version', 'revision', 'mode'])
    else keys(body, start ? [...fields, 'duration', 'mode'] : [...fields, 'revision'])
    if (switching || (start && body.mode !== undefined))
      check(body.mode === 'manual' || body.mode === 'auto', '请选择有效的共享模式')
    if (start) check([15, 60, 480].includes(body.duration), '请选择有效的共享时长')
    this.checkVersion(body.version)
    // An in-flight update must not overwrite a newer fix or mode change.
    if (!start && (!this.activeUntil || body.revision !== this.revision))
      throw new ApiError(409, 'CONFLICT', '共享已变化，请刷新后再操作')
    if (automatic && this.mode !== 'auto') throw new ApiError(409, 'CONFLICT', '未开启自动更新')
    if (switching) {
      if (!this.mode) throw new ApiError(409, 'CONFLICT', '请先停止旧版共享，再重新开启')
      this.mode = body.mode
      this.revision++
      return
    }
    checkCoordinates(body)
    const { latitude, longitude, accuracy } = body
    check(Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100_000, '定位精度无效')
    const address = string(body.address, 300, true)
    check(!/[\x00-\x1f\x7f]/.test(body.address), '地址不能包含控制字符')
    if (start) {
      this.version = randomUUID()
      this.mode = body.mode ?? null
      this.activeUntil = now + body.duration * 60_000
    }
    this.revision = start ? 1 : this.revision + 1
    // Opaque point IDs let a status poll invalidate either map without exposing
    // a coordinate, address or the partner's authorization version.
    this.ref = randomUUID()
    this.point = {
      latitude,
      longitude,
      accuracy,
      address,
      updatedAt: now,
      expiresAt: this.mode ? this.activeUntil : Math.min(now + legacyMaxAge, this.activeUntil),
    }
    this.schedule()
  }
}

// Scoped to a single live server. Never pass location data to SQLite, record
// sync or backup code. Membership has already been verified by the route.
export class LocationShares {
  #rooms = new Map()
  #serial = 0
  constructor(geocoder = false) {
    this.geocoder = geocoder
  }

  snapshot(member, statusOnly = false) {
    return this.#access(member, undefined, statusOnly)
  }

  write(member, body, statusOnly = false) {
    return this.#access(member, body, statusOnly)
  }

  #access({ roomId, id }, body, statusOnly) {
    const now = Date.now()
    let room = this.#rooms.get(roomId)
    if (!room) {
      room = new Map()
      this.#rooms.set(roomId, room)
    }
    let mine = room.get(id)
    if (!mine) {
      mine = new Share()
      room.set(id, mine)
    }
    let other = null
    for (const share of room.values()) {
      // Check the deadline on access too, even if the event loop is busy.
      share.expire(now)
      if (share !== mine) other = share
    }
    if (body) mine.write(body, now)
    return {
      serverNow: now,
      serial: ++this.#serial,
      version: mine.version,
      revision: mine.revision,
      mode: mine.mode ?? 'manual',
      legacy: !!mine.activeUntil && mine.mode === null,
      mineUpdatedAt: mine.point?.updatedAt ?? 0,
      activeUntil: mine.activeUntil,
      mineRef: mine.ref,
      otherRef: other?.ref ?? null,
      otherExpiresAt: other?.point?.expiresAt ?? 0,
      ...(statusOnly ? {} : { mine: mine.point, other: other?.point ?? null }),
      geocoder: this.geocoder,
    }
  }

  clear(roomId) {
    const room = this.#rooms.get(roomId)
    if (!room) return
    for (const share of room.values()) share.stop()
    this.#rooms.delete(roomId)
  }

  close() {
    for (const id of this.#rooms.keys()) this.clear(id)
  }
}
