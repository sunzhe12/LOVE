import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {
  pairedWindows,
  paneCrop,
  windowSource,
  windowTime,
  skyNames,
  daylight,
} from '../src/lib/windowView.ts'

test('窗景左右由双人空间决定，缺席、删除、错误标识或其他空间的记录不会占窗', () => {
  const members = [{ id: 'b' }, { id: 'a' }]
  const view = (id) => ({ kind: 'windowView', memberId: id, id: 'windowView_' + id })
  const a = view('a'),
    b = view('b')
  assert.deepEqual(pairedWindows([a, b], members), [b, a])
  assert.deepEqual(pairedWindows([a, b], members.slice(0, 1)), [b, undefined])
  assert.deepEqual(pairedWindows([{ ...a, deleted: true }, { ...b, id: a.id }, view('c')], members), [
    undefined,
    undefined,
  ])
})

test('窗景保留发送设备本地的日期与分钟，默认天空仅随本机时间变化', () => {
  assert.equal(windowTime(new Date(2027, 0, 2, 0, 4, 31)), '2027-01-02T00:04')
  assert.deepEqual([5, 6, 16, 17, 19, 20].map(daylight), ['moon', 'sun', 'sun', 'sunset', 'sunset', 'moon'])
})

test('六种天空不包含外部资源，左右在同一幅海湾插画上无缝相接', async () => {
  const images = new Set()
  for (const sky of Object.keys(skyNames)) {
    for (const i of [0, 1]) {
      const src = windowSource({ image: '', sky }, i)
      images.add(src)
      const svg = decodeURIComponent(src.split(',')[1])
      assert.ok(svg.includes('viewBox="' + (i ? 360 : 0) + ' 0 360 520"'))
      assert.doesNotMatch(svg, /href=|script|NaN|undefined|@\(/)
      const { width, height } = await sharp(Buffer.from(svg)).metadata()
      assert.deepEqual([width, height], [720, 1040])
    }
  }
  assert.equal(images.size, 12)
  assert.equal(windowSource({ image: 'photo', sky: 'rain' }, 0), 'photo')
})

test('取景框在横、竖图上按预览位置裁剪，不越过图片边缘', () => {
  assert.deepEqual(paneCrop(1440, 1040, 50), { x: 360, y: 0, w: 720, h: 1040 })
  assert.deepEqual(paneCrop(720, 1400, 100), { x: 0, y: 360, w: 720, h: 1040 })
  assert.equal(paneCrop(1440, 1040, -12).x, 0)
  assert.equal(paneCrop(1440, 1040, 110).x, 720)
})
