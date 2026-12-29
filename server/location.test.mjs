import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { makeServer } from './index.mjs'
import { LocationShares } from './location.mjs'
import { snapshot } from './snapshot.mjs'

const point = { latitude: 31.2, longitude: 121.5, accuracy: 6.5, address: '虚构示例路 17 号' }
const start = (version, duration = 15, mode = 'manual') => ({
  action: 'start',
  version,
  duration,
  mode,
  ...point,
})
const switchMode = ({ version, revision }, mode) => ({ action: 'mode', version, revision, mode })
const update = (version, revision = 1) => ({
  action: 'update',
  version,
  revision,
  ...point,
  address: '',
  latitude: 0,
})
const automatic = ({ version, revision }) => ({ ...update(version, revision), action: 'auto' })
const stop = { action: 'stop' }
const endpoint = 'sync?after=0&location=1'

async function serve(t, env = {}, trialKey) {
  const server = makeServer({ env: { DB_PATH: ':memory:', ...env }, trialKey })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  async function close() {
    if (!server.listening) return
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  }
  t.after(close)
  const api = async (path, token, body, status = 200) => {
    const res = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(trialKey ? { 'X-Heartnest-Trial': trialKey } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
    })
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const result = await res.json()
    assert.equal(res.status, status, path + ' ' + (result.error || res.status))
    return result
  }
  const pair = async () => {
    const a = await api('create', null, { name: '甲' })
    const b = await api('join', null, { name: '乙', invite: a.invite })
    return [a.token, b.token]
  }
  const read = async (token) => (await api(endpoint, token)).location
  return { api, pair, read, close }
}

test('局域网体验空间禁止共享位置和调用地图服务', async (t) => {
  const { api, pair, read } = await serve(t, {}, 'test-trial')
  const [a, b] = await pair()
  assert.equal(await read(a), undefined)
  await api('location', a, undefined, 403)
  await api('location', a, stop, 403)
  await api('address', b, {}, 403)
})

test('位置仅在双方完成配对后、显式请求时可见，不经过记录和游标', async (t) => {
  const { api, pair, read } = await serve(t)
  for (const [path, body] of [
    [endpoint, undefined],
    ['location', undefined],
    ['location', stop],
  ])
    await api(path, null, body, 401)
  const solo = await api('create', null, { name: '丙' })
  assert.equal(await read(solo.token), undefined)
  await api('location', solo.token, undefined, 403)
  await api('location', solo.token, stop, 403)
  const [a, b] = await pair()
  const [outside] = await pair()
  const initial = await read(a)
  assert.equal(initial.activeUntil, 0)
  assert.equal(initial.mine, null)
  assert.equal(initial.other, null)
  assert.equal(initial.geocoder, false)
  const started = await api('location', a, start(initial.version, 60))
  assert.notEqual(started.version, initial.version)
  assert.equal(started.activeUntil, started.serverNow + 3_600_000)
  assert.deepEqual(started.mine, {
    ...point,
    updatedAt: started.serverNow,
    expiresAt: started.activeUntil,
  })
  const incoming = await read(b)
  assert.deepEqual(incoming.other, started.mine)
  assert.equal(incoming.activeUntil, 0)
  assert.equal(incoming.mine, null)
  assert.ok(!JSON.stringify(incoming).includes(started.version))
  for (const path of ['sync', 'sync?location=0', 'sync?after=0&location=true']) {
    const result = await api(path, b)
    assert.equal(result.location, undefined)
    assert.equal(result.cursor, 0)
    assert.deepEqual(result.records, [])
  }
  assert.equal((await read(outside)).other, null)
  await api('location', outside, start(started.version), 409)
  await api('record', a, { id: 'pos', kind: 'location', data: point }, 400)
  await api('location', b, { ...stop, memberId: '甲' }, 400)
  await api('location', b, update(started.version), 409)
  await api('location', b, start(incoming.version, 480))
  const changed = await api('location', a, update(started.version))
  assert.equal(changed.activeUntil, started.activeUntil)
  assert.equal(changed.version, started.version)
  assert.equal(changed.mine.address, '')
  assert.equal(changed.mine.latitude, 0)
  assert.deepEqual((await read(b)).other, changed.mine)
  const withdrawn = await api('location', a, stop)
  assert.equal(withdrawn.mine, null)
  assert.equal(withdrawn.activeUntil, 0)
  assert.equal(withdrawn.other.address, point.address)
  assert.equal((await read(b)).other, null)
  await api('leave', b, {})
  await api(endpoint, a, undefined, 401)
  await api('location', b, stop, 401)
})

