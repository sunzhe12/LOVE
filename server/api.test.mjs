import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeServer } from './index.mjs'
import { Store } from './store.mjs'

async function setup(t, env = {}, request, dist) {
  const server = makeServer({ env: { DB_PATH: ':memory:', ...env }, request, dist })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const close = async () => {
    if (!server.listening) return
    server.close()
    server.closeAllConnections()
    await once(server, 'close')
  }
  t.after(close)
  const base = 'http://127.0.0.1:' + server.address().port
  const api = async (path, body, token, status = 200, headers) => {
    const response = await fetch(base + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: JSON.stringify(body),
    })
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    const result = await response.json()
    assert.equal(response.status, status, path + ': ' + (result.error ?? response.status))
    return result
  }
  const first = await api('create', { name: '小满' })
  return { api, base, first, close }
}

test('一次性过期码不可复用，原始令牌和邀请码不入库', () => {
  const s = new Store(':memory:')
  try {
    const { invite, token } = s.create('甲')
    assert.notEqual(s.db.prepare('SELECT inviteHash FROM rooms').get().inviteHash, invite)
    assert.notEqual(s.db.prepare('SELECT tokenHash FROM members').get().tokenHash, token)
    s.db.exec('UPDATE rooms SET expiresAt=0')
    assert.throws(() => s.join('乙', invite), { code: 'INVALID_INVITE' })
  } finally {
    s.close()
  }
})

test('配对原子性、刷新邀请码、两个名额、昵称和双向解散', async (t) => {
  const { api, first } = await setup(t)
  const { token, invite } = first
  const next = await api('invite', {}, token)
  assert.match(next.invite, /^[A-Z2-9]{16}$/)
  assert.equal((await api('join', { name: '乙', invite }, null, 400)).code, 'INVALID_INVITE')
  const results = await Promise.allSettled(
    [1, 2].map(() => api('join', { name: '小白', invite: next.invite.toLowerCase() })),
  )
  const second = results.find((r) => r.status === 'fulfilled').value
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  assert.match(results.find((r) => r.status === 'rejected').reason.message, /邀请码/)
  assert.equal(second.roomId, first.roomId)
  assert.notEqual(second.token, first.token)
  assert.equal((await api('invite', {}, token, 409)).code, 'PAIRED')
  await api('profile', { name: '夏天' }, second.token)
  const pair = await api('sync', undefined, token)
  assert.deepEqual(pair.members, [
    { id: first.memberId, name: '小满', gender: 'unspecified' },
    { id: second.memberId, name: '夏天' },
  ])
  assert.equal((await api('leave', {}, second.token)).ok, true)
  for (const session of [first, second]) {
    assert.equal((await api('sync', undefined, session.token, 401)).code, 'UNAUTHORIZED')
    await api('record', { id: 'r', kind: 'couple' }, session.token, 401)
  }
})

const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/VscvDQAAAABJRU5ErkJggg=='
const examples = {
  message: { text: '到家了！', createdAt: 100 },
  date: { text: '第一次旅行', date: '2024-02-29', yearly: true },
  wish: { text: '一起看展', done: false, date: '' },
  photo: { image: png, text: '', date: '2026-06-20', action: 'photo', label: '' },
  mood: { text: '', mood: '开心' },
  couple: { date: '2026-01-01' },
}

test('同一条消息重试时保留版本和顺序，不产生第二次未读，也不能复活已删除的消息', async (t) => {
  const { api, first } = await setup(t)
  const other = await api('join', { name: '乙', invite: first.invite })
  const message = { kind: 'message', id: 'retry-chat', data: examples.message }
  const original = await api('record', message, first.token)
  const reply = await api('record', { ...message, id: 'other' }, other.token)
  assert.deepEqual(await api('record', message, first.token), original)
  assert.deepEqual((await api('sync?after=' + reply.seq, undefined, other.token)).records, [])
  await api('record', message, other.token, 403)
  await api('record', { kind: 'message', id: message.id, deleted: true }, first.token)
  await api('record', message, first.token, 409)
})

const photo = (id) => ({ id, kind: 'photo', data: examples.photo })
const echo = (id, photoId, companionId = '') => ({
  id,
  kind: 'echo',
  data: { photoId, companionId, gift: 'tea', text: '', createdAt: 12 },
})
const habit = (member, action, gift, state) => ({
  id: 'habit_' + member.memberId + '_' + action,
  kind: 'habit',
  data: { action, gift, state, createdAt: 13 },
})
const pin = (spot, photoId) => ({ id: 'pin_' + spot, kind: 'pin', data: { spot, photoId, createdAt: 14 } })
const remove = ({ id, kind }) => ({ id, kind, deleted: true })

async function album(t) {
  const { first, api } = await setup(t)
  const second = await api('join', { name: '乙', invite: first.invite })
  const other = await api('create', { name: '另一对' })
  await api('record', photo('a'), first.token)
  for (const id of ['b', 'c']) await api('record', photo(id), second.token)
  await api('record', photo('outside'), other.token)
  return { api, first, second, other }
}

