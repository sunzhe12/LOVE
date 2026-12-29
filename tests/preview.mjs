import { setup } from './browser.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const { page, close, browser, errors } = await setup()
const panels = []
const life = []
const places = []
const rooms = []
const daily = []
const plans = []

async function waitForRoom(tab) {
  // The loading placeholder is also illustrated. Wait for the final renderer
  // and check the actual composited pixels, as a newly mounted canvas is blank.
  const scene = tab.locator('.scene [data-room-mode="3d"] canvas, .scene [data-room-mode="flat"]')
  await scene.waitFor({ timeout: 15000 })
  await tab.waitForTimeout(600)
  const viewport = await tab.locator('.scene').boundingBox()
  const drawing = await scene.boundingBox()
  assert.ok(
    viewport &&
      drawing &&
      Math.abs(viewport.height - drawing.height) < 2 &&
      Math.abs(viewport.width - drawing.width) < 2,
    '小屋画布应完整填充舞台',
  )
  for (let i = 0; i < 10; i++) {
    const frame = await scene.screenshot()
    const center = await sharp(frame)
      .resize(120, 120)
      .extract({ left: 24, top: 24, width: 72, height: 72 })
      .png()
      .toBuffer()
    const { channels } = await sharp(center).stats()
    if (channels.slice(0, 3).some((channel) => channel.stdev > 12)) return
    await tab.waitForTimeout(200)
  }
  assert.fail('小屋未完成绘制，停止生成空白预览')
}

async function montage(images, path) {
  const pair = images.length === 2
  const gallery = await browser.newPage({
    viewport: pair ? { width: 914, height: 954 } : { width: 1008, height: 738 },
    deviceScaleFactor: pair ? 2 : 1,
  })
  await gallery.setContent(
    `<!doctype html><style>
      body {
        margin: 0; display: flex; gap: ${pair ? 38 : 22}px; justify-content: center; align-items: center;
        height: 100vh; background: linear-gradient(140deg, #faf9f7 0%, #eeece8 65%, #e5e3df);
      }
      img {
        display: block; width: ${pair ? 390 : 300}px;
        border: ${pair ? 5 : 4}px solid #242422;
        border-radius: ${pair ? 40 : 31}px;
        box-shadow: 0 0 0 1px #bdbbb5, 0 0 0 2px #75736f, 0 3px 5px #29271e16, 0 14px 26px -9px #29271e33;
      }
    </style>` +
      images.map((s) => '<img src="data:image/png;base64,' + s.toString('base64') + '"/>').join(''),
  )
  await gallery.evaluate(() => Promise.all(Array.from(document.images, (img) => img.decode())))
  await gallery.screenshot({ path: 'docs/preview/' + path + '.png' })
  await gallery.close()
}
try {
  await mkdir('docs/preview', { recursive: true })
  for (const width of [390, 1440, 820, 320, 1024]) {
    const tab = await page(width, width < 600 ? 844 : 990, width === 390 ? 2 : 1)
    await tab.waitForTimeout(350)
    const checkWidth = async () =>
      assert.equal(await tab.evaluate(() => document.documentElement.scrollWidth), width)
    await checkWidth()
    await tab.screenshot({ path: 'test-output/home' + width + '.png' })
    if (width === 1440) await tab.screenshot({ path: 'docs/preview/desktop.png' })
    if (width === 390) {
      // Fixed sample time exercises the desk + reading defaults regardless of the build machine's clock.
      await tab.clock.setFixedTime(await tab.evaluate(() => new Date(2026, 11, 28, 10, 18).getTime()))
      for (const name of ['首页', '相册', '小屋', '我们', '聊天']) {
        await tab.getByRole('button', { name, exact: true }).first().click()
        if (name === '小屋') await waitForRoom(tab)
        else await tab.waitForTimeout(250)
        await checkWidth()
        panels.push(await tab.screenshot({ path: 'docs/preview/' + name + '.png' }))
        if (name === '我们') {
          await tab.getByRole('button', { name: '编辑资料', exact: true }).click()
          const choices = tab.locator('.us-avatar-options')
          await choices.waitFor()
          await choices
            .locator('img')
            .evaluateAll((images) => Promise.all(images.map((img) => img.decode())))
          await tab.waitForTimeout(320)
          await tab.screenshot({ path: 'docs/preview/成对头像.png' })
          await tab.getByRole('button', { name: '关闭', exact: true }).click()
        }
        if (name === '小屋') {
          rooms.push(panels.at(-1))
          await tab.getByRole('button', { name: '切换夜晚', exact: true }).click()
          await tab.getByRole('button', { name: '切换白天', exact: true }).waitFor()
          await waitForRoom(tab)
          await checkWidth()
          rooms.push(await tab.screenshot())
          await tab.getByRole('button', { name: '切换白天', exact: true }).click()
          const press = async (name) => tab.getByRole('button', { name, exact: true }).click()
          const saveView = async (name) => {
            await tab.waitForTimeout(700)
            await checkWidth()
            return tab.screenshot({ path: 'docs/preview/' + name + '.png' })
          }
          await press('近看阿屿')
          const reading = await saveView('沙发阅读')
          await press('还原全景')
          await press('作息')
          plans.push(await saveView('每周作息'))
          await press('自由试演')
          await tab.getByTestId('try-0-tea').click()
          await tab.getByTestId('try-1-music').click()
          plans.push(await saveView('自由试演'))
          await press('看看这一幕')
          daily.push(panels.at(-1), reading, await saveView('茶与音乐'))
          await press('近看小桃')
          await saveView('人物近景')
          await press('结束试演，回到日常')
          await press('回忆')
          await saveView('回忆重播')
        }
      }
    }
    if (width === 390 || width === 320) {
      const snap = async (name) => {
        await tab.waitForTimeout(320)
        await checkWidth()
        const dialog = tab.getByRole('dialog')
        assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
        if (width === 390) life.push(await tab.screenshot({ path: 'docs/preview/' + name + '.png' }))
      }
      const closeSheet = () => tab.getByRole('button', { name: '关闭', exact: true }).click()
      const go = (name) => tab.getByRole('navigation').getByRole('button', { name, exact: true }).click()
      await go('相册')
      await tab.locator('.grid').getByText('周末的下午茶').click()
      await tab.getByTestId('echo-open').click()
      await tab.getByTestId('companion-0').click()
      await snap('照片回应')
      await closeSheet()
      await go('小屋')
      await waitForRoom(tab)
      await tab.getByTestId('keepsakes-open').click()
      await snap('物品墙')
      await tab.getByTestId('item-cake').click()
      await snap('纪念物分组')
      await checkWidth()
      await closeSheet()
      if (width === 390) {
        const press = (name) => tab.getByRole('button', { name, exact: true }).click()
        places.push(life[1])
        for (const name of ['海边', '商场']) {
          await press('场景')
          await press(name)
          await waitForRoom(tab)
          places.push(await tab.screenshot({ path: 'docs/preview/' + name + '.png' }))
        }
      }
    }
    await tab.close()
  }
  await montage(panels.slice(0, 3), '手机预览')
  await montage(life, '物品墙预览')
  await montage(places, '物品墙与场景')
  await montage(rooms, '小屋日夜')
  await montage(daily, '两个人的日常')
  await montage(plans, '作息与试演')
  assert.equal(errors.length, 0)
} finally {
  await close()
}