test('常规同步只显式通知共享状态，地图坐标按需读取，撤回重试不拉取伴侣位置', async (t) => {
  const { api, pair } = await serve(t)
  const [a, b] = await pair()
  async function status(token) {
    const result = await api('sync?after=0&location=status', token)
    assert.equal(result.cursor, 0)
    assert.deepEqual(result.records, [])
    assert.doesNotMatch(JSON.stringify(result.location), /latitude|longitude|accuracy|address|虚构/)
    assert.equal(result.location.other, undefined)
    assert.equal(result.location.mine, undefined)
    return result.location
  }
  const initial = await status(a)
  assert.equal(initial.otherExpiresAt, 0)
  const shared = await api('location', a, start(initial.version))
  const first = await status(b)
  assert.equal(first.otherRef, shared.mineRef)
  assert.equal(first.otherExpiresAt, shared.mine.expiresAt)
  assert.ok(!JSON.stringify(first).includes(shared.version))
  assert.deepEqual((await api('location', b)).other, shared.mine)
  await api('location', b, start(first.version))
  const next = await api('location', a, update(shared.version))
  assert.notEqual((await status(b)).otherRef, first.otherRef)
  assert.deepEqual((await api('location', b)).other, next.mine)
  const withdrawn = await api('location?status=1', a, stop)
  assert.equal(withdrawn.other, undefined)
  assert.equal(withdrawn.mineRef, null)
  assert.equal((await status(b)).otherRef, null)
  assert.equal((await api('location', b)).other, null)
})

test('停止优先于迟到的开始和刷新，过期请求不会复活位置或延长共享时间', async (t) => {
  const { api, pair, read } = await serve(t)
  const [a, b] = await pair()
  const pending = start((await read(a)).version)
  const stopped = await api('location', a, stop)
  await api('location', a, pending, 409)
  await api('location', a, update(stopped.version), 409)
  const body = start(stopped.version)
  const active = await api('location', a, body)
  await api('location', a, body, 409)
  const off = await api('location', a, stop)
  const late = update(active.version)
  await api('location', a, late, 409)
  assert.equal((await read(b)).other, null)
  const again = await api('location', a, start(off.version))
  await api('location', a, late, 409)
  assert.deepEqual((await read(b)).other, again.mine)
})

test('带版本的停止只撤回对应授权，迟到的旧通知不能影响后续授权', async (t) => {
  const { api, pair } = await serve(t)
  const [a, b] = await pair()
  const status = 'location?status=1'
  const initial = await api(status, a)
  const active = await api(status, a, start(initial.version, 60, 'auto'))
  const stopCurrent = { ...stop, version: active.version }
  await api(status, a, { ...stop, version: null }, 400)
  await api(status, b, stopCurrent, 409)
  await api(status, a, automatic(active))
  const ended = await api(status, a, stopCurrent)
  assert.equal(ended.mode, 'manual')
  assert.equal(ended.legacy, false)
  assert.equal(ended.mineUpdatedAt, 0)
  assert.equal(ended.activeUntil, 0)
  assert.equal(ended.mineRef, null)
  assert.equal((await api('location', b)).other, null)
  const restarted = await api('location', a, start(ended.version))
  await api(status, a, stopCurrent, 409)
  await api(status, a, automatic(active), 409)
  assert.deepEqual((await api('location', b)).other, restarted.mine)
})