test('首次上传允许同时重试，保留原版本，拒绝覆盖他人、已改或已删照片', async (t) => {
  const { api, first, second, other } = await album(t)
  const upload = { ...photo('retry'), createOnly: true, data: { ...examples.photo, createdAt: 44 } }
  const [saved, retry] = await Promise.all([
    api('record', upload, first.token),
    api('record', upload, first.token),
  ])
  assert.deepEqual(retry, saved)
  assert.equal(saved.seq, 4)
  const reordered = { ...upload, data: { createdAt: 44, ...examples.photo } }
  assert.deepEqual(await api('record', reordered, first.token), saved)
  await api('record', upload, second.token, 403)
  assert.equal((await api('record', upload, other.token)).memberId, other.memberId)
  await api('record', { ...upload, data: { ...upload.data, createdAt: 45 } }, first.token, 409)
  const edit = { ...photo(upload.id), data: { ...upload.data, text: '窗外的月亮' }, ifSeq: saved.seq }
  const edited = await api('record', edit, first.token)
  assert.equal(edited.seq, saved.seq + 1)
  assert.equal((await api('record', upload, first.token, 409)).code, 'CONFLICT')
  assert.deepEqual((await api('sync?after=4', undefined, second.token)).records, [edited])
  await api('record', remove(upload), first.token)
  await api('record', upload, first.token, 409)
  assert.equal((await api('sync', undefined, first.token)).cursor, edited.seq + 1)
})

test('ifSeq 对照记录自身的有效版本，过期编辑和删除均不会覆盖较新的记录', async (t) => {
  const { api, first, second } = await album(t)
  const item = { id: 'wish1', kind: 'wish', data: examples.wish }
  await api('record', { ...item, ifSeq: 1 }, first.token, 409)
  const initial = await api('record', { ...item, ifSeq: 0 }, first.token)
  await api('record', { ...item, ifSeq: 0 }, second.token, 403)
  await api('record', { ...item, ifSeq: 0 }, first.token, 409)
  await api('record', photo('unrelated'), first.token)
  const done = { ...item, data: { ...item.data, done: true }, ifSeq: initial.seq }
  await api('record', done, second.token, 403)
  const updated = await api('record', done, first.token)
  await api('record', { ...item, ifSeq: initial.seq }, first.token, 409)
  await api('record', { ...remove(item), ifSeq: initial.seq }, first.token, 409)
  assert.deepEqual((await api('sync?after=' + updated.seq, undefined, second.token)).records, [])
  await api('record', { ...remove(item), ifSeq: updated.seq }, first.token)
  await api('record', { ...item, ifSeq: updated.seq }, first.token, 409)
  await api('record', { ...item, ifSeq: 0 }, first.token, 409)
})

test('照片可选纪念物随照片共享，作者可以改选、恢复自动，修改保留已收到的真实回应', async (t) => {
  const { api, first, second, other } = await album(t)
  const start = await api('sync', undefined, second.token)
  assert.equal(start.memoryWall, true)
  assert.equal(start.records.length, 3)
  assert.ok(start.records.every((row) => !Object.hasOwn(row.data, 'souvenir')))
  const response = await api('record', echo('replyA', 'a', 'b'), second.token)
  let previous = start.records[0]
  for (const souvenir of [
    'shell',
    'bag',
    'cake',
    'case',
    'heart',
    'camera',
    'vinyl',
    'moon',
    'paw',
    'flower',
  ]) {
    const edit = { ...photo('a'), data: { ...examples.photo, souvenir }, ifSeq: previous.seq }
    await api('record', edit, second.token, 403)
    const saved = await api('record', edit, first.token)
    assert.equal(saved.data.souvenir, souvenir)
    assert.equal(saved.memberId, first.memberId)
    await api('record', edit, first.token, 409)
    previous = saved
  }
  const partner = await api('sync?after=' + start.cursor, undefined, second.token)
  assert.deepEqual(partner.records, [response, previous])
  assert.deepEqual((await api('sync?after=' + partner.cursor, undefined, second.token)).records, [])
  const automatic = await api('record', { ...photo('a'), ifSeq: previous.seq }, first.token)
  assert.deepEqual(automatic.data, examples.photo)
  assert.deepEqual((await api('sync?after=' + partner.cursor, undefined, second.token)).records, [
    automatic,
  ])
  assert.deepEqual(
    (await api('sync', undefined, other.token)).records.map((r) => r.id),
    ['outside'],
  )
})

test('只接受指定的纪念物，标识纳入照片重试判断，拒绝错填、空串与未知类型', async (t) => {
  const { api, first } = await setup(t)
  const upload = { ...photo('shell'), createOnly: true, data: { ...examples.photo, souvenir: 'shell' } }
  for (const bad of ['', 'auto', 'sea', 'Shell', null, 0, ['shell'], { name: 'shell' }]) {
    await api('record', { ...upload, data: { ...examples.photo, souvenir: bad } }, first.token, 400)
  }
  await api(
    'record',
    { id: 'msg', kind: 'message', data: { text: '合照', souvenir: 'shell' } },
    first.token,
    400,
  )
  const original = await api('record', upload, first.token)
  assert.equal(original.seq, 1)
  assert.deepEqual(await api('record', upload, first.token), original)
  await api('record', { ...upload, data: { ...examples.photo, souvenir: 'bag' } }, first.token, 409)
  await api('record', { ...upload, data: examples.photo }, first.token, 409)
  assert.deepEqual((await api('sync', undefined, first.token)).records, [original])
})

