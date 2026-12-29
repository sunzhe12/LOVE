import assert from 'node:assert/strict'
import test from 'node:test'
import { destinations, meters, project } from '../src/lib/footprints.ts'
import { Store } from '../server/store.mjs'

const photo = (id, latitude, longitude, name = '码头') => ({
  id,
  data: { place: { latitude, longitude, name } },
})
test('同名地点相近才合并，保留未打卡照片，跨日期变更线不会重复计算', () => {
  const a = photo('a', 1, 179.9999),
    b = photo('b', 1, -179.9999),
    c = photo('c', 1, 21),
    legacy = { id: 'legacy', data: {} }
  assert.ok(meters(a.data.place, b.data.place) < 25)
  const result = destinations([a, b, c, legacy])
  assert.deepEqual(
    result.places.map((g) => g.photos),
    [[a, b], [c]],
  )
  assert.deepEqual(result.unplaced, [legacy])
  assert.equal(destinations([c, photo('d', 1, 21, '码头咖啡')]).places.length, 2)
})
test('地球中心、东西半球、背面遮挡和极点的投影', () => {
  const shanghai = photo('sh', 31, 121).data.place
  const center = { lat: 31, lon: 121 }
  const projected = project(shanghai, center)
  assert.ok(Math.hypot(projected.x, projected.y) < 1e-8 && projected.z > 0.999)
  assert.ok(project({ ...shanghai, longitude: 122 }, center).x > 0)
  assert.ok(project({ ...shanghai, latitude: 90 }, center).y < 0)
  assert.ok(project({ latitude: -31, longitude: -59 }, center).z < -0.999)
})
test('固定摆件位仅本人能设置，拒绝越权、过期和任意模型', (t) => {
  const store = new Store(':memory:')
  t.after(() => store.close())
  const a = store.create('A'),
    b = store.join('B', a.invite)
  const first = store.authenticate('Bearer ' + a.token),
    second = store.authenticate('Bearer ' + b.token)
  const data = { item: 'cactus', color: 'mint' }
  const item = { id: 'decor_' + first.id, kind: 'decor', ifSeq: 0, data }
  assert.equal(store.sync(first, '0').decor, true)
  const saved = store.save(first, item)
  assert.deepEqual(store.sync(second, '0').records, [saved])
  assert.throws(() => store.save(second, { ...item, ifSeq: saved.seq }), { code: 'FORBIDDEN' })
  assert.throws(() => store.save(first, item), { code: 'CONFLICT' })
  for (const patch of [{ item: 'random' }, { color: 'green' }, { x: 4 }])
    assert.throws(() => store.save(first, { ...item, ifSeq: saved.seq, data: { ...data, ...patch } }), {
      code: 'INVALID_INPUT',
    })
})
