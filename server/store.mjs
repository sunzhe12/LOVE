import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { ApiError, check, checkNewId, MiB, personalKinds, spots, validateRecord } from './validation.mjs'

const digest = (text) => createHash('sha256').update(text).digest('hex')
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const shared = new Set(['couple', 'pin'])
const reusable = new Set([...shared, 'habit', ...personalKinds])
const targets = "deleted=0 AND kind IN ('echo','pin')"
const companions = "deleted=0 AND kind='echo'"
function invitation() {
  const invite = Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join('')
  return { invite, expiresAt: Date.now() + 24 * 60 * 60 * 1000 }
}

function unpack({ id, kind, memberId, updatedAt, deleted, seq, data }) {
  return { id, kind, memberId, updatedAt, deleted: Boolean(deleted), seq, data: JSON.parse(data) }
}

export class Store {
  constructor(path, maxMiB = 256, maxRooms = 20) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    this.bytes = maxMiB * MiB
    this.maxRooms = maxRooms
    const db = (this.db = new DatabaseSync(path))
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 3000;
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY, inviteHash TEXT UNIQUE, expiresAt INTEGER,
        cursor INTEGER NOT NULL DEFAULT 0, capacityUsed INTEGER NOT NULL DEFAULT 0,
        recordCount INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS members (
        id TEXT PRIMARY KEY, roomId TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        name TEXT NOT NULL, tokenHash TEXT NOT NULL UNIQUE, slot INTEGER NOT NULL CHECK (slot IN (1, 2)),
        UNIQUE(roomId, slot)
      );
      CREATE TABLE IF NOT EXISTS records (
        roomId TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, id TEXT NOT NULL, kind TEXT NOT NULL,
        memberId TEXT NOT NULL, updatedAt INTEGER NOT NULL, deleted INTEGER NOT NULL,
        seq INTEGER NOT NULL, data TEXT NOT NULL, size INTEGER NOT NULL,
        PRIMARY KEY(roomId, id), UNIQUE(roomId, seq)
      );
      CREATE INDEX IF NOT EXISTS photoTargets ON records(roomId,json_extract(data,'$.photoId'))
        WHERE ${targets};
      CREATE INDEX IF NOT EXISTS companionPhotos ON records(roomId,json_extract(data,'$.companionId'))
        WHERE ${companions};
      CREATE TABLE IF NOT EXISTS aiUsage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL);
    `)
    // 旧成员和新成员默认都不声明性别，任何版本的资料更新都不能隐式开启共享。
    if (!db.prepare("SELECT 1 FROM pragma_table_info('members') WHERE name='gender'").get()) {
      db.exec(`ALTER TABLE members ADD COLUMN gender TEXT NOT NULL DEFAULT 'unspecified'
        CHECK (gender IN ('unspecified','female','male'))`)
    }
  }

  close() {
    this.db.close()
  }

  // 所有写操作在同一同步事务里完成，配对时没有“读后再等网络”的竞争窗口。
  write(fn) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  addMember(roomId, slot, name) {
    const memberId = randomUUID()
    const token = randomBytes(32).toString('base64url')
    this.db
      .prepare('INSERT INTO members(id,roomId,name,tokenHash,slot) VALUES (?,?,?,?,?)')
      .run(memberId, roomId, name, digest(token), slot)
    return { memberId, roomId, token }
  }

  create(name) {
    return this.write(() => {
      if (this.db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n >= this.maxRooms) {
        throw new ApiError(409, 'FULL', '服务上的双人空间已达上限，请联系管理员')
      }
      const roomId = randomUUID()
      const ticket = invitation()
      this.db
        .prepare('INSERT INTO rooms(id,inviteHash,expiresAt) VALUES (?,?,?)')
        .run(roomId, digest(ticket.invite), ticket.expiresAt)
      return { ...this.addMember(roomId, 1, name), ...ticket }
    })
  }

  join(name, input) {
    const invite = typeof input === 'string' ? input.toUpperCase().replace(/[\s-]/g, '') : ''
    return this.write(() => {
      const room = this.db
        .prepare(
          `UPDATE rooms SET inviteHash = NULL, expiresAt = NULL
        WHERE inviteHash = ? AND expiresAt > ? RETURNING id`,
        )
        .get(digest(invite), Date.now())
      if (!room) throw new ApiError(400, 'INVALID_INVITE', '邀请码无效、已过期或已使用')
      return this.addMember(room.id, 2, name)
    })
  }

  invite({ roomId }) {
    const ticket = invitation()
    const result = this.db
      .prepare('UPDATE rooms SET inviteHash = ?, expiresAt = ? WHERE id = ? AND inviteHash IS NOT NULL')
      .run(digest(ticket.invite), ticket.expiresAt, roomId)
    if (!result.changes) throw new ApiError(409, 'PAIRED', '已经配对，无需再邀请')
    return ticket
  }

  authenticate(header) {
    const token = /^Bearer ([\w-]{43})$/.exec(header)?.[1]
    const member =
      token && this.db.prepare('SELECT id,roomId FROM members WHERE tokenHash = ?').get(digest(token))
    if (!member) throw new ApiError(401, 'UNAUTHORIZED', '连接已失效，请重新配对')
    return member
  }

  profile({ id, roomId }, name, gender) {
    check(gender === undefined || ['unspecified', 'female', 'male'].includes(gender), '请选择有效的性别')
    return this.write(() => {
      const profile = this.db
        .prepare(
          'UPDATE members SET name=?, gender=coalesce(?, gender) WHERE id=? RETURNING id,name,gender',
        )
        .get(name, gender ?? null, id)
      // 改回未设置或男性时，资料变更和撤回周期提醒必须同时成功。
      if (profile.gender !== 'female') {
        const status = this.db
          .prepare(
            "SELECT * FROM records WHERE roomId=? AND id=? AND memberId=? AND kind='cycleStatus' AND deleted=0",
          )
          .get(roomId, 'cycleStatus_' + id, id)
        if (status) this.#put(roomId, { ...status, deleted: true }, status)
      }
      return profile
    })
  }

  leave({ roomId }) {
    this.db.prepare('DELETE FROM rooms WHERE id=?').run(roomId)
    return { ok: true }
  }

  save({ roomId, id: memberId }, body) {
    validateRecord(body, memberId)
    const { id, kind, deleted = false, ifSeq, expectedPins, createOnly } = body
    return this.write(() => {
      if (kind === 'cycleStatus' && !deleted) {
        const member = this.db
          .prepare('SELECT gender FROM members WHERE id=? AND roomId=?')
          .get(memberId, roomId)
        if (member?.gender !== 'female')
          throw new ApiError(403, 'FORBIDDEN', '仅女性成员可开启自己的周期提醒')
      }
      const previous = this.db
        .prepare(
          `SELECT kind,memberId,size,deleted,seq,
            CASE WHEN kind='echo' THEN json_extract(data,'$.photoId') END AS photoId
          FROM records WHERE roomId=? AND id=?`,
        )
        .get(roomId, id)
      if (!previous) checkNewId(body)
      if (previous && previous.kind !== kind) throw new ApiError(409, 'CONFLICT', '该记录标识已被占用')
      if (previous && !shared.has(kind) && previous.memberId !== memberId) {
        throw new ApiError(403, 'FORBIDDEN', '只能修改自己发布的内容')
      }
      const liveSeq = previous && !previous.deleted ? previous.seq : 0
      // 撤回优先于同时到达的自动阶段更新。其它写入（含更新阶段）仍须版本一致。
      const withdraw = kind === 'cycleStatus' && deleted && ifSeq > 0
      if (!withdraw && ifSeq !== undefined && ifSeq !== liveSeq)
        throw new ApiError(409, 'CONFLICT', '这条记录已发生变化，请刷新后再操作')
      if (expectedPins) this.#checkPinVersions(roomId, expectedPins)
      if (deleted && (!previous || (ifSeq === 0 && previous.deleted)))
        throw new ApiError(404, 'NOT_FOUND', '未找到记录')
      if (previous?.deleted && !deleted && !reusable.has(kind))
        throw new ApiError(409, 'CONFLICT', '记录已被删除')
      if (previous && (createOnly || (kind === 'message' && !deleted))) {
        // A lost reply must not cause duplicate unread notifications or move a message in the log.
        const current = unpack(
          this.db.prepare('SELECT * FROM records WHERE roomId=? AND id=?').get(roomId, id),
        )
        if (isDeepStrictEqual(current.data, body.data)) return current
        if (createOnly) throw new ApiError(409, 'CONFLICT', '同一标识的照片内容已变化，请刷新相册')
      }
      if (!deleted && (kind === 'echo' || kind === 'pin')) {
        const source = this.#checkLinks(roomId, memberId, body, previous)
        if (source) this.#put(roomId, { ...source, memberId, deleted: true }, source)
      }
      if (deleted && kind === 'photo') this.#unlinkPhoto(roomId, id)
      return this.#put(roomId, { ...body, memberId }, previous)
    })
  }

  #checkPinVersions(roomId, expectedPins) {
    // 原位置可能已被替换，不能只检查现在仍指向该照片的位置。
    const live = this.db.prepare(
      "SELECT seq FROM records WHERE roomId=? AND id=? AND kind='pin' AND deleted=0",
    )
    for (const spot of spots) {
      const actual = live.get(roomId, 'pin_' + spot)?.seq ?? 0
      if (expectedPins[spot] !== actual)
        throw new ApiError(409, 'CONFLICT', '小屋摆设已发生变化，请刷新后再摆放')
    }
  }

  #photoOwner(roomId, id) {
    const photo = this.db
      .prepare("SELECT memberId FROM records WHERE roomId=? AND id=? AND kind='photo' AND deleted=0")
      .get(roomId, id)
    if (!photo) throw new ApiError(404, 'NOT_FOUND', '未找到照片，请刷新相册')
    return photo.memberId
  }

  #targets(roomId, id) {
    return this.db
      .prepare(`SELECT * FROM records WHERE roomId=? AND ${targets} AND json_extract(data,'$.photoId')=?`)
      .all(roomId, id)
  }

  #checkLinks(roomId, memberId, { kind, id, data, expectedPins }, previous) {
    if (kind === 'pin' && !data.photoId) return
    if (kind === 'echo' && previous && previous.photoId !== data.photoId)
      throw new ApiError(409, 'CONFLICT', '回应不能改到另一张照片')
    const owner = this.#photoOwner(roomId, data.photoId)
    if (kind === 'echo') {
      if (owner === memberId) throw new ApiError(403, 'FORBIDDEN', '只能回应对方的照片')
      if (data.companionId && this.#photoOwner(roomId, data.companionId) !== memberId)
        throw new ApiError(403, 'FORBIDDEN', '回应只能附上自己的照片')
    }
    const existing = this.#targets(roomId, data.photoId).find((row) => row.kind === kind && row.id !== id)
    if (existing) {
      if (kind === 'pin' && expectedPins) return existing
      const reason =
        kind === 'echo' ? '这张照片已有回应，请编辑原回应' : '这张照片已固定在其他位置，请先取消固定'
      throw new ApiError(409, 'CONFLICT', reason)
    }
  }

  // 先同步解除引用，再同步删除原图，跨页读取时仍保留引用关系的完整性。
  #unlinkPhoto(roomId, id) {
    for (const row of this.#targets(roomId, id)) {
      this.#put(roomId, { ...row, deleted: true }, row)
    }
    const linked = this.db
      .prepare(
        `SELECT * FROM records WHERE roomId=? AND ${companions} AND json_extract(data,'$.companionId')=?`,
      )
      .all(roomId, id)
    for (const row of linked) {
      const data = { ...JSON.parse(row.data), companionId: '' }
      this.#put(roomId, { ...row, data, deleted: false }, row)
    }
  }

  #put(roomId, { id, kind, memberId, data, deleted = false }, previous) {
    const content = deleted ? {} : data
    const json = JSON.stringify(content)
    const size = Buffer.byteLength(json)
    const change = size - (previous?.size ?? 0)
    const { seq, capacityUsed, recordCount } = this.db
      .prepare(
        `UPDATE rooms SET cursor=cursor+1,capacityUsed=capacityUsed+?,recordCount=recordCount+?
         WHERE id=? RETURNING cursor AS seq,capacityUsed,recordCount`,
      )
      .get(change, previous ? 0 : 1, roomId)
    if ((change > 0 && capacityUsed > this.bytes) || (!previous && recordCount > 50000))
      throw new ApiError(413, 'QUOTA', '空间容量已达上限')
    const updatedAt = Date.now()
    this.db
      .prepare(
        `INSERT INTO records (roomId,id,kind,memberId,updatedAt,deleted,seq,data,size)
         VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(roomId,id) DO UPDATE SET
         memberId=excluded.memberId,updatedAt=excluded.updatedAt,deleted=excluded.deleted,
         seq=excluded.seq,data=excluded.data,size=excluded.size`,
      )
      .run(roomId, id, kind, memberId, updatedAt, Number(deleted), seq, json, size)
    return { id, kind, data: content, memberId, updatedAt, deleted, seq }
  }

  sync({ roomId, id: memberId }, input) {
    const after = Number(input)
    check(/^\d+$/.test(input) && Number.isSafeInteger(after), '无效的同步游标')
    const members = this.db
      .prepare('SELECT id,name,gender FROM members WHERE roomId=? ORDER BY slot')
      .all(roomId)
      .map(({ id, name, gender }) => (id === memberId ? { id, name, gender } : { id, name }))
    const records = []
    let bytes = 0
    let hasMore = false
    let cursor = after
    // 只保留记录最新版本，删除后保留空标记。读取时不把整本相册装进内存。
    // Backgrounds only decorate the owner's home page. Omit the image even
    // from the partner's raw increment stream, including on a fresh install.
    const rows = this.db.prepare(
      "SELECT * FROM records WHERE roomId=? AND seq>? AND (kind!='cover' OR memberId=?) ORDER BY seq LIMIT 101",
    )
    for (const row of rows.iterate(roomId, after, memberId)) {
      if (records.length >= 100 || bytes + row.size > 4 * MiB) {
        hasMore = true
        break
      }
      bytes += row.size
      records.push(unpack(row))
      cursor = row.seq
    }
    return { members, records, cursor, hasMore, routines: true, personalization: true }
  }

  chargeAI(limit) {
    const day = new Date().toISOString().slice(0, 10)
    const result = this.db
      .prepare(
        `INSERT INTO aiUsage(day,calls) VALUES (?,1)
      ON CONFLICT(day) DO UPDATE SET calls=calls+1 WHERE calls < ?`,
      )
      .run(day, limit)
    if (!result.changes) throw new ApiError(429, 'AI_QUOTA', '今日写作次数已用完')
  }
}