test('拒绝写入、撤回旧习惯和摆放，也不再接受摆放版本', async (t) => {
  const { api, first, second } = await album(t)
  const oldVote = habit(first, 'walk', 'tea', 'yes')
  const oldPin = pin('table', 'a')
  const before = await api('sync', undefined, second.token)
  for (const request of [
    oldPin,
    oldVote,
    remove(oldPin),
    remove(oldVote),
    { ...photo('a'), expectedPins: { table: 0, shelf: 0, wall: 0 } },
    { ...echo('reply', 'b'), expectedPins: null },
    { ...remove(photo('a')), expectedPins: {} },
  ]) {
    assert.equal((await api('record', request, first.token, 400)).code, 'INVALID_INPUT')
  }
  assert.deepEqual(await api('sync', undefined, second.token), before)
})

test('旧库中的习惯和摆放对双方隐藏，不妨碍照片关联和分页，删图后释放旧引用', () => {
  const s = new Store(':memory:')
  try {
    const first = s.create('甲')
    const second = s.join('乙', first.invite)
    const a = s.authenticate('Bearer ' + first.token)
    const b = s.authenticate('Bearer ' + second.token)
    const original = s.save(a, photo('a'))
    // 模拟升级前的数据，不向当前客户端开放任何旧接口。
    function legacy({ id, kind, data }) {
      const json = JSON.stringify(data)
      const bytes = Buffer.byteLength(json)
      const { seq } = s.db
        .prepare(
          'UPDATE rooms SET cursor=cursor+1,capacityUsed=capacityUsed+?,recordCount=recordCount+1 WHERE id=? RETURNING cursor AS seq',
        )
        .get(bytes, a.roomId)
      s.db
        .prepare(
          'INSERT INTO records(roomId,id,kind,memberId,updatedAt,deleted,seq,data,size) VALUES (?,?,?,?,?,0,?,?,?)',
        )
        .run(a.roomId, id, kind, a.id, Date.now(), seq, json, bytes)
    }
    const oldPin = pin('table', 'a')
    const oldVote = habit(first, 'walk', 'tea', 'yes')
    legacy(oldPin)
    legacy(oldVote)
    const stored = () =>
      s.db.prepare("SELECT id,deleted,data FROM records WHERE kind IN ('pin','habit') ORDER BY id").all()
    const preserved = stored()
    for (const member of [a, b]) {
      const state = s.sync(member, '0')
      assert.deepEqual(state.records, [original])
      assert.deepEqual(s.sync(member, String(original.seq)).records, [])
      for (const request of [oldPin, oldVote, remove(oldPin), remove(oldVote)])
        assert.throws(() => s.save(member, request), { code: 'INVALID_INPUT' })
    }
    assert.deepEqual(stored(), preserved)
    const reply = s.save(b, echo('reply', 'a'))
    const messages = Array.from({ length: 99 }, (_, i) =>
      s.save(a, { id: 'm' + i, kind: 'message', data: examples.message }),
    )
    const page = s.sync(b, '0')
    assert.equal(page.hasMore, true)
    assert.deepEqual(page.records, [original, reply, ...messages.slice(0, 98)])
    const last = s.sync(a, String(page.cursor))
    assert.deepEqual(last.records, [messages.at(-1)])
    assert.equal(last.hasMore, false)
    const removed = s.save(a, remove(photo('a')))
    const changes = s.sync(b, String(last.cursor))
    assert.deepEqual(
      changes.records.map((r) => r.id),
      [reply.id, original.id],
    )
    assert.ok(changes.records.every((r) => r.deleted))
    assert.equal(changes.cursor, removed.seq)
    const [vote, pinned] = stored()
    assert.deepEqual(vote, preserved[0])
    assert.equal(pinned.deleted, 1)
    assert.equal(pinned.data, '{}')
    const room = s.db.prepare('SELECT recordCount,capacityUsed FROM rooms').get()
    const actual = s.db
      .prepare(
        'SELECT count(*) AS recordCount, sum(length(cast(data AS blob))) AS capacityUsed FROM records',
      )
      .get()
    assert.deepEqual(room, actual)
  } finally {
    s.close()
  }
})

test('版本字段必须完整且为非负安全整数，拒绝错误的类型和组合', async (t) => {
  const { api, first } = await setup(t)
  const image = photo('p')
  const item = { kind: 'message', id: 'text', data: examples.message }
  for (const invalid of [
    { ...image, createOnly: false },
    { ...image, createOnly: true, ifSeq: 0 },
    { ...remove(image), createOnly: true },
    { ...item, createOnly: true },
    ...[-1, 0.25, '1', null, Number.MAX_SAFE_INTEGER + 1].map((ifSeq) => ({ ...image, ifSeq })),
  ]) {
    assert.equal((await api('record', invalid, first.token, 400)).code, 'INVALID_INPUT')
  }
  assert.equal((await api('sync', undefined, first.token)).cursor, 0)
})

test('回应必须指向本空间对方的照片，只能附自己的照片，允许空文字和空附图', async (t) => {
  const { api, first } = await album(t)
  const item = echo('reply', 'b')
  for (const [patch, status] of [
    [{ photoId: 'a' }, 403],
    [{ companionId: 'c' }, 403],
    [{ photoId: 'outside' }, 404],
    [{ companionId: 'outside' }, 404],
    [{ photoId: '' }, 400],
    [{ companionId: undefined }, 400],
    [{ gift: 'unknown' }, 400],
    [{ text: '好'.repeat(161) }, 400],
    [{ createdAt: -1 }, 400],
    [{ period: '今天' }, 400],
  ]) {
    await api('record', { ...item, data: { ...item.data, ...patch } }, first.token, status)
  }
  const created = await api('record', item, first.token)
  assert.deepEqual(created.data, item.data)
  assert.equal(created.seq, 4)
  await api('record', echo('another', 'reply'), first.token, 404)
})

