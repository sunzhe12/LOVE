import { setup } from './browser.mjs'
import { activityKeys } from '../src/lib/routines.ts'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const flat = process.argv.includes('--flat')
const { page, close, errors } = await setup({ withWebkit: flat })
try {
  const p = await page(390, 844, 1, flat)
  p.setDefaultTimeout(15000)
  await p.clock.setFixedTime(await p.evaluate(() => new Date(2026, 11, 28, 10, 15).getTime()))
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const mode = flat ? 'flat' : '3d'
  if (flat) {
    await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (key, ...args) {
        if (key === 'webgl2') return null
        return get.call(this, key, ...args)
      }
    })
    await p.reload()
  }
  const tap = (name) => p.getByRole('button', { name, exact: true }).tap()
  await tap('小屋')
  const view = p.locator('.scene [data-room-mode="' + mode + '"]')
  await view.waitFor()
  if (flat)
    await p.waitForFunction(
      () => getComputedStyle(document.querySelector('.scene [data-room-mode] > svg')).opacity === '1',
    )
  // Exercise actual pointer events on the room surface, independent of the list controls.
  await view.tap({ position: { x: 40, y: 174 } })
  const detail = p.getByRole('dialog', { name: '照片详情' })
  await detail.getByText('小橘的午后', { exact: true }).first().waitFor()
  await detail.getByRole('button', { name: '关闭' }).tap()
  await detail.waitFor({ state: 'hidden' })
  // The gallery lets a reviewer compare poses that DOM checks alone cannot judge.
  const shots = []
  const initialSchedule = await p.locator('.scene').getAttribute('data-activity')
  for (const first of activityKeys) {
    for (const second of activityKeys) {
      await tap('作息')
      await tap('自由试演')
      await p.getByTestId('try-0-' + first).tap()
      await p.getByTestId('try-1-' + second).tap()
      await tap('看看这一幕')
      await p.locator('.scene[data-activity="' + first + '-' + second + '"]').waitFor()
      await view.waitFor()
      if (flat)
        for (const [i, key] of [first, second].entries()) {
          assert.equal(
            await p.locator('[data-flat-actor="' + i + '"]').getAttribute('data-flat-activity'),
            key,
          )
        }
      const shot = await view.screenshot()
      const input = await sharp(shot)
        .resize(230, 220, { fit: 'contain', background: '#f8f8f8' })
        .png()
        .toBuffer()
      const stats = await sharp(input).stats()
      assert.ok(stats.channels[0].stdev > 12)
      shots.push({
        input,
        left: (shots.length % activityKeys.length) * 230,
        top: Math.floor(shots.length / activityKeys.length) * 220,
      })
      await tap('近看小桃')
      await p.locator('.scene[data-closeup="0"]').waitFor()
      await tap('近看阿屿')
      await p.locator('.scene[data-closeup="1"]').waitFor()
      await tap('还原全景')
      assert.equal(await p.locator('.scene').getAttribute('data-closeup'), null)
    }
    console.log(mode, first, '通过', activityKeys.length, '种组合')
  }
  await sharp({
    create: {
      width: 230 * activityKeys.length,
      height: 220 * activityKeys.length,
      channels: 3,
      background: '#f7f7f7',
    },
  })
    .composite(shots)
    .png()
    .toFile('test-output/room-matrix-' + mode + '.png')
  await tap('结束试演，回到日常')
  assert.equal(await p.locator('.scene').getAttribute('data-activity'), initialSchedule)
  await tap('切换夜晚')
  await tap('近看阿屿')
  await tap('唤猫')
  if (flat) await p.locator('[data-calling]').waitFor()
  else {
    const loss = await p.locator('.scene canvas').evaluate((el) => {
      const gl = el.getContext('webgl2')
      const ext = gl.getExtension('WEBGL_lose_context')
      ext?.loseContext()
      return !!ext
    })
    if (loss) await p.locator('[data-room-mode=flat] [data-flat-cat]').waitFor()
    console.log(loss ? 'WebGL 上下文丢失后备用画面已接管' : '该环境无上下文丢失扩展，未模拟中断')
  }
  await tap('近看阿屿')
  // A tap on a keepsake must not dismiss its own detail sheet.
  const fallback = p.locator('[data-room-mode=flat]')
  if (await fallback.count()) {
    await fallback.tap({ position: { x: 20, y: 20 } })
    await detail.getByText('小橘的午后', { exact: true }).first().waitFor()
    await detail.getByRole('button', { name: '关闭' }).tap()
    await p.locator('.scene[data-closeup="1"]').waitFor()
  }
  // The upper right is empty in this camera view.
  await p.locator('[data-room-mode]').tap({ position: { x: 350, y: 25 } })
  await p.locator('.scene:not([data-closeup])').waitFor()
  assert.equal(await p.locator('.scene').getAttribute('data-closeup'), null)
  assert.deepEqual(errors, [])
  console.log(mode, '双人试演、近看、还原、唤猫和夜间切换通过')
} finally {
  await close()
}