test('同一次共享的刷新必须使用本人的最新点位版本，拒绝迟到或缺少版本的提交', async (t) => {
  const { api, pair, read } = await serve(t)
  const [a, b] = await pair()
  const initial = await read(a)
  assert.equal(initial.revision, 0)
  const active = await api('location', a, start(initial.version))
  assert.equal(active.revision, 1)
  const stale = update(active.version, active.revision)
  const second = await api('location', a, { ...stale, latitude: 12 })
  assert.equal(second.revision, 2)
  for (const revision of [1, 0, undefined, null, '2', 3]) {
    const err = await api('location', a, { ...stale, revision }, 409)
    assert.equal(err.code, 'CONFLICT')
  }
  const peer = await read(b)
  assert.equal(peer.revision, 0)
  assert.deepEqual(peer.other, second.mine)
  assert.equal((await read(a)).revision, second.revision)
  const third = await api('location', a, update(active.version, second.revision))
  assert.equal(third.revision, 3)
  const restarted = await api('location', a, start(active.version))
  assert.equal(restarted.revision, 1)
  assert.equal((await api('location', a, stop)).revision, 0)
})

test('同一毫秒内读取、更新和撤回快照都有递增的全服务序号', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_700_000_000_000 })
  const service = new LocationShares()
  t.after(() => service.close())
  const a = { roomId: 'room', id: 'a' }
  const b = { roomId: 'room', id: 'b' }
  const initial = service.snapshot(a)
  const active = service.write(a, start(initial.version))
  const snapshots = [
    initial,
    active,
    service.snapshot({ roomId: 'second', id: 'c' }),
    service.write(a, update(active.version)),
    service.snapshot(b),
    service.write(a, stop),
    service.snapshot(b),
  ]
  for (const [i, s] of snapshots.entries()) {
    assert.equal(s.serverNow, initial.serverNow)
    assert.equal(s.serial, i + 1)
  }
  assert.notEqual(snapshots[4].other, null)
  assert.equal(snapshots[6].other, null)
})

test('手动和自动模式仅本人可切换，保留最后位置、时间和截止，旧请求不能覆盖新状态', async (t) => {
  const { api, pair } = await serve(t)
  const [a, b] = await pair()
  const initial = await api('location', a)
  assert.equal(initial.mode, 'manual')
  await api('location', a, switchMode(initial, 'auto'), 409)
  const active = await api('location', a, start(initial.version, 480))
  assert.equal(active.mode, 'manual')
  const change = switchMode(active, 'auto')
  await api('location', b, change, 409)
  for (const patch of [{ mode: null }, { mode: 'on' }, { mode: undefined }, { duration: 60 }, { ...point }])
    await api('location', a, { ...change, ...patch }, 400)
  const auto = await api('location?status=1', a, change)
  assert.equal(auto.mode, 'auto')
  assert.equal(auto.version, active.version)
  assert.equal(auto.revision, 2)
  assert.equal(auto.mineRef, active.mineRef)
  assert.equal(auto.activeUntil, active.activeUntil)
  assert.equal(auto.mine, undefined)
  const current = (await api('sync?after=0&location=status', a)).location
  assert.equal(current.mode, 'auto')
  assert.deepEqual((await api('location', a)).mine, active.mine)
  const peer = await api('location', b)
  assert.equal(peer.mode, 'manual')
  assert.deepEqual(peer.other, active.mine)
  assert.ok(!JSON.stringify(peer).includes(active.version))
  await api('location', a, change, 409)
  await api('location', a, update(active.version), 409)
  const refresh = update(auto.version, auto.revision)
  await api('location', a, { ...refresh, mode: 'manual' }, 400)
  const changed = await api('location', a, refresh)
  assert.equal(changed.mode, 'auto')
  assert.equal(changed.mine.expiresAt, active.activeUntil)
  assert.notEqual(changed.mineRef, auto.mineRef)
  const manual = await api('location', a, switchMode(changed, 'manual'))
  assert.equal(manual.mode, 'manual')
  assert.equal(manual.revision, 4)
  assert.deepEqual(manual.mine, changed.mine)
  assert.equal(manual.activeUntil, active.activeUntil)
  await api('location', a, update(changed.version, changed.revision), 409)
  await api('location', a, stop)
  await api('location', a, switchMode(manual, 'auto'), 409)
  assert.equal((await api('location', b)).other, null)
})