test('每张照片只有一条有效回应，只有作者能编辑和撤回，撤回后用新标识再回应', async (t) => {
  const { api, first, second } = await album(t)
  const item = echo('reply', 'b', 'a')
  await api('record', item, first.token)
  await api('record', item, second.token, 403)
  await api('record', remove(item), second.token, 403)
  await api('record', echo(item.id, 'c'), first.token, 409)
  const duplicate = echo('next', 'b')
  assert.equal((await api('record', duplicate, first.token, 409)).code, 'CONFLICT')
  const edit = { ...item.data, text: '好'.repeat(160), gift: 'star' }
  await api('record', { ...item, data: edit }, first.token)
  assert.deepEqual((await api('sync?after=4', undefined, second.token)).records[0].data, edit)
  await api('record', remove(item), first.token)
  await api('record', item, first.token, 409)
  await api('record', duplicate, first.token)
})

test('删除原图同步移除回应，其他回应仅去掉附图，每次关联变化独立递增', async (t) => {
  const { api, first, second, other } = await album(t)
  await api('record', photo('a'), other.token)
  const otherBefore = await api('sync', undefined, other.token)
  await api('record', echo('replyA', 'a', 'b'), second.token)
  for (const id of ['b', 'c']) {
    const reply = echo('reply' + id, id, 'a')
    reply.data.text = '我们去过' + id
    await api('record', reply, first.token)
  }
  const cursor = (await api('sync', undefined, second.token)).cursor
  const deletion = remove(photo('a'))
  await api('record', deletion, second.token, 403)
  assert.deepEqual((await api('sync?after=' + cursor, undefined, second.token)).records, [])
  const result = await api('record', deletion, first.token)
  const { records } = await api('sync?after=' + cursor, undefined, second.token)
  assert.deepEqual(
    records.map((r) => r.seq),
    [1, 2, 3, 4].map((n) => cursor + n),
  )
  assert.deepEqual(records.at(-1), result)
  const rows = Object.fromEntries(records.map((r) => [r.id, r]))
  for (const id of ['replyA', 'a']) {
    assert.equal(rows[id].deleted, true)
    assert.deepEqual(rows[id].data, {})
  }
  for (const id of ['b', 'c']) {
    const reply = rows['reply' + id]
    assert.equal(reply.memberId, first.memberId)
    assert.equal(reply.deleted, false)
    assert.deepEqual(reply.data, { ...echo(reply.id, id).data, text: '我们去过' + id })
  }
  assert.deepEqual(await api('sync', undefined, other.token), otherBefore)
  await api('record', echo('retry', 'a'), second.token, 404)
  await api('record', echo('replyb', 'b', 'a'), first.token, 404)
})

test('关联清理失败整笔回滚，成功后按实际数据计算配额和条数', () => {
  const s = new Store(':memory:')
  try {
    const first = s.create('甲')
    const second = s.join('乙', first.invite)
    const a = s.authenticate('Bearer ' + first.token)
    const b = s.authenticate('Bearer ' + second.token)
    const room = () => s.db.prepare('SELECT cursor,capacityUsed,recordCount FROM rooms').get()
    s.save(a, photo('a'))
    s.save(b, photo('b'))
    s.save(b, echo('replyA', 'a'))
    s.save(a, echo('replyB', 'b', 'a'))
    const before = room()
    const original = s.sync(b, '0')
    s.db.exec(`CREATE TRIGGER block BEFORE UPDATE ON records WHEN OLD.id='a'
               BEGIN SELECT RAISE(ABORT,'test rollback'); END`)
    assert.throws(() => s.save(a, remove(photo('a'))), /test rollback/)
    assert.deepEqual(room(), before)
    assert.deepEqual(s.sync(b, '0'), original)
    s.db.exec('DROP TRIGGER block')
    s.save(a, remove(photo('a')))
    assert.ok(room().capacityUsed < before.capacityUsed)
    const bytes = s
      .sync(a, '0')
      .records.reduce((total, r) => total + Buffer.byteLength(JSON.stringify(r.data)), 0)
    assert.equal(room().capacityUsed, bytes)
    assert.equal(room().recordCount, before.recordCount)
    assert.equal(room().cursor, before.cursor + 3)
  } finally {
    s.close()
  }
})

test('旧版自定义标识恰好与固定位置相同，保留原数据和编辑权限', () => {
  const s = new Store(':memory:')
  try {
    const a = s.authenticate('Bearer ' + s.create('甲').token)
    s.save(a, { kind: 'message', id: 'legacy', data: examples.message })
    s.db.exec("UPDATE records SET id='pin_wall' WHERE id='legacy'")
    assert.throws(() => s.save(a, pin('wall', '')), { code: 'INVALID_INPUT' })
    assert.deepEqual(s.sync(a, '0').records[0].data, examples.message)
    const edit = { kind: 'message', id: 'pin_wall', data: { text: '晚上见' } }
    s.save(a, edit)
    s.save(a, remove(edit))
    assert.equal(s.sync(a, '0').records[0].deleted, true)
  } finally {
    s.close()
  }
})

