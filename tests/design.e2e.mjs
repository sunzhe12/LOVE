import assert from 'node:assert/strict'
import { setup } from './browser.mjs'
const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit })
const name = withWebkit ? 'webkit' : 'chromium'
try {
  const p = await page(390, 844, 1, withWebkit)
  const press = (label) => p.getByRole('button', { name: label, exact: true }).tap()
  const tab = (label) => p.getByRole('navigation').getByRole('button', { name: label, exact: true }).tap()
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await tab('相册')
  const first = p.locator('.grid button').first()
  const width = async () => (await first.boundingBox()).width
  const large = await width()
  await press('切换到网格视图')
  assert.ok((await width()) < large * 0.65)
  await press('切换到拼图视图')
  await p.getByLabel('搜索相册').fill('海边的落日')
  assert.equal(await p.locator('.grid button').count(), 1)
  await first.tap()
  await p.getByRole('dialog').getByText('海边的落日', { exact: true }).first().waitFor()
  await press('关闭')
  await tab('小屋')
  await p
    .locator('.scene [data-room-mode="3d"] canvas, .scene [data-room-mode="flat"]')
    .waitFor({ timeout: 15000 })
  for (const [w, h] of [
    [390, 844],
    [320, 568],
    [360, 740],
    [430, 932],
    [820, 1040],
    [844, 390],
    [568, 320],
    [1024, 768],
    [390, 844],
  ]) {
    await p.setViewportSize({ width: w, height: h })
    await p.waitForTimeout(320)
    const dims = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect()
      const scene = box('.scene'),
        draw = box('.scene [data-room-mode]'),
        tools = box('.room-tools'),
        nav = box('nav')
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        mismatch: Math.abs(scene.height - draw.height) + Math.abs(scene.width - draw.width),
        overlap: nav.top > tools.top ? tools.bottom - nav.top : nav.bottom - scene.top,
        clock: document.querySelector('.room-time time').textContent,
        mode: document.querySelector('[data-room-mode]').dataset.roomMode,
      }
    })
    assert.match(dims.clock, /^\d\d:\d\d$/)
    assert.ok(dims.overflow <= 1 && dims.mismatch <= 2, JSON.stringify([w, h, dims]))
    assert.ok(dims.overlap <= 1, JSON.stringify([w, h, dims]))
    await p.screenshot({ path: 'test-output/design-' + name + '-' + w + '.png' })
    if (w === 844 || w === 320 || w === 1024) {
      await press('切换夜晚')
      await p.locator('.room-layout.night').waitFor()
      await press('切换白天')
    }
  }
  await press('动作')
  await press('拥抱')
  await p.getByText('一起拥抱', { exact: true }).waitFor()
  await press('换装')
  await p.getByRole('dialog', { name: '角色换装' }).waitFor()
  await press('关闭')
  await press('切换夜晚')
  await tab('首页')
  assert.equal(await p.locator('meta[name="theme-color"]').getAttribute('content'), '#faf9f6')
  await tab('小屋')
  await p.locator('.room-layout.night').waitFor()
  await press('切换白天')
  await tab('我们')
  const sheet = p.getByRole('dialog')
  const pair = p.locator('.us-people img')
  const cycle = p.locator('.us-list').getByRole('button', { name: '生理期', exact: true })
  const checkPair = async (left) => {
    const images = await pair.evaluateAll(async (images) => {
      await Promise.all(images.map((img) => img.decode()))
      return images.map((img) => img.getAttribute('src'))
    })
    assert.equal(images.length, 2)
    assert.ok(images[0] === left, '本人的头像显示错误')
    assert.equal(images[1], '/art/shore-right.webp', '不能联动切换另一半的头像')
  }
  const reloadProfile = async () => {
    await p.reload()
    await p.locator('.banner').waitFor()
    await tab('我们')
  }
  const saveProfile = async () => {
    await sheet.getByRole('button', { name: '保存', exact: true }).tap()
    await sheet.waitFor({ state: 'hidden' })
  }
  await checkPair('/art/shore-left.webp')
  assert.equal(await cycle.count(), 0)
  assert.equal(await p.locator('.us-people button').count(), 1)
  await press('编辑我的头像')
  assert.equal(await sheet.getByLabel('另一半的昵称').count(), 0)
  assert.equal(await sheet.getByRole('button', { name: '未设置', pressed: true }).count(), 1)
  const picker = sheet.getByLabel('上传头像')
  const preview = sheet.getByAltText('头像预览')
  await picker.setInputFiles({
    name: 'bad.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg/>'),
  })
  await p.getByText('请选择 JPG、PNG 或 WebP 照片').waitFor()
  assert.equal(await preview.getAttribute('src'), '/art/shore-left.webp')
  const pickPhoto = async () => {
    await picker.setInputFiles('public/art/tide.webp')
    await sheet.locator('img[src^="data:image/jpeg;base64,"]').waitFor()
    return preview.evaluate(async (img) => {
      await img.decode()
      return { width: img.naturalWidth, height: img.naturalHeight, src: img.src }
    })
  }
  const firstPreview = await pickPhoto()
  assert.equal(firstPreview.width, 512)
  assert.equal(firstPreview.height, 512)
  await press('女')
  await press('关闭')
  await checkPair('/art/shore-left.webp')
  assert.equal(await cycle.count(), 0, '关闭未保存的资料不能修改设置')
  await press('编辑资料')
  const saved = await pickPhoto()
  await press('女')
  await saveProfile()
  await checkPair(saved.src)
  await reloadProfile()
  await checkPair(saved.src)
  assert.match(await cycle.innerText(), /未开启/)
  for (const [title, left] of [
    ['甜蜜日常', '/art/ink-left.webp'],
    ['猫猫和狗狗', '/art/pet-cat.webp'],
    ['海边肖像', '/art/shore-left.webp'],
  ]) {
    await press('编辑资料')
    await press('男')
    await sheet.getByRole('button', { name: title }).tap()
    await saveProfile()
    await checkPair(left)
    await reloadProfile()
    await checkPair(left)
    assert.equal(await cycle.count(), 0)
  }
  assert.deepEqual(errors, [])
  console.log(
    name +
      ' 通过个人头像校验、预览、保存与重置，性别选填与周期入口，拼图及搜索、竖横屏导航、舞台尺寸、动作切换、主题还原与减少动态效果检查',
  )
} finally {
  await close()
}
