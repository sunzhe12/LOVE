import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  atHome,
  daySlot,
  emptyRoutine,
  fromCaption,
  periods,
  routineId,
  suggestions,
} from '../src/lib/routines.ts'
import { iso } from '../src/lib/model.ts'
const members = [
  { id: 'one', name: '星' },
  { id: 'two', name: '月' },
]
const monday = (h = 12) => new Date(2026, 11, 28, h, 0)
const sunday = (h = 12) => new Date(2026, 11, 27, h, 0)
const row = (id, activity) => ({
  kind: 'routine',
  memberId: id,
  id: routineId(id),
  data: { ...emptyRoutine(), weekday: periods.map(() => activity) },
})
test('五个时段覆盖午夜、清晨与日间交界，周末有独立安排', () => {
  assert.deepEqual(
    [0, 5, 6, 9, 10, 13, 14, 17, 18, 21, 22, 23].map((h) => daySlot(monday(h)).index),
    [4, 4, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4],
  )
  assert.equal(daySlot(sunday()).type, 'weekend')
  assert.equal(daySlot(monday()).type, 'weekday')
  for (let hour = 0; hour < 24; hour++)
    for (const date of [monday(hour), sunday(hour)]) {
      const [a, b] = atHome([], members, date)
      assert.ok(a && b && a !== b)
    }
})
test('作息跟随成员顺序，同一活动两人也可选，周末与工作日分别生效', () => {
  const a = row('one', 'tea'),
    b = row('two', 'tea')
  assert.deepEqual(atHome([b, a], members, monday()), ['tea', 'tea'])
  assert.deepEqual(atHome([b, a], members, sunday()), ['music', 'read'])
  assert.deepEqual(
    atHome(
      [
        { ...a, deleted: true },
        { ...b, id: a.id },
      ],
      members,
      monday(),
    ),
    ['work', 'read'],
  )
  assert.deepEqual(atHome([b], members.slice(0, 1), monday()), ['work', 'read'])
})
const photo = (d, text = '沙发上看书', h = 15) => {
  const date = new Date(2026, 11, d, h)
  return { kind: 'photo', data: { createdAt: +date, date: iso(date), text }, memberId: 'one' }
}
const ideas = (rows) => suggestions(rows, 'one', 'weekday', monday())
test('同一角色在不同日期的重复配文才形成建议。删除来源后撤销建议', () => {
  const a = photo(21),
    b = photo(22)
  assert.deepEqual(ideas([a, a, b])[2], { activity: 'read', dates: ['2026-12-22', '2026-12-21'] })
  assert.ok(
    ideas([
      a,
      a,
      { ...b, deleted: true },
      photo(23, '看书', 17 + 2),
      photo(26),
      photo(27),
      photo(30),
      photo(-101),
      { ...b, sample: true },
      { ...b, memberId: 'two' },
      { ...b, data: { ...b.data, date: '2026-12-10' } },
    ]).every((x) => !x),
  )
})
test('多种活动、否定、平票不武断推荐，建议不改变角色作息', () => {
  for (const caption of [
    '一边喝茶一边看书',
    '不想工作',
    '日落',
    '不加班',
    '不用工作',
    '没时间听歌',
    '不午睡',
    '来不及看书',
  ])
    assert.equal(fromCaption(caption), undefined)
  assert.equal(fromCaption('今晚的咖啡很香'), 'tea')
  assert.equal(fromCaption('不忙的时候看书'), 'read')
  assert.ok(!ideas([photo(21, '不加班'), photo(22, '终于不用加班')])[2])
  const rows = [photo(21), photo(22), photo(23, '喝茶'), photo(24, '喝茶')]
  assert.ok(!ideas(rows)[2])
  assert.deepEqual(atHome(rows, members, monday()), ['work', 'read'])
})
