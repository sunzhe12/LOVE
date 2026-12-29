import { randomUUID } from 'node:crypto'
import { ApiError, check, keys, string } from './validation.mjs'

const maxAge = 3 * 60_000
const fields = ['action', 'version', 'latitude', 'longitude', 'accuracy', 'address']

export function checkCoordinates({ latitude, longitude }) {
  check(Number.isFinite(latitude) && Math.abs(latitude) <= 90, '纬度无效')
  check(Number.isFinite(longitude) && Math.abs(longitude) <= 180, '经度无效')
}

// The permission window outlives a stale fix. Neither timers nor clients can
// extend it by refreshing a point. There is no list of past coordinates.
class Share {
  version = randomUUID()
  revision = 0
  activeUntil = 0
  point = null
  ref = null
  timer

  stop() {
    clearTimeout(this.timer)
    this.version = randomUUID()
    this.revision = 0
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

  write(body, now) {
    if (body.action === 'stop') {
      keys(body, ['action'])
      // Invalidate even a start that has not arrived yet.
      this.stop()
      return
    }
    const start = body.action === 'start'
    check(start || body.action === 'update', '未知位置操作')
    keys(body, [...fields, start ? 'duration' : 'revision'])
    if (start) check([15, 60, 480].includes(body.duration), '请选择有效的共享时长')
    check(typeof body.version === 'string' && body.version.length === 36, '请提供位置版本')
    checkCoordinates(body)
    const { latitude, longitude, accuracy } = body
    check(Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100_000, '定位精度无效')
    const address = string(body.address, 300, true)
    check(!/[\x00-\x1f\x7f]/.test(body.address), '地址不能包含控制字符')
    // A delayed upload from the same session must not overwrite a newer fix.
    if (body.version !== this.version || (!start && (!this.activeUntil || body.revision !== this.revision)))
      throw new ApiError(409, 'CONFLICT', '共享已变化，请刷新后再操作')
    if (start) {
      this.version = randomUUID()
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
      expiresAt: Math.min(now + maxAge, this.activeUntil),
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