test('六类记录、房间隔离、作者权限和增量删除', async (t) => {
  const { api, first } = await setup(t)
  const { token } = await api('join', { name: '小白', invite: first.invite })
  const other = await api('create', { name: '另一对' })
  const rows = Object.entries(examples).map(([kind, data]) => ({ id: kind, kind, data }))
  for (const row of rows) await api('record', row, first.token)
  const all = await api('sync', undefined, token)
  assert.equal(all.records.length, 6)
  assert.equal(all.cursor, 6)
  assert.deepEqual(
    all.records.map((r) => r.data),
    Object.values(examples),
  )
  assert.deepEqual((await api('sync', undefined, other.token)).records, [])
  await api('record', rows[0], other.token)
  for (const row of rows) {
    const shared = row.kind === 'couple'
    await api('record', row, token, shared ? 200 : 403)
    if (!shared) await api('record', remove(row), token, 403)
  }
  const edits = await api('sync?after=6', undefined, first.token)
  assert.deepEqual(
    edits.records.map((r) => r.memberId),
    [all.members[1].id],
  )
  const deletion = { kind: 'photo', id: 'photo', deleted: true }
  await api('record', deletion, token, 403)
  await api('record', deletion, first.token)
  const removed = await api('sync?after=7', undefined, token)
  assert.equal(removed.records.length, 1)
  assert.equal(removed.records[0].deleted, true)
  assert.deepEqual(removed.records[0].data, {})
  assert.equal(removed.cursor, 8)
  assert.deepEqual((await api('sync?after=8', undefined, token)).records, [])
  await api(
    'record',
    rows.find((r) => r.kind === 'photo'),
    first.token,
    409,
  )
})

test('拒绝越权、非法日期、非位图、远程图片、超长和隐私字段', async (t) => {
  const {
    api,
    first: { token },
  } = await setup(t)
  const photo = { id: 'p', kind: 'photo', data: examples.photo }
  const badRows = [
    { id: 'me', kind: 'period', data: { text: 'private' } },
    { id: 'm', kind: 'message', data: { text: 'a'.repeat(1501) } },
    { id: 'n', kind: 'message', memberId: 'forged', data: { text: '冒名' } },
    { id: 'm', kind: 'mood', data: { ...examples.mood, period: 12 } },
    { id: 'w', kind: 'wish', data: { ...examples.wish, date: '2025-02-29' } },
    { id: 'd', kind: 'date', data: { ...examples.date, yearly: 'true' } },
    { id: 'couple', kind: 'mood', data: examples.mood },
    { ...photo, data: { ...photo.data, image: 'https://invalid.example/tracker.png' } },
    { ...photo, data: { ...photo.data, image: 'data:image/svg+xml;base64,AAAA' } },
    { ...photo, data: { ...photo.data, action: 'unknown' } },
  ]
  for (const row of badRows) await api('record', row, token, 400)
  await api('record', photo, undefined, 401)
  await api('record', photo, token, 415, { 'Content-Type': 'text/plain' })
  await api('sync?after=-1', undefined, token, 400)
  assert.deepEqual((await api('sync', undefined, token)).records, [])
})

test('分页同步、空间配额和释放容量', async (t) => {
  const {
    api,
    first: { token },
  } = await setup(t, { ROOM_MIB: '1' })
  for (let i = 0; i < 101; i++)
    await api('record', { id: 'm' + i, kind: 'message', data: examples.message }, token)
  const page = await api('sync', undefined, token)
  assert.equal(page.cursor, 100)
  assert.equal(page.hasMore, true)
  const last = await api('sync?after=100', undefined, token)
  assert.equal(last.hasMore, false)
  assert.equal(last.records[0].id, 'm100')
  const photo = {
    kind: 'photo',
    id: 'a',
    data: { ...examples.photo, image: png.slice(0, -4) + 'A'.repeat(700000) },
  }
  await api('record', photo, token)
  assert.equal((await api('record', { ...photo, id: 'b' }, token, 413)).code, 'QUOTA')
  await api('record', { kind: 'photo', id: 'a', deleted: true }, token)
  await api('record', { ...photo, id: 'b' }, token)
  assert.equal(
    (await api('record', { ...photo, id: 'c', data: { image: '0'.repeat(3 * 1024 * 1024) } }, token, 413))
      .code,
    'TOO_LARGE',
  )
})

