import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectLife, localChanges } from '../src/lib/life.ts'
import { seed } from '../src/lib/model.ts'

import { souvenirFor, venueFor, souvenirs, artFor } from '../src/lib/memory.ts'
import { existsSync } from 'node:fs'
import { submission } from '../src/lib/uploadDraft.ts'
const record = (kind, id, memberId, data, updatedAt = 1) => ({
  kind,
  id,
  memberId,
  data,
  seq: 0,
  updatedAt,
})
const photo = (id, memberId = 'A', date = '2026-02-01', at = 2) =>
  record('photo', id, memberId, { text: '', label: '', image: id, action: 'picnic', date }, at)
const reply = (id, companionId = '', gift = 'tea') =>
  record('echo', 'reply-' + id, 'B', { photoId: id, companionId, gift, text: '记得' }, 3)
const derive = (...rows) => projectLife(rows)
test('旧相册自动生成物品墙，旧位置和偏好不再添加物品', () => {
  const rows = seed()
  const life = derive(
    ...rows,
    record('pin', 'pin_table', 'me', { spot: 'table', photoId: 'sample-11' }),
    record('habit', 'habit_1', 'me', {}),
  )
  assert.equal(life.photos.length, 6)
  assert.equal(life.wall.size, 5)
  assert.equal(life.wall.get('shell')[0], life.photos[0])
  assert.deepEqual(
    life.wall.get('cake').map((p) => p.data.text),
    ['周末的下午茶', '春日野餐'],
  )
  assert.equal(life.wall.get('paw')[0].data.text, '小橘的午后')
  assert.equal(life.wall.get('flower')[0].data.text, '一束花的浪漫')
  assert.deepEqual(new Set([...life.wall.values()].flat()), new Set(life.photos))
  for (const key of Object.keys(souvenirs)) assert.ok(existsSync('public' + artFor(key)))
})
test('纪念物以本人选择为先，其次配文、标签、动作；地名和颜色不误判为海边', () => {
  const choose = (text, label = '', souvenir) => souvenirFor({ text, label, action: 'photo', souvenir })
  assert.equal(choose('去海边野餐', '甜品'), 'shell')
  assert.equal(choose('我们看海', '散步', 'bag'), 'bag')
  assert.equal(choose('Shanghai shopping'), 'bag')
  assert.equal(choose('上海的街角', '天空蓝'), 'camera')
  assert.equal(choose('海淀的花海'), 'flower')
  assert.equal(choose('', '本机识图 · 海边'), 'shell')
  assert.equal(choose('', '本机识图 · 萌宠'), 'paw')
  assert.equal(venueFor(choose('在沙滩上散步')), 'beach')
  assert.equal(venueFor(choose('逛商场吃蛋糕')), 'mall')
  assert.equal(venueFor(choose('在家歇息')), 'home')
})
test('改分类或删图会重新归组，按日期顺序聚合且保留原图和回应', () => {
  const a = photo('a'),
    b = photo('b', 'B', '2026-02-02'),
    c = photo('c', 'A', '2026-02-02', 4)
  const echo = { ...reply('a'), updatedAt: 6 }
  assert.deepEqual(derive(a, b, c, echo).wall.get('cake'), [c, b, a])
  const edited = { ...a, data: { ...a.data, souvenir: 'shell' } }
  const life = derive(b, c, edited, echo)
  assert.equal(life.latest, edited)
  assert.equal(life.echoes.get(edited.id), echo)
  assert.deepEqual(life.wall.get('shell'), [edited])
  assert.deepEqual(life.wall.get('cake'), [c, b])
  const removed = derive({ ...edited, deleted: true }, echo, b)
  assert.equal(removed.wall.has('shell'), false)
  assert.equal(removed.echoes.size, 0)
  assert.equal(removed.latest, b)
})
test('草稿与重试保留纪念物，自动匹配省略选择字段', () => {
  const draft = {
    id: 'abc',
    text: '海边',
    date: '2026-01-01',
    image: 'img',
    attempt: { action: 'walk', label: '户外' },
  }
  assert.equal('souvenir' in submission(draft).data, false)
  assert.equal(submission({ ...draft, souvenir: 'paw' }).data.souvenir, 'paw')
})
test('本机写入限制回应人、配图来源和重复回应', () => {
  const rows = [photo('a'), photo('b', 'B'), photo('c')]
  assert.throws(() => localChanges(rows, [reply('b')]))
  assert.throws(() => localChanges(rows, [reply('a', 'c')]))
  assert.throws(() => localChanges([...rows, reply('a')], [{ ...reply('a'), id: 'another' }]))
  assert.throws(() => localChanges(rows, [reply('missing')]))
  assert.deepEqual(localChanges(rows, [reply('a', 'b')]), [reply('a', 'b')])
})
test('本机删除配图保留回应原话，清除多张照片时同步清理引用', () => {
  const a = photo('a'),
    b = photo('b', 'B'),
    echo = reply('a', 'b')
  const rows = [a, b, echo]
  const drop = (p) => ({ ...p, deleted: true })
  const replyChange = localChanges(rows, [drop(b)]).find((x) => x.kind === 'echo')
  assert.equal(replyChange.data.companionId, '')
  assert.equal(replyChange.data.text, echo.data.text)
  const changes = localChanges(rows, [drop(a), drop(b)])
  assert.equal(changes.length, 3)
  assert.ok(changes.every((x) => x.deleted))
  assert.equal(derive(a, b, echo).companion(echo), b)
  assert.equal(derive(a, echo).companion(echo), undefined)
  assert.equal(derive(b, echo).echoes.size, 0)
})
