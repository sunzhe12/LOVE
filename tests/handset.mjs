import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { setup } from './browser.mjs'
import { inviteArt } from '../dist/qr.mjs'

const trialKey = randomBytes(16).toString('hex')
const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ trialKey, withWebkit })
const button = (p, name) => p.getByRole('button', { name, exact: true })
const tap = (p, name) => button(p, name).tap()
const dialog = (p) => p.getByRole('dialog')
const tab = (p, name) => tap(p.getByRole('navigation'), name)
async function width(p) {
  const overflow = await p.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll('[role=dialog]')]
      .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
      .map((el) => [el.tagName, el.clientWidth, el.scrollWidth]),
  )
  assert.deepEqual(overflow, [])
}
async function shot(p, name) {
  await p.waitForTimeout(320)
  await width(p)
  await p.screenshot({ path: 'test-output/handset-' + name + '.png' })
}
try {
  const a = await page(390, 844, 2, withWebkit)
  const b = await page(320, 620)
  for (const p of [a, b]) p.setDefaultTimeout(13000)
  const origin = new URL(a.url()).origin
  const endpoint = origin + '/trial'
  const guard = await fetch(origin + '/api/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test' }),
  })
  assert.equal(guard.status, 403)
  await a.goto(endpoint + '#try=' + trialKey)
  await dialog(a).waitFor()
  assert.equal(a.url(), endpoint)
  await shot(a, 'create')
  await a.getByLabel('我的昵称').fill('桃桃')
  await tap(a, '创建体验空间')
  const qr = a.getByAltText('第二台手机扫码加入')
  await qr.waitFor()
  const invite = await dialog(a).locator('code').innerText()
  const url = endpoint + '#join=' + invite
  const art = decodeURIComponent((await qr.getAttribute('src')).split(',')[1])
  assert.equal(art, inviteArt(url).svg)
  await shot(a, 'invite')
  await qr.screenshot({ path: 'test-output/handset-invite-code.png' })
  if (process.env.QR_SCAN_SWIFT)
    assert.equal(
      execFileSync(
        'swift',
        [
          '-module-cache-path',
          'test-output/swift',
          process.env.QR_SCAN_SWIFT,
          'test-output/handset-invite-code.png',
        ],
        { encoding: 'utf8' },
      ).trim(),
      url,
    )
  await b.goto(url)
  await dialog(b).waitFor()
  assert.equal(b.url(), endpoint)
  assert.equal(await b.getByLabel('邀请码').inputValue(), invite)
  assert.equal(await b.evaluate(() => localStorage.getItem('session')), null)
  await b.getByLabel('我的昵称').fill('阿时')
  await shot(b, 'join')
  await tap(b, '确认加入')
  await a.getByText('桃桃 和 阿时 已配对').waitFor()
  await qr.waitFor({ state: 'detached' })
  assert.equal(
    await a.evaluate(() => Object.hasOwn(JSON.parse(localStorage.getItem('session')), 'invite')),
    false,
  )
  await tap(a, '开始双人体验')
  await shot(b, 'paired')
  console.log('受限入口、邀请码二维码、打开后去除片段、本人确认及两边配对状态通过')

  await tab(a, '聊天')
  await tab(b, '聊天')
  await a.getByLabel('聊天内容').fill('手机上打字')
  await a.setViewportSize({ width: 390, height: 449 })
  await a.locator('html.typing').waitFor({ state: 'attached' })
  const rect = await a.locator('.compose').boundingBox()
  assert.ok(rect.y >= 0 && rect.y + rect.height <= 450, '键盘缩小可用高度后，输入框和发送按钮仍在可见区域')
  await shot(a, 'keyboard')
  await tap(a, '发送')
  await b.getByText('手机上打字', { exact: true }).waitFor()
  await a.getByLabel('聊天内容').blur()
  await a.setViewportSize({ width: 390, height: 844 })
  await b.getByLabel('聊天内容').fill('还没发')
  await tab(b, '相册')
  await tab(b, '聊天')
  assert.equal(await b.getByLabel('聊天内容').inputValue(), '还没发')
  await b.context().setOffline(true)
  await b.getByText('已断开', { exact: true }).waitFor()
  await tap(b, '发送')
  assert.equal(await b.getByLabel('聊天内容').inputValue(), '还没发')
  await b.context().setOffline(false)
  await b.locator('.peer small').getByText('双人空间').waitFor()
  await tap(b, '发送')
  await a.getByText('还没发', { exact: true }).waitFor()
  console.log('模拟键盘收缩、聊天草稿、断网手动重发与重新连接通过')

  await tab(a, '相册')
  await tap(a, '添加照片')
  await tap(a, '试用样片')
  await dialog(a).getByAltText('预览').waitFor()
  const story = '海边的一杯奶茶'
  await dialog(a).locator('textarea').fill(story)
  await dialog(a).getByLabel('小屋动作').selectOption('picnic')
  assert.equal(await dialog(a).getByLabel('纪念物').locator('option:checked').textContent(), '自动 · 贝壳')
  await shot(a, 'photo')
  await tap(a, '存入相册')
  for (const p of [a, b]) {
    await tab(p, '相册')
    const original = await p.locator('.grid').getByAltText(story, { exact: true }).getAttribute('src')
    await tab(p, '小屋')
    await p.getByTestId('keepsakes-open').tap()
    await dialog(p).getByTestId('item-shell').tap()
    const photo = p.getByRole('dialog', { name: '照片详情' }).getByAltText(story, { exact: true })
    assert.ok(original && original === (await photo.getAttribute('src')), '贝壳打开相册原图')
    await width(p)
  }
  await a.goBack()
  await dialog(a).getByTestId('item-shell').waitFor()
  await a.goBack()
  await dialog(a).waitFor({ state: 'hidden' })
  await a.goBack()
  await a.locator('.banner').waitFor()
  await dialog(b)
    .getByRole('button', { name: /去海边看/ })
    .tap()
  await b.locator('.scene[data-place=beach]').waitFor()
  await b.setViewportSize({ width: 844, height: 390 })
  await b.locator('.scene canvas').waitFor()
  await shot(b, 'landscape')
  await tap(b, '场景')
  await width(b)
  await dialog(b).getByRole('button', { name: /商场/ }).tap()
  await b.locator('.scene[data-place=mall] canvas').waitFor()
  await shot(b, 'landscape-mall')
  await b.getByTestId('keepsakes-open').tap()
  await dialog(b).getByTestId('item-shell').waitFor()
  await width(b)
  console.log('试用样片、双方物品墙跳回同一张相册照片、浏览器逐级返回与横屏场景切换通过')
  assert.deepEqual(errors, [])
} finally {
  await close()
}