test('模型默认关闭，启用后仅提交显式选择的文字，限额和错误不会泄露密钥', async (t) => {
  const local = await setup(t)
  assert.equal((await local.api('status')).ai, false)
  await local.api('ai', { task: 'plan', text: '出门' }, local.first.token, 503)
  const env = {
    AI_API_KEY: 'test-secret',
    AI_BASE_URL: 'https://model.invalid/v1/',
    AI_MODEL: 'test',
    AI_DAILY_LIMIT: '5',
  }
  const captured = []
  const request = async (url, options) => {
    captured.push({ url, options })
    if (captured.length === 5) return new Response(env.AI_API_KEY, { status: 400 })
    return Response.json({ choices: [{ message: { content: '明天见！' } }] })
  }
  const {
    api,
    first: { token, invite },
  } = await setup(t, env, request)
  const partner = await api('join', { name: '乙', invite })
  assert.equal((await api('status')).ai, true)
  await api('record', { kind: 'message', id: 'chat', data: { text: '不应出现的内容' } }, token)
  await api(
    'record',
    personal(partner, 'windowView', { ...skyline, image: jpeg, city: '窗外测试城', text: '窗外留言' }),
    partner.token,
  )
  await api('ai', { task: 'post', text: '随便', image: png }, partner.token, 400)
  await api('ai', { task: 'post', text: png }, partner.token, 400)
  await api('ai', { task: 'caption', text: '描述' }, undefined, 401)
  assert.equal(captured.length, 0)
  for (const task of ['summary', 'caption', 'post', 'plan']) {
    assert.deepEqual(await api('ai', { task, text: '只选择这句' }, token), { text: '明天见！' })
  }
  for (const { url, options } of captured) {
    assert.equal(url.href, 'https://model.invalid/v1/chat/completions')
    assert.equal(options.headers.Authorization, 'Bearer test-secret')
    const body = JSON.parse(options.body)
    assert.equal(body.messages.length, 2)
    assert.equal(body.messages[1].content, '只选择这句')
    assert.doesNotMatch(options.body, /不应出现的内容|小满|test-secret|窗外测试城|窗外留言|data:image/)
  }
  const failed = await api('ai', { task: 'caption', text: '文字' }, token, 502)
  assert.doesNotMatch(failed.error, /test-secret/)
  assert.equal((await api('ai', { task: 'post', text: '文字' }, partner.token, 429)).code, 'AI_QUOTA')
})

test('跨域白名单、预检和限流', async (t) => {
  const {
    api,
    base,
    first: { token },
  } = await setup(t, { ALLOWED_ORIGINS: 'https://couple.example' })
  for (const origin of [
    'capacitor://localhost',
    'https://localhost',
    'http://localhost',
    'https://couple.example',
  ]) {
    const result = await fetch(base + '/api/sync', { method: 'OPTIONS', headers: { Origin: origin } })
    assert.equal(result.status, 204)
    assert.equal(result.headers.get('access-control-allow-origin'), origin)
  }
  await api('sync', undefined, token, 403, { Origin: 'https://unknown.example' })
  for (let i = 0; i < 12; i++) await api('profile', { name: '乙' }, token)
  await api('profile', { name: '乙' }, token, 429)
})

test('SQLite 重启后可继续同步，静态服务只读 dist', async (t) => {
  const folder = mkdtempSync(join(import.meta.dirname, 'test-'))
  const DB_PATH = join(folder, 'temp.sqlite')
  const index = join(folder, 'index.html')
  writeFileSync(index, '<!doctype html><title>app</title>')
  const firstRun = await setup(t, { DB_PATH }, undefined, folder)
  const token = firstRun.first.token
  await firstRun.api('record', { id: 'm', kind: 'message', data: examples.message }, token)
  await firstRun.close()
  const restarted = await setup(t, { DB_PATH }, undefined, folder)
  assert.equal((await restarted.api('sync', undefined, token)).records[0].data.text, '到家了！')
  assert.equal((await fetch(restarted.base + '/')).status, 200)
  assert.equal((await fetch(restarted.base + '/temp.sqlite')).status, 404)
  assert.equal((await fetch(restarted.base + '/%2e%2e%2findex.mjs')).status, 404)
  await restarted.close()
  unlinkSync(DB_PATH)
  unlinkSync(index)
  rmdirSync(folder)
})

test('两人单独写入作息且互相可见，拒绝代设、删除他人选择和过期覆盖', async (t) => {
  const { api, first } = await setup(t)
  const second = await api('join', { name: '小雨', invite: first.invite })
  const entry = {
    kind: 'routine',
    id: 'routine_' + first.memberId,
    ifSeq: 0,
    data: {
      weekday: ['auto', 'work', 'nap', 'tea', 'music'],
      weekend: ['nap', 'tea', 'read', 'music', 'auto'],
    },
  }
  const theirs = { ...entry, id: 'routine_' + second.memberId }
  await api('record', theirs, first.token, 403)
  await api('record', { ...entry, kind: 'message', data: { text: '旧数据' } }, first.token, 400)
  const saved = await api('record', entry, first.token)
  await api('record', theirs, second.token)
  const sync = await api('sync?after=0', undefined, second.token)
  assert.equal(sync.routines, true)
  assert.deepEqual(sync.records[0], saved)
  await api('record', entry, first.token, 409)
  const remove = { kind: 'routine', id: entry.id, ifSeq: saved.seq, deleted: true }
  await api('record', remove, second.token, 403)
  await api('record', remove, first.token)
  const latest = await api('sync?after=2', undefined, second.token)
  assert.equal(latest.records[0].deleted, true)
  assert.deepEqual(latest.records[0].data, {})
  assert.deepEqual((await api('record', entry, first.token)).data, entry.data)
})
test('角色作息只接受固定的五个时段和活动白名单', async (t) => {
  const { api, first } = await setup(t)
  const data = { weekday: Array(5).fill('auto'), weekend: Array(5).fill('nap') }
  const entry = { id: 'routine_' + first.memberId, kind: 'routine', data, ifSeq: 0 }
  await api('record', { ...entry, ifSeq: undefined }, first.token, 400)
  for (const weekday of [
    undefined,
    [],
    Array(6).fill('auto'),
    'hello',
    ['auto', 'read', 'tea', 'meet', 'work'],
  ]) {
    await api('record', { ...entry, data: { ...data, weekday } }, first.token, 400)
  }
  await api('record', { ...entry, data: { ...data, extra: 1 } }, first.token, 400)
  assert.equal((await api('sync?after=0', undefined, first.token)).records.length, 0)
})

