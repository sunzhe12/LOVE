import { test } from 'node:test'
import assert from 'node:assert/strict'
import { todayPhase, diaryKey, phaseCopy } from '../src/lib/cycle.ts'
import { shift } from '../src/lib/model.ts'

const day = '2024-02-29'
function records(elapsed, lengths = [28, 28, 28]) {
  let date = shift(day, -elapsed)
  return [0, ...lengths].map((len, i) => {
    date = shift(date, -len)
    return { id: String(i), start: date, end: shift(date, 4), flow: '', note: '' }
  })
}
test('经期由记录确认，不根据日历自动开始，也不无限延长忘记结束的记录', () => {
  assert.equal(todayPhase([], day), 'unknown')
  const open = { ...records(0)[0], end: '' }
  assert.equal(todayPhase([open], day), 'period')
  assert.equal(todayPhase([open], shift(day, 7)), 'period')
  assert.equal(todayPhase([open], shift(day, 8)), 'unknown')
  assert.equal(todayPhase([{ ...open, end: day }], day), 'period')
  assert.equal(todayPhase([open], shift(day, -1)), 'unknown')
  assert.equal(todayPhase(records(28), day), 'unknown')
  assert.equal(todayPhase(records(60), day), 'unknown')
})
test('只在近期三个周期间隔支持相同方向时显示可能的卵泡期或黄体期', () => {
  for (const [offset, expected] of [
    [4, 'period'],
    [5, 'follicular'],
    [11, 'follicular'],
    [12, 'unknown'],
    [15, 'unknown'],
    [18, 'unknown'],
    [19, 'luteal'],
    [27, 'luteal'],
  ]) {
    assert.equal(todayPhase(records(offset).reverse(), day), expected)
  }
  assert.equal(todayPhase(records(19, [28, 30, 28]), day), 'unknown')
  assert.equal(todayPhase(records(21, [28, 30, 28]), day), 'luteal')
  assert.equal(todayPhase(records(20, [28, 28]), day), 'unknown')
  assert.equal(todayPhase(records(21, [23, 24, 24]), day), 'unknown')
  assert.equal(todayPhase(records(32, [37, 38, 39]), day), 'unknown')
  assert.equal(todayPhase(records(6, [24, 32, 30]), day), 'unknown')
  for (const copy of Object.values(phaseCopy)) assert.notEqual(copy.self, copy.partner)
})
test('日记按服务、空间和身份隔离，旧版私人记录保留在本机模式', () => {
  const user = { base: 'https://one.example', roomId: 'r', memberId: 'a' }
  assert.equal(diaryKey(null), 'cycles')
  assert.equal(
    new Set(
      [null, user, { ...user, base: '' }, { ...user, roomId: 's' }, { ...user, memberId: 'b' }].map(
        diaryKey,
      ),
    ).size,
    5,
  )
})
