import assert from 'node:assert/strict'
import { pair, setup } from './browser.mjs'
import { keepsake, venues, venueFor } from '../src/lib/memory.ts'

const flat = process.argv.includes('--webkit')
const mode = flat ? 'flat' : '3d'
const { page, close, errors } = await setup({ withWebkit: flat, serviceWorkers: 'block' })

const tap = (p, name) => p.getByRole('button', { name, exact: true }).tap()
const sheet = (p) => p.getByRole('dialog')
const tab = (p, name) => tap(p.getByRole('navigation'), name)
async function phone(w, h) {
  const p = await page(w, h, 1, flat)
  p.setDefaultTimeout(12000)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  if (flat) {
    await p.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return type === 'webgl2' ? null : original.call(this, type, ...rest)
      }
    })
    await p.reload()
  }
  return p
}
async function dress(p, name, color) {
  await tap(p, '布置小屋')
  await tap(sheet(p), name)
  await tap(sheet(p), color)
  await tap(sheet(p), '摆回家里')
  await sheet(p).waitFor({ state: 'hidden' })
  await p.locator('.scene[data-place="home"]').waitFor()
}
try {
  const a = await phone(390, 844)
  await tap(a, '写心情')
  await sheet(a).getByRole('button', { name: /期待/ }).tap()
  await tap(sheet(a), '记录在本机')
  await sheet(a).waitFor({ state: 'hidden' })
  await tab(a, '小屋')
  const view = a.locator('[data-room-mode="' + mode + '"]')
  await view.locator('[data-mood="🤩"]').waitFor()
  for (const [place, name] of Object.entries(venues)) {
    if (place !== 'home') assert.equal(venueFor(keepsake[place]), place)
    await tap(a, '场景')
    await tap(sheet(a), name)
    await view.locator('[data-mood="🤩"]').waitFor()
    await a.locator('[data-room-place="' + place + '"]').waitFor()
    await a.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    assert.equal(await a.evaluate(() => document.body.scrollWidth <= innerWidth + 1), true)
    await a.screenshot({ path: 'test-output/play-' + mode + '-' + place + '.png' })
    await view.tap()
    await view.locator('.sprinkle.' + place).waitFor({ state: 'attached' })
    await tap(a, '切换夜晚')
    await tap(a, '切换白天')
  }
  console.log(mode, '七处场景切换、纪念物映射、点按、心情与日夜通过')
  await tap(a, '布置小屋')
  await tap(sheet(a), '随心搭配')
  await a.screenshot({ path: 'test-output/play-' + mode + '-decor.png' })
  await tap(sheet(a), '关闭')
  await dress(a, '气球束', '薄荷')
  await a.reload()
  await tab(a, '小屋')
  await tap(a, '布置小屋')
  await sheet(a).getByText('薄荷 · 气球束').waitFor()
  await tap(sheet(a), '留空')
  await tap(sheet(a), '收起我的摆件')
  await sheet(a).waitFor({ state: 'hidden' })
  const b = await phone(320, 568)
  await pair(a, '青柠')
  await pair(b, '橙子', await sheet(a).locator('code').innerText())
  await sheet(a).getByText('青柠 和 橙子 已配对').waitFor()
  await tap(sheet(a), '关闭')
  await sheet(b).waitFor({ state: 'hidden' })
  await tap(b, '写心情')
  await sheet(b).getByRole('button', { name: /平静/ }).tap()
  await tap(sheet(b), '分享给另一半')
  await sheet(b).waitFor({ state: 'hidden' })
  for (const p of [a, b]) {
    await tab(p, '小屋')
    await p.locator('[data-room-mode="' + mode + '"] [data-mood="😌"]').waitFor()
    assert.equal(await p.locator('[data-mood="🤩"]').count(), 0)
  }
  await dress(a, '星星灯', '丁香')
  await dress(b, '抱心兔', '柠檬')
  for (const p of [a, b]) {
    await tap(p, '布置小屋')
    await sheet(p).getByText('丁香 · 星星灯').waitFor()
    await sheet(p).getByText('柠檬 · 抱心兔').waitFor()
    assert.equal(
      await sheet(p).locator('[aria-label="摆件"] [aria-pressed="true"]').innerText(),
      p === a ? '星星灯' : '抱心兔',
    )
    await tap(sheet(p), '关闭')
    assert.equal(await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1), true)
  }
  await a.screenshot({ path: 'test-output/play-' + mode + '-both.png' })
  await b.screenshot({ path: 'test-output/play-' + mode + '-small.png' })
  assert.deepEqual(errors, [])
  console.log(mode, '摆件重载与收起、双人独立布置、双方同步今日心情和小屏布局通过')
} finally {
  await close()
}