const jpeg =
  'data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AKpAB//Z'

function personal(member, kind, data, ifSeq = 0) {
  return { id: kind + '_' + member.memberId, kind, data, ifSeq }
}

const skyline = { image: '', city: '', text: '', localTime: '2024-02-29T23:59', sky: 'sunset' }

test('同一扇窗按成员保留最新一景，双方可看，仅本人能修改、撤下和重新分享', async (t) => {
  const { api, first } = await setup(t)
  const mine = personal(first, 'windowView', skyline)
  const initial = await api('record', mine, first.token)
  const second = await api('join', { name: '乙', invite: first.invite })
  const other = await api('create', { name: '另一个空间' })
  const joined = await api('sync', undefined, second.token)
  assert.equal(joined.windowViews, true)
  assert.deepEqual(joined.records, [initial])
  assert.deepEqual((await api('sync', undefined, other.token)).records, [])
  const theirs = personal(second, 'windowView', {
    ...skyline,
    localTime: '2024-03-01T00:00',
    image: jpeg,
    sky: 'moon',
    city: '杭州',
    text: '晚安',
  })
  await api('record', photo(theirs.id), first.token, 400)
  await api('record', theirs, first.token, 403)
  const moon = await api('record', theirs, second.token)
  const edit = { ...mine, ifSeq: initial.seq, data: { ...skyline, sky: 'rain', image: jpeg } }
  await api('record', edit, second.token, 403)
  const rain = await api('record', edit, first.token)
  await api('record', edit, first.token, 409)
  await api('record', { ...remove(mine), ifSeq: initial.seq }, first.token, 409)
  for (const { token } of [first, second]) {
    const { records } = await api('sync', undefined, token)
    assert.deepEqual(records, [moon, rain])
  }
  const deletion = { ...remove(mine), ifSeq: rain.seq }
  await api('record', deletion, second.token, 403)
  const removed = await api('record', deletion, first.token)
  assert.equal(removed.deleted, true)
  assert.deepEqual(removed.data, {})
  assert.deepEqual((await api('sync?after=' + rain.seq, undefined, second.token)).records, [removed])
  await api('record', { ...edit, ifSeq: rain.seq }, first.token, 409)
  const again = await api('record', mine, first.token)
  assert.deepEqual((await api('sync', undefined, second.token)).records, [moon, again])
})

test('窗景校验本地时间、城市、留言、图像大小和天空类型，不允许写入定位字段', async (t) => {
  const { api, first } = await setup(t)
  const item = personal(first, 'windowView', skyline)
  await api('record', { ...item, ifSeq: undefined }, first.token, 400)
  await api('record', remove(item), first.token, 400)
  const tooBig = Buffer.alloc(Math.floor(1.8 * 1024 * 1024) + 1)
  Buffer.from(jpeg.split(',')[1], 'base64').copy(tooBig)
  for (const patch of [
    { image: null },
    { image: 'https://example.com/a.jpeg' },
    { image: png },
    { image: jpeg.replace('/9j/', 'AAAA') },
    { image: 'data:image/jpeg;base64,' + tooBig.toString('base64') },
    { city: '城'.repeat(25) },
    { city: '甲\n乙' },
    { text: '字'.repeat(81) },
    { localTime: '2026-02-29T12:00' },
    { localTime: '2024-01-01T24:00' },
    { localTime: '2024-01-01T16:60' },
    { localTime: '2024-01-01T16:30Z' },
    { sky: 'comet' },
    { latitude: 31, longitude: 121 },
    { place: { name: '家' } },
    { photoId: 'photo' },
    ...Object.keys(skyline).map((key) => ({ [key]: undefined })),
  ]) {
    await api('record', { ...item, data: { ...skyline, ...patch } }, first.token, 400)
  }
  assert.deepEqual((await api('sync', undefined, first.token)).records, [])
  const data = { ...skyline, city: '甲'.repeat(24), text: '乙'.repeat(80), createdAt: 0 }
  let seq = 0
  for (const sky of ['sun', 'cloud', 'rain', 'snow', 'sunset', 'moon']) {
    const record = await api('record', personal(first, 'windowView', { ...data, sky }, seq), first.token)
    seq = record.seq
  }
})

