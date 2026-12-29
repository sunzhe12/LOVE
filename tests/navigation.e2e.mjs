import assert from 'node:assert/strict'
import { setup } from './browser.mjs'

const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit })
const p = await page(320, 568, 1, withWebkit)
const tap = (name) => p.getByRole('button', { name, exact: true }).tap()
const panel = (name) => p.getByRole('dialog', { name }).waitFor()
const tab = (name) => p.getByRole('navigation').getByRole('button', { name }).tap()
const fit = async (label) => {
  const overflow = await p.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll('[role=dialog], .compose, .messages')]
      .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
      .map((el) => [el.className, el.clientWidth, el.scrollWidth]),
  )
  assert.deepEqual(overflow, [], label)
}
try {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await tab('我们')
  await tap('编辑资料')
  const name = '长昵称🐈'.repeat(6)
  await p.getByLabel('我的昵称').fill(name)
  assert.equal(await p.getByLabel('另一半的昵称').count(), 0)
  await tap('女')
  await tap('保存')
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await tap('生理期')
  await tap('开启经期记录')
  await p.getByText('还没有记录，选一天开始吧。').waitFor()
  await tap('关闭')
  await tab('首页')
  await fit('首页长昵称')
  await p.setViewportSize({ width: 1024, height: 768 })
  await p.waitForTimeout(180)
  assert.ok(
    (await p.locator('.banner').boundingBox()).y < (await p.locator('.shortcuts').boundingBox()).y,
    '触屏横屏时首页封面在快捷入口上方',
  )
  await p.setViewportSize({ width: 320, height: 568 })
  assert.equal(await p.getByText('平行生活').count(), 0)
  assert.equal(await p.locator('.local-note').count(), 0)
  await tap('记录')
  assert.deepEqual(await p.locator('.choices button').allTextContents(), [
    '拍照',
    '心愿',
    '纪念日',
    'AI 灵感',
  ])
  for (const [entry, title] of [
    ['拍照', '记录照片'],
    ['纪念日', '添加纪念日'],
    ['心愿', '添加心愿'],
    ['AI 灵感', 'AI 灵感'],
  ]) {
    await p.getByRole('dialog').getByRole('button', { name: entry, exact: true }).tap()
    await panel(title)
    await fit(entry)
    await tap('返回')
    await panel('记录这一刻')
  }
  await tap('关闭')
  await tab('聊天')
  await p.getByLabel('聊天内容').fill('https://example.org/' + 'a'.repeat(320))
  await tap('发送')
  await p.locator('.mine .bubble').last().filter({ hasText: 'example.org' }).waitFor()
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [844, 390],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(180)
    await fit('聊天 ' + width)
    const bounds = await p.evaluate(() => {
      const compose = document.querySelector('.compose').getBoundingClientRect()
      const nav = document.querySelector('nav').getBoundingClientRect()
      return [compose.bottom, nav.y > compose.y ? nav.y : innerHeight]
    })
    assert.ok(bounds[0] <= bounds[1] + 1, JSON.stringify({ width, bounds }))
  }
  await p.setViewportSize({ width: 320, height: 568 })
  await tap('消息与提醒')
  await panel('消息与提醒')
  await fit('提醒')
  assert.equal(
    await p
      .getByRole('dialog')
      .getByRole('button', { name: /查看聊天记录|开始聊天|邀请另一半/ })
      .count(),
    0,
  )
  await tap('关闭')
  await tab('我们')
  await tap('隐私与数据')
  await tap('双人空间')
  await p.locator('.us-server summary').tap()
  await p.getByLabel('服务地址', { exact: true }).fill('https://example.org/invalid/path')
  await tap('生成邀请码')
  await p.getByText(/请输入 HTTPS 服务域名/).waitFor()
  await tap('返回')
  await panel('隐私与数据')
  await tap('关闭')
  await p.reload()
  await p.locator('.banner').waitFor()
  assert.equal(await p.locator('.couple').getByText(name).count(), 1)
  console.log('快捷入口、逐层返回、昵称持久化、长消息布局与服务地址校验通过')

  const opened = p.waitForEvent('popup')
  await p.evaluate(() => void window.open(location.href, '_blank'))
  const other = await opened
  other.on('pageerror', (e) => errors.push(e))
  await other.locator('.banner').click()
  await other.getByLabel('恋爱开始日期').fill('2022-05-20')
  await other.getByRole('button', { name: '保存', exact: true }).click()
  await other.getByText('2022.05.20 起').waitFor()
  await other.close()
  await tab('我们')
  await p.getByRole('button', { name: /清除示例/ }).tap()
  await tap('确认清除')
  await tab('首页')
  await p.getByText('2022.05.20 起').waitFor()
  await p.getByText('添加第一张照片').waitFor()
  console.log('清除示例保留另一标签页已编辑的恋爱日期通过')
  await p.goto(new URL('/#join=broken', p.url()).href)
  await panel('双人空间')
  assert.equal(new URL(p.url()).hash, '')
  await p.getByText(/邀请链接不完整/).waitFor()
  assert.ok(await p.getByPlaceholder('输入 16 位邀请码').isVisible())
  await tap('关闭')
  await tab('我们')
  await tap('邀请另一半')
  await tap('生成邀请码')
  await p.locator('code').waitFor()
  await tap('关闭')
  await p.locator('.banner').waitFor()
  await p.goto(new URL('/#join=ABCDEFGHJKLMNPQR', p.url()).href)
  await p.getByText(/当前配对未改变/).waitFor()
  assert.equal(new URL(p.url()).hash, '')
  assert.equal(await p.getByRole('dialog').count(), 0)
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await p.context().setOffline(true)
  await p.reload()
  await p.getByText('双人记录暂未载入').waitFor()
  assert.equal(await p.locator('.banner').count(), 0)
  assert.equal(await p.getByRole('button', { name: /生理期/ }).count(), 0)
  await tap('查看连接')
  await tap('只断开本机连接')
  await tap('取消')
  await tap('关闭')
  await p.context().setOffline(false)
  await p.locator('.banner').waitFor({ timeout: 15000 })
  await tab('我们')
  await tap('查看邀请码')
  await p.locator('code').waitFor()
  await tap('解散双人空间')
  await tap('取消')
  await p.locator('code').waitFor()
  await tap('解散双人空间')
  await tap('确认解散')
  await p.locator('.banner').waitFor()
  await tab('聊天')
  await p.locator('.bubble').filter({ hasText: 'example.org' }).waitFor()
  console.log('无效邀请、已连接提醒、离线冷启动、重连与解散后本机数据保留通过')
  assert.deepEqual(errors, [])
} finally {
  await close()
}
