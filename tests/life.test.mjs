import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectLife, localChanges, habitId, pinId } from '../src/lib/life.ts'
import { seed } from '../src/lib/model.ts'

const members = [
  { id: 'A', name: '桃' },
  { id: 'B', name: '屿' },
]
const record = (kind, id, memberId, data, updatedAt = 1) => ({
  kind,
  id,
  memberId,
  data,
  seq: 0,
  updatedAt,
})
const photo = (id, memberId = 'A', date = '2026-02-01', at = 2) =>
  record('photo', id, memberId, { image: id, action: 'picnic', date }, at)
const reply = (id, companionId = '', gift = 'tea') =>
  record('echo', 'reply-' + id, 'B', { photoId: id, companionId, gift, text: '记得' }, 3)
const choose = (who, gift = 'tea', state = 'yes') =>
  record('habit', habitId(who, 'picnic'), who, { action: 'picnic', gift, state })
const place = (spot, photoId) => record('pin', pinId(spot), 'A', { spot, photoId })
const derive = (...rows) => projectLife(rows, members)
test('旧版只有照片的空间直接展示三件物品，固定同一件照片只占一个位置', () => {
  const photos = [photo('A'), photo('B'), photo('C'), photo('D', 'A', '2025-01-01')]
  const original = structuredClone(photos)
  assert.equal(derive(...photos).display.table.id, 'A')
  const pinned = derive(...photos, place('wall', 'D'))
  assert.deepEqual(
    Object.values(pinned.display)
      .map((p) => p.id)
      .sort(),
    ['A', 'B', 'D'],
  )
  assert.equal(pinned.keepsakes.wall.id, 'D')
  assert.equal(pinned.pinned.get('D'), 'wall')
  assert.equal(derive(...photos.reverse(), place('wall', '')).display.wall.id, 'C')
  assert.deepEqual(photos.reverse(), original)
})
test('两端同日提议总把自己的照片放在回应中，跨日和示例不自动配对', () => {
  const a = photo('a'),
    b = photo('b', 'B')
  const both = derive(a, b)
  assert.deepEqual(both.duet('A'), { target: b, mine: a })
  assert.deepEqual(both.duet('B'), { target: a, mine: b })
  assert.equal(both.echoes.size, 0)
  assert.equal(derive(a, b, reply('a', 'b')).duet('A'), undefined)
  assert.equal(derive(a, photo('c', 'B', '2026-02-02')).duet('A'), undefined)
  assert.equal(derive(a, { ...b, sample: true }).duet('A'), undefined)
})
test('不同照片各计一次，撤回或修改礼物会重算，示例与真实回应分开', () => {
  const a = photo('a'),
    b = photo('b')
  assert.equal(derive(a, reply('a'), reply('a')).suggestion('picnic'), undefined)
  assert.equal(derive(a, b, reply('a'), reply('b', '', 'star')).suggestion('picnic'), undefined)
  assert.equal(derive(a, b, reply('a'), { ...reply('b'), deleted: true }).suggestion('picnic'), undefined)
  const valid = derive(a, b, reply('a'), reply('b'))
  assert.deepEqual(valid.suggestion('picnic'), { gift: 'tea', count: 2 })
  assert.equal(valid.pending, 'picnic')
  assert.equal(valid.active('picnic'), undefined)
  assert.equal(derive(...seed()).pending, 'picnic')
  assert.equal(derive(...seed(), a, reply('a')).suggestion('picnic'), undefined)
})
test('两位成员必须分别选择同一礼物，停用与删除任一选择立即失效', () => {
  const a = choose('A'),
    b = choose('B')
  assert.equal(derive(a).active('picnic'), undefined)
  assert.equal(derive(a, choose('B', 'flower')).active('picnic'), undefined)
  assert.equal(derive(a, choose('B', 'tea', 'no')).active('picnic'), undefined)
  assert.equal(derive(a, { ...b, deleted: true }).active('picnic'), undefined)
  assert.equal(derive(a, { ...b, memberId: 'A' }).active('picnic'), undefined)
  assert.equal(derive(a, b).active('picnic'), 'tea')
  assert.equal(derive(a, b).active('walk'), undefined)
  assert.equal(derive(a, b).echoes.size, 0)
  assert.equal(projectLife([a, b], members.slice(0, 1)).active('picnic'), undefined)
})
test('本机写入限制回应人、配图来源、重复回应、占位和选择归属', () => {
  const rows = [photo('a'), photo('b', 'B'), photo('c'), place('table', 'a')]
  assert.throws(() => localChanges(rows, [reply('b')]))
  assert.throws(() => localChanges(rows, [reply('a', 'c')]))
  assert.throws(() => localChanges([...rows, reply('a')], [{ ...reply('a'), id: 'another' }]))
  assert.throws(() => localChanges(rows, [place('wall', 'a')]))
  assert.throws(() => localChanges(rows, [{ ...choose('A'), memberId: 'B' }]))
  assert.deepEqual(localChanges(rows, [reply('a', 'b')]), [reply('a', 'b')])
})
test('本机删除配图保留回应原话，清除多张照片时同步清理引用且不删除习惯决定', () => {
  const a = photo('a'),
    b = photo('b', 'B'),
    echo = reply('a', 'b')
  const rows = [a, b, echo, place('wall', 'a'), choose('A')]
  const drop = (p) => ({ ...p, deleted: true })
  const replyChange = localChanges(rows, [drop(b)]).find((x) => x.kind === 'echo')
  assert.equal(replyChange.data.companionId, '')
  assert.equal(replyChange.data.text, echo.data.text)
  const changes = localChanges(rows, [drop(a), drop(b)])
  assert.equal(changes.length, 4)
  assert.ok(changes.every((x) => x.deleted && x.kind !== 'habit'))
  assert.equal(derive(a, b, echo).companion(echo), b)
  assert.equal(derive(a, echo).companion(echo), undefined)
  assert.equal(derive(b, echo).echoes.size, 0)
})

test('本机同事务移动摆放并清除原位置，过期版本不得移动', () => {
  const first = photo('a'),
    source = { ...place('table', 'a'), seq: 22 },
    target = { ...place('wall', 'a'), seq: 23 }
  const rows = [first, source]
  assert.throws(() => localChanges(rows, [target], { table: 9, shelf: 0, wall: 0 }))
  const changes = localChanges(rows, [target], { table: 22, shelf: 0, wall: 0 })
  assert.equal(changes.find((r) => r.id === source.id).deleted, true)
  assert.equal(changes.find((r) => r.id === target.id).data.photoId, 'a')
  assert.equal(derive(first, source, target).pinned.get('a'), 'wall')
  assert.equal(derive(first, target, source).pinned.get('a'), 'wall')
})
test('平行生活以最新回应优先，连续上传可翻看，已删除内容及时移除', () => {
  const photos = Array.from({ length: 12 }, (_, i) => photo('photo-' + i, 'A', '2026-02-01', i + 1))
  const echo = { ...reply('photo-0'), updatedAt: 13 }
  const result = derive(...photos, echo)
  assert.equal(result.latest.id, 'photo-0')
  assert.equal(result.recent.length, 10)
  assert.equal(result.recent[1].id, 'photo-11')
  assert.equal(derive(...photos, { ...echo, deleted: true }).latest.id, 'photo-11')
})
