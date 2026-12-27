import assert from 'node:assert/strict'
import test from 'node:test'
import { until, shift, diff, seed, draft, tasks } from '../src/lib/model.ts'
test('不跨时区的天数和纪念日计算', () => {
  assert.equal(diff('2026-01-01', '2025-12-31'), 1)
  assert.equal(shift('2024-03-01', -1), '2024-02-29')
  const reminder = { yearly: true, date: '2024-02-29' }
  assert.equal(until(reminder, '2025-02-28'), 0)
  assert.equal(until(reminder, '2027-03-01'), 365)
  assert.equal(until(reminder, '2028-02-28'), 1)
  assert.equal(until(reminder, '2028-02-29'), 0)
  assert.equal(until(reminder, '2100-02-28'), 0)
  assert.equal(until(reminder, '2400-02-28'), 1)
  assert.equal(until({ ...reminder, yearly: false }, '2024-03-01'), -1)
  assert.equal(until({ ...reminder, date: '2027-02-01' }, '2025-02-01'), 730)
})
test('所有示例均有独立标记，照片均使用包内资源', () => {
  const rows = seed()
  assert.ok(rows.every((r) => r.sample))
  assert.equal(rows.length, new Set(rows.map((r) => r.id)).size)
  assert.ok(rows.filter((r) => r.kind === 'photo').every((r) => r.data.image.startsWith('/art/')))
})
test('四种本地写作模板仅按显式文字创作', () => {
  for (const task of Object.keys(tasks)) assert.ok(draft(task, '去苏州').includes('去苏州'))
})
