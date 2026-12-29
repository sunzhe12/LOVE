import assert from 'node:assert/strict'
import { setup } from './browser.mjs'

const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit, serviceWorkers: 'block' })
const button = (p, name) => p.getByRole('button', { name, exact: true })
const tap = (p, name) => button(p, name).tap()
const tab = (p, name) => tap(p.getByRole('navigation'), name)
const dialog = (p) => p.getByRole('dialog')
const text = (p, name) => p.getByText(name, { exact: true })
const field = (p) => p.getByLabel('聊天内容')
const send = async (p, value) => {
  await field(p).fill(value)
  await tap(p, '发送')
}
async function holdReply(p, path) {
  const arrived = p.waitForRequest('**/api/' + path)
  const release = Promise.withResolvers()
  await p.route(
    '**/api/' + path,
    async (route) => {
      await release.promise
      await route.continue()
    },
    { times: 1 },
  )
  return { arrived, release: release.resolve }
}

try {
  const a = await page(320, 620, 1, withWebkit)
  const b = await page(390, 844, 1, withWebkit)
  for (const p of [a, b]) p.setDefaultTimeout(13000)
  await tab(a, '我们')
  await tap(a, '编辑资料')
  await a.getByLabel('我的昵称').fill('   ')
  assert.ok(await button(a, '保存').isDisabled())
  await tap(a, '关闭')
  await tap(a, '隐私与数据')
  await a.getByText('开源软件许可').tap()
  await dialog(a).locator('pre').filter({ hasText: 'Microsoft Fluent UI Emoji' }).waitFor()
  await tap(a, '双人空间')
  await a.keyboard.press('Escape')
  await dialog(a).getByText('开源软件许可').waitFor()
  await a.keyboard.press('Escape')
  await tap(a, '邀请另一半')
  await a.getByLabel('我的昵称').fill('小橘')
  await tap(a, '生成邀请码')
  const code = dialog(a).locator('code')
  const first = await code.innerText()
  await tap(a, '重新生成邀请码')
  assert.equal(await code.innerText(), first)
  await tap(a, '确认换新码')
  await text(a, '邀请码已更新').waitFor()
  const second = await code.innerText()
  assert.notEqual(second, first)
  await tab(b, '我们')
  await tap(b, '邀请另一半')
  await tap(b, '加入空间')
  await b.getByLabel('我的昵称').fill('小白')
  const invite = b.getByPlaceholder('输入 16 位邀请码')
  await invite.fill(first)
  await tap(b, '确认加入')
  await text(b, '邀请码无效、已过期或已使用').waitFor()
  await invite.fill(second.toLowerCase().match(/.{4}/g).join('-'))
  await tap(b, '确认加入')
  await text(a, '小橘 和 小白 已配对').waitFor()
  await tap(a, '关闭')
  console.log('资料校验、隐私与许可、弹窗逐级返回、换码及旧码拒绝通过')

  await tab(a, '我们')
  const profile = await holdReply(a, 'profile')
  await tap(a, '编辑资料')
  await a.getByLabel('我的昵称').fill('橘子')
  await tap(a, '保存')
  await profile.arrived
  await tap(a, '关闭')
  await tap(a, '隐私与数据')
  profile.release()
  await text(a, '资料已更新').waitFor()
  assert.ok(
    await a.getByRole('dialog', { name: '隐私与数据' }).isVisible(),
    '延迟回包不能关闭后来打开的面板',
  )
  await tap(a, '关闭')
  await tab(a, '聊天')
  await tab(b, '聊天')
  await text(b, '橘子').waitFor()
  const wait = await holdReply(a, 'record')
  await send(a, '第一条')
  await wait.arrived
  await tab(a, '首页')
  await tab(a, '聊天')
  assert.ok(await button(a, '发送').isDisabled(), '切回聊天时仍须避免重复发送')
  assert.ok(await button(a, '表情').isDisabled())
  wait.release()
  await text(a, '第一条').waitFor()
  await text(b, '第一条').waitFor()
  await field(a).fill('哈'.repeat(1498))
  await tap(a, '表情')
  await tap(a, '🥰')
  assert.equal((await field(a).inputValue()).length, 1500)
  await tap(a, '表情')
  console.log('延迟保存不影响新面板、跨页发送互斥和表情长度边界通过')

  // The server accepted the record, but its reply never made it to the phone.
  const ids = []
  a.on('request', (r) => {
    if (r.url().endsWith('/api/record')) ids.push(r.postDataJSON().id)
  })
  await a.route(
    '**/api/record',
    async (route) => {
      await route.fetch()
      await route.abort('failed')
    },
    { times: 1 },
  )
  await send(a, '不要重复这条')
  await text(a, '不要重复这条').waitFor()
  await a.waitForFunction(() => !document.querySelector('.compose input').value)
  assert.equal(ids.length, 1)
  assert.equal(await text(a, '不要重复这条').count(), 1)
  await text(b, '不要重复这条').waitFor()
  await a.route('**/api/record', (route) => route.abort('failed'), { times: 1 })
  await send(a, '这次需要重发')
  await a.locator('[role=status]').filter({ hasText: '未确认' }).waitFor()
  assert.equal(await field(a).inputValue(), '这次需要重发')
  await tap(a, '发送')
  await text(b, '这次需要重发').waitFor()
  assert.equal(ids[1], ids[2])
  await tap(a, '消息与提醒')
  // Received messages must stay in server order even if the other handset's clock runs slow.
  await b.clock.setFixedTime(new Date('2022-01-01T08:00:00Z'))
  await send(b, '弹窗遮挡时仍未读')
  await a.locator('nav i').waitFor({ state: 'attached' })
  assert.equal(
    await dialog(a)
      .getByRole('button', { name: /新消息|查看聊天记录|开始聊天|邀请另一半/ })
      .count(),
    0,
  )
  await tap(a, '关闭')
  await a.locator('nav i').waitFor({ state: 'detached' })
  assert.equal(await a.locator('.bubble').last().textContent(), '弹窗遮挡时仍未读')
  await text(a, '弹窗遮挡时仍未读').tap()
  assert.equal(await button(dialog(a), '删除').count(), 0)
  await tap(a, '关闭')
  await text(a, '这次需要重发').tap()
  await tap(a, '删除')
  await tap(a, '取消')
  await tap(a, '删除')
  await tap(a, '确认删除')
  await text(b, '这次需要重发').waitFor({ state: 'detached' })
  console.log('丢包同步确认、失败重试、未读状态、删除权限及同步通过')
  assert.deepEqual(errors, [])
} finally {
  await close()
}