test('自动请求只在本人授权自动模式时生效，状态读写不携带双方坐标或地址', async (t) => {
  const { api, pair } = await serve(t)
  const [a, b] = await pair()
  const path = 'location?status=1'
  const status = async (token, body) => {
    const result = await api(path, token, body)
    assert.doesNotMatch(JSON.stringify(result), /latitude|longitude|accuracy|address|虚构/)
    assert.equal(result.mine, undefined)
    assert.equal(result.other, undefined)
    return result
  }
  const first = await status(a)
  assert.equal(first.legacy, false)
  assert.equal(first.mineUpdatedAt, 0)
  await api(path, a, automatic(first), 409)
  const manual = await status(a, start(first.version))
  assert.equal(manual.legacy, false)
  assert.equal(manual.mineUpdatedAt, manual.serverNow)
  await api(path, a, automatic(manual), 409)
  const peer = await status(b)
  assert.equal(peer.mineUpdatedAt, 0)
  await status(b, start(peer.version))
  const enabled = await status(a, switchMode(manual, 'auto'))
  assert.equal(enabled.mineUpdatedAt, manual.mineUpdatedAt)
  await api(path, b, automatic(enabled), 409)
  for (const patch of [{ mode: 'auto' }, { updatedAt: 123 }, { mineUpdatedAt: 456 }, { duration: 15 }])
    await api(path, a, { ...automatic(enabled), ...patch }, 400)
  const written = await status(a, automatic(enabled))
  assert.equal(written.mode, 'auto')
  assert.equal(written.revision, enabled.revision + 1)
  assert.equal(written.mineUpdatedAt, written.serverNow)
  assert.equal((await status(a)).mineUpdatedAt, written.serverNow)
  assert.equal((await api('location', b)).other.latitude, 0)
  await api(path, a, automatic(enabled), 409)
  const disabled = await status(a, switchMode(written, 'manual'))
  await api(path, a, automatic(written), 409)
  await api(path, a, automatic(disabled), 409)
  assert.equal((await status(a)).mineRef, written.mineRef)
})

test('无论是否自动更新，只有最新位置保留到授权截止，最后一次刷新也不能延长时限', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_700_000_000_000 })
  const locations = new LocationShares()
  t.after(() => locations.close())
  const a = { roomId: 'room', id: 'a' }
  const b = { roomId: 'room', id: 'b' }
  const manual = locations.write(a, start(locations.snapshot(a).version))
  const auto = locations.write(b, start(locations.snapshot(b).version, 15, 'auto'))
  assert.equal(auto.mode, 'auto')
  t.mock.timers.tick(899_999)
  assert.deepEqual(locations.snapshot(a).other, auto.mine)
  assert.deepEqual(locations.snapshot(b).other, manual.mine)
  const latest = locations.write(b, automatic(auto))
  assert.equal(latest.mine.expiresAt, Date.now() + 1)
  assert.deepEqual(locations.snapshot(a).other, latest.mine)
  assert.equal(latest.mine.address, '')
  t.mock.timers.tick(1)
  for (const member of [a, b]) {
    const expired = locations.snapshot(member)
    assert.equal(expired.mine, null)
    assert.equal(expired.other, null)
    assert.equal(expired.otherExpiresAt, 0)
    assert.equal(expired.activeUntil, 0)
    assert.equal(expired.mode, 'manual')
    assert.equal(expired.mineUpdatedAt, 0)
  }
  assert.throws(() => locations.write(a, update(manual.version)), { code: 'CONFLICT' })
  assert.throws(() => locations.write(b, switchMode(latest, 'manual')), { code: 'CONFLICT' })
  assert.throws(() => locations.write(b, automatic(latest)), { code: 'CONFLICT' })
})

