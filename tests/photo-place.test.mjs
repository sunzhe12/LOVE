import assert from 'node:assert/strict'
import test from 'node:test'
import { Store } from '../server/store.mjs'
import { submission } from '../src/lib/uploadDraft.ts'

const draft = {
  id: 'beach',
  date: '2026-06-20',
  createdAt: 100,
  image:
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/VscvDQAAAABJRU5ErkJggg==',
  text: '海风',
  souvenir: 'shell',
  attempt: { action: 'walk', label: '散步', room: false },
}
const place = { latitude: -31.234567, longitude: -120.012345, name: '测试海岸', accuracy: 15 }
const data = submission(draft).data

function pair(t) {
  const store = new Store(':memory:')
  t.after(() => store.close())
  const first = store.create('甲')
  const second = store.join('乙', first.invite)
  const member = (session) => store.authenticate('Bearer ' + session.token)
  return { store, a: member(first), b: member(second), outside: member(store.create('丙')) }
}

test('无地点的旧草稿仍可保存。选点后只保留选定字段，重试和移除都不会把暂存的地址或时间带入照片', () => {
  assert.ok(!('place' in data))
  const next = {
    ...draft,
    place: { ...place, name: ' 测试海岸 ', address: '仅系统查询', capturedAt: 1000, expiresAt: 2000 },
  }
  const saved = submission(next)
  assert.deepEqual(saved.data.place, place)
  assert.deepEqual(submission(structuredClone(next)), saved)
  assert.deepEqual(submission({ ...next, place: undefined }).data, data)
  assert.deepEqual(
    submission({ ...draft, place: { ...place, accuracy: undefined, name: ' ' } }).data.place,
    { latitude: place.latitude, longitude: place.longitude, name: '31.235°S · 120.012°W' },
  )
})

test('照片打卡保留物品，双人空间同步，其他空间不可见，仅作者能改名、移除或删除', (t) => {
  const { store, a, b, outside } = pair(t)
  assert.equal(store.sync(a, '0').photoPlaces, true)
  const input = { id: 'photo1', kind: 'photo', data: { ...data, place }, createOnly: true }
  const created = store.save(a, input)
  assert.deepEqual(store.save(a, input), created)
  assert.deepEqual(store.sync(b, '0').records, [created])
  assert.deepEqual(store.sync(outside, '0').records, [])
  const edit = {
    id: input.id,
    kind: 'photo',
    ifSeq: created.seq,
    data: { ...data, place: { ...place, name: '早晨的海边' } },
  }
  assert.throws(() => store.save(b, edit), { code: 'FORBIDDEN' })
  assert.throws(() => store.save(b, { ...edit, data }), { code: 'FORBIDDEN' })
  assert.throws(() => store.save(b, { id: input.id, kind: 'photo', deleted: true }), { code: 'FORBIDDEN' })
  const renamed = store.save(a, edit)
  assert.equal(store.sync(b, String(created.seq)).records[0].data.place.name, edit.data.place.name)
  assert.throws(() => store.save(a, edit), { code: 'CONFLICT' })
  const cleared = store.save(a, { ...edit, data, ifSeq: renamed.seq })
  assert.deepEqual(cleared.data, data)
  assert.deepEqual(store.sync(b, '0').records[0].data, data)
  const replaced = store.save(a, { ...edit, ifSeq: cleared.seq })
  store.save(a, { id: input.id, kind: 'photo', deleted: true, ifSeq: replaced.seq })
  assert.deepEqual(store.sync(b, '0').records[0].data, {})
})

test('拒绝畸形地点、过界经纬度、隐藏字段、控制字符和不合理精度，地图手动选点可省略精度', (t) => {
  const { store, a } = pair(t)
  for (const bad of [
    null,
    [],
    'test',
    {},
    { ...place, name: '' },
    { ...place, name: '测试\n标题' },
    { ...place, name: '地'.repeat(81) },
    { ...place, name: ' ' },
    { ...place, latitude: 90.001 },
    { ...place, longitude: -181 },
    { ...place, latitude: '1' },
    { ...place, longitude: NaN },
    { ...place, longitude: null },
    { ...place, accuracy: -1 },
    { ...place, accuracy: 100001 },
    { ...place, accuracy: Infinity },
    { ...place, token: 'ignored' },
    { ...place, expiresAt: 123 },
  ]) {
    assert.throws(() => store.save(a, { id: 'x', kind: 'photo', data: { ...data, place: bad } }), {
      code: 'INVALID_INPUT',
    })
  }
  assert.throws(() => store.save(a, { id: 'msg', kind: 'message', data: { text: 'hello', place } }), {
    code: 'INVALID_INPUT',
  })
  assert.deepEqual(store.sync(a, '0').records, [])
  for (const [idx, val] of [
    [0, 0],
    [90, 180],
    [-90, -180],
  ].entries()) {
    const pin = { latitude: val[0], longitude: val[1], name: '地图选点' }
    assert.deepEqual(
      store.save(a, { id: 'm' + idx, kind: 'photo', data: { ...data, place: pin } }).data.place,
      pin,
    )
  }
})