test('头像、个人封面和装扮独立同步，仅容许本人提交、重置和重新设置', async (t) => {
  const { api, first } = await setup(t)
  const second = await api('join', { name: '乙', invite: first.invite })
  const examples = [
    ['avatar', { image: jpeg, style: 4 }, [{ style: 5 }, { style: '0' }, { image: png }, { image: null }]],
    [
      'cover',
      { image: jpeg },
      [
        { image: '' },
        { image: 'https://example.org/p.jpg' },
        { image: png },
        { image: jpeg.replace('/9j/', 'AAAA') },
      ],
    ],
    ['look', { hair: 'black', outfit: 'rose' }, [{ hair: 'blue' }, { outfit: 'red' }, { outfit: null }]],
  ]
  for (const [kind, data, badValues] of examples) {
    const item = personal(first, kind, data)
    await api('record', photo(item.id), second.token, 400)
    await api('record', item, second.token, 403)
    await api('record', { ...item, ifSeq: undefined }, first.token, 400)
    for (const patch of [...badValues, { extra: true }])
      await api('record', { ...item, data: { ...data, ...patch } }, first.token, 400)
    const saved = await api('record', item, first.token)
    await api('record', item, first.token, 409)
    const deletion = { ...remove(item), ifSeq: saved.seq }
    await api('record', deletion, second.token, 403)
    await api('record', deletion, first.token)
    await api('record', item, first.token)
    await api('record', personal(second, kind, data), second.token)
  }
  const { records, personalization } = await api('sync', undefined, second.token)
  assert.equal(personalization, true)
  assert.equal(records.length, 5)
  assert.deepEqual(
    records.map((r) => r.data),
    examples.flatMap(([kind, data]) => (kind === 'cover' ? [data] : [data, data])),
  )
  for (const member of [first, second]) {
    const result = await api('sync', undefined, member.token)
    assert.deepEqual(
      result.records.filter((r) => r.kind === 'cover').map((r) => r.memberId),
      [member.memberId],
    )
  }
  const reset = personal(first, 'avatar', { image: '', style: 0 }, records[0].seq)
  await api('record', reset, first.token)
  assert.deepEqual(
    (await api('sync?after=' + records.at(-1).seq, undefined, second.token)).records[0].data,
    reset.data,
  )
})

test('性别仅本人可见，周期默认关闭且仅女性可写自己的摘要，资料变化自动撤回', async (t) => {
  const { api, first } = await setup(t)
  const second = await api('join', { name: '乙', invite: first.invite })
  const data = { day: '2026-12-27', phase: 'period' }
  const mine = personal(first, 'cycleStatus', data)
  const theirs = personal(second, 'cycleStatus', data)
  const self = { name: '甲', gender: 'female' }
  await api('record', photo(mine.id), second.token, 400)
  await api('record', mine, first.token, 403)
  for (const extra of [
    { gender: null },
    { gender: 'invalid' },
    { memberId: second.memberId },
    { cycleEnabled: true },
  ])
    await api('profile', { ...self, ...extra }, first.token, 400)
  await api('profile', { name: '乙', gender: 'male' }, second.token)
  await api('record', theirs, second.token, 403)
  await api('profile', self, first.token)
  const legacy = await api('profile', { name: '夏天' }, first.token)
  assert.deepEqual(legacy, { id: first.memberId, name: '夏天', gender: 'female' })
  const initial = await api('sync', undefined, second.token)
  assert.equal(initial.records.length, 0)
  assert.deepEqual(initial.members, [
    { id: first.memberId, name: '夏天' },
    { id: second.memberId, name: '乙', gender: 'male' },
  ])
  for (const patch of [
    { start: data.day },
    { flow: '中' },
    { note: '测试' },
    { day: '2026-02-29' },
    { phase: 'guess' },
    { phase: null },
  ])
    await api('record', { ...mine, data: { ...data, ...patch } }, first.token, 400)
  await api('record', theirs, first.token, 403)
  const status = await api('record', mine, first.token)
  assert.deepEqual((await api('sync', undefined, second.token)).records, [status])
  const deletion = { ...remove(mine), ifSeq: status.seq }
  await api('record', deletion, second.token, 403)
  const refreshed = await api(
    'record',
    { ...mine, ifSeq: status.seq, data: { ...data, phase: 'unknown' } },
    first.token,
  )
  await api('record', deletion, first.token)
  await api('record', { ...mine, ifSeq: refreshed.seq }, first.token, 409)
  await api('record', { ...mine, ifSeq: status.seq }, first.token, 409)
  const enabled = await api('record', { ...mine, data: { ...data, phase: 'unknown' } }, first.token)
  await api('profile', { name: '乙', gender: 'female' }, second.token)
  const other = await api('record', theirs, second.token)
  await api('record', { ...mine, ifSeq: enabled.seq }, second.token, 403)
  await api('profile', { ...self, gender: 'unspecified' }, first.token)
  const changed = await api('sync?after=' + other.seq, undefined, second.token)
  assert.equal(changed.records.length, 1)
  const revoked = changed.records[0]
  assert.equal(revoked.id, mine.id)
  assert.equal(revoked.deleted, true)
  assert.deepEqual(revoked.data, {})
  await api('record', mine, first.token, 403)
  await api('profile', self, first.token)
  assert.deepEqual((await api('sync', undefined, first.token)).records, [other, revoked])
})

test('撤回周期提醒写入失败时，昵称、性别和游标全部回滚', () => {
  const store = new Store(':memory:')
  try {
    const user = store.create('甲')
    const member = store.authenticate('Bearer ' + user.token)
    store.profile(member, '甲', 'female')
    store.save(member, personal(user, 'cycleStatus', { day: '2026-12-27', phase: 'luteal' }))
    const before = store.sync(member, '0')
    store.db.exec(`CREATE TRIGGER block BEFORE UPDATE ON records WHEN OLD.kind='cycleStatus'
      BEGIN SELECT RAISE(ABORT,'revoke rollback'); END`)
    assert.throws(() => store.profile(member, '乙', 'male'), /revoke rollback/)
    assert.deepEqual(store.sync(member, '0'), before)
  } finally {
    store.close()
  }
})