test('旧版未指定模式时仍在三分钟后隐藏定位，不能在旧授权上直接开启自动模式', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_700_000_000_000 })
  const locations = new LocationShares()
  t.after(() => locations.close())
  const a = { roomId: 'room', id: 'a' },
    b = { roomId: 'room', id: 'b' }
  const active = locations.write(a, {
    action: 'start',
    version: locations.snapshot(a).version,
    duration: 15,
    ...point,
  })
  assert.equal(active.mode, 'manual')
  assert.equal(active.legacy, true)
  assert.equal(locations.snapshot(b).legacy, false)
  assert.throws(() => locations.write(a, automatic(active)), { code: 'CONFLICT' })
  assert.throws(() => locations.write(a, switchMode(active, 'auto')), { code: 'CONFLICT' })
  const refresh = update(active.version)
  t.mock.timers.tick(179_999)
  assert.deepEqual(locations.snapshot(b).other, active.mine)
  t.mock.timers.tick(1)
  assert.equal(locations.snapshot(b).other, null)
  assert.equal(locations.snapshot(a).mine, null)
  assert.equal(locations.snapshot(a).mineUpdatedAt, 0)
  assert.equal(locations.snapshot(a).legacy, true)
  assert.equal(locations.snapshot(a).revision, active.revision)
  assert.equal(locations.snapshot(a).activeUntil, active.activeUntil)
  t.mock.timers.tick(719_000)
  const last = locations.write(a, refresh)
  assert.equal(last.mine.expiresAt, active.activeUntil)
  assert.equal(last.mine.expiresAt, Date.now() + 1000)
  t.mock.timers.tick(1000)
  assert.equal(locations.snapshot(b).other, null)
  const off = locations.snapshot(a)
  assert.equal(off.activeUntil, 0)
  assert.equal(off.revision, 0)
  assert.notEqual(off.version, active.version)
  assert.throws(() => locations.write(a, refresh), { code: 'CONFLICT' })
  locations.write(a, start(off.version))
  locations.clear(a.roomId)
  assert.equal(locations.snapshot(b).other, null)
})

test('位置接口拒绝越界坐标、伪造时间或身份、非法时长、控制字符与超限请求', async (t) => {
  const { api, pair, read } = await serve(t)
  const [a] = await pair()
  const original = await read(a)
  const body = start(original.version)
  for (const patch of [
    { latitude: -91 },
    { longitude: 181 },
    { latitude: '31' },
    { longitude: null },
    { accuracy: -1 },
    { accuracy: 100001 },
    { accuracy: null },
    { duration: 0 },
    { duration: '60' },
    { mode: false },
    { mode: null },
    { mode: 'automatic' },
    { address: null },
    { address: '空\n白' },
    { address: 'x'.repeat(301) },
    { version: undefined },
    { updatedAt: 2 },
    { expiresAt: 99 },
    { roomId: 'r' },
    { memberId: 'b' },
    { action: 'read' },
  ])
    await api('location', a, { ...body, ...patch }, 400)
  await api('location', a, { ...body, address: 'x'.repeat(4096) }, 413)
  assert.equal((await read(a)).version, original.version)
  const active = await api('location', a, body)
  await api('location', a, { ...update(active.version), duration: 480 }, 400)
  assert.deepEqual((await read(a)).mine, active.mine)
})

test('频繁刷新达到限额后仍可关闭本人的位置', async (t) => {
  const { api, pair, read } = await serve(t)
  const [a, b] = await pair()
  const current = await api('location', a, start((await read(a)).version))
  for (let i = 1; i < 30; i++) await api('location', a, update(current.version, i))
  await api('location', a, update(current.version, 30), 429)
  await api('location', a, stop)
  assert.equal((await read(b)).other, null)
})

test('位置不写 SQLite 和备份，服务重启使历史共享失效，地址服务仅公开能力标识', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'heartnest-location-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'local.sqlite')
  const env = { DB_PATH: path, TENCENT_MAP_KEY: 'test-geocoder-never-send' }
  const { api, pair, read, close } = await serve(t, env)
  const [a, b] = await pair()
  const before = readFileSync(path)
  const active = await api('location', a, start((await read(a)).version))
  assert.equal(active.geocoder, true)
  assert.ok(!JSON.stringify(active).includes(env.TENCENT_MAP_KEY))
  const backup = path + '.copy'
  const counts = await snapshot('backup', path, backup)
  assert.equal(counts.records, 0)
  assert.ok(!readFileSync(backup).includes(point.address))
  await close()
  assert.deepEqual(readFileSync(path), before)
  const next = await serve(t, env)
  assert.equal((await next.read(b)).other, null)
  assert.equal((await next.read(a)).activeUntil, 0)
  await next.api('location', a, update(active.version), 409)
})
