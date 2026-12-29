import assert from 'node:assert/strict'
import { setup } from './browser.mjs'
import { shift } from '../src/lib/model.ts'

const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit, serviceWorkers: 'block' })
const button = (p, name) => p.getByRole('button', { name, exact: true })
const tap = (p, name) => button(p, name).click()
const sheet = (p) => p.getByRole('dialog')
const tab = (p, name) => tap(p.getByRole('navigation'), name)
const finish = async (p, label = '关闭') => {
  await tap(sheet(p), label)
  await sheet(p).waitFor({ state: 'hidden' })
}
const reload = async (p) => {
  await p.reload()
  await p.locator('.banner').waitFor()
}

async function pair(a, b) {
  for (const p of [a, b]) {
    await tab(p, '我们')
    await tap(p, '邀请另一半')
    if (p === b) await tap(p, '加入空间')
    await sheet(p)
      .getByLabel('我的昵称')
      .fill(p === a ? '白桃' : '橘子')
    if (p === a) await tap(p, '生成邀请码')
    else {
      await sheet(p)
        .getByPlaceholder('输入 16 位邀请码')
        .fill(await sheet(a).locator('code').innerText())
      await finish(p, '确认加入')
    }
  }
  await sheet(a)
    .getByText(/已配对/)
    .first()
    .waitFor()
  await finish(a)
  for (const p of [a, b]) {
    await tab(p, '我们')
    await p
      .locator('.us-people')
      .getByText(p === a ? '橘子' : '白桃')
      .waitFor()
    assert.equal(await p.locator('.us-people button').count(), 1)
    assert.equal(await button(p, '生理期').count(), 0)
  }
}

async function chooseImage(p, label, alt, file) {
  await sheet(p)
    .getByLabel(label)
    .setInputFiles('public/art/' + file)
  const preview = sheet(p).locator('img[alt="' + alt + '"][src^="data:image/jpeg;base64,"]')
  await preview.waitFor()
  return preview.evaluate(async (img) => {
    await img.decode()
    return img.getAttribute('src')
  })
}

const portraits = (p) =>
  p.locator('.us-people img').evaluateAll((images) => images.map((img) => img.getAttribute('src')))
async function checkPortraits(p, mine, partner) {
  await p.waitForFunction(
    ([mine, partner]) => {
      const [a, b] = document.querySelectorAll('.us-people img')
      return (
        a?.getAttribute('src') === mine &&
        b?.getAttribute('src') === partner &&
        a.naturalWidth &&
        b.naturalWidth
      )
    },
    [mine, partner],
  )
}

async function profiles(a, b) {
  const [left, right] = await portraits(a)
  await tap(a, '编辑我的头像')
  const select = (p, file) => chooseImage(p, '上传头像', '头像预览', file)
  await select(a, 'photo0.webp')
  await finish(a)
  await checkPortraits(a, left, right)

  await tap(a, '编辑资料')
  assert.ok((await sheet(a).getByAltText('头像预览').getAttribute('src')) === left)
  const mine = await select(a, 'photo1.webp')
  await tap(sheet(a), '女')
  await finish(a, '保存')
  await checkPortraits(a, mine, right)
  await checkPortraits(b, right, mine)
  await button(a, '生理期').waitFor()
  assert.equal(await button(b, '生理期').count(), 0)

  await tap(b, '编辑我的头像')
  assert.equal(await button(sheet(b), '未设置').getAttribute('aria-pressed'), 'true')
  const theirs = await select(b, 'photo2.webp')
  assert.ok(mine !== theirs, '两张头像应不同')
  await tap(sheet(b), '男')
  await finish(b, '保存')
  assert.equal(await button(b, '生理期').count(), 0)
  await checkPortraits(b, theirs, mine)
  await checkPortraits(a, mine, theirs)
  for (const p of [a, b]) {
    await reload(p)
    await tab(p, '我们')
    await checkPortraits(p, p === a ? mine : theirs, p === a ? theirs : mine)
    await tab(p, '首页')
    assert.equal(await p.getByTestId('cycle-self').count(), 0)
    assert.equal(await p.getByTestId('cycle-partner').count(), 0)
  }
  console.log('双人独立头像、取消选图、跨端同步和重载通过')
}

async function backgrounds(a, b) {
  const custom = (p) => p.locator('.banner[data-custom="true"]')
  const choose = async () => {
    await tap(a, '更换主页背景')
    await chooseImage(a, '上传主页背景', '背景预览', 'coast.webp')
  }
  await choose()
  await finish(a)
  assert.equal(await custom(a).count(), 0)
  await choose()
  await finish(a, '保存背景')
  await custom(a).waitFor()
  await reload(a)
  await custom(a).waitFor()
  await reload(b)
  assert.equal(await custom(b).count(), 0)
  await tap(a, '更换主页背景')
  await tap(sheet(a), '恢复默认')
  await finish(a, '保存背景')
  assert.equal(await custom(a).count(), 0)
  await reload(a)
  assert.equal(await custom(a).count(), 0)
  console.log('主页背景取消、保存、重载、两端独立与恢复默认通过')
}

async function cycles(a, b, writes) {
  const note = '仅本人可见的测试备注'
  const enable = '开启并分享今日阶段'
  const revoke = '关闭并撤回分享'
  const own = a.locator('main').getByTestId('cycle-self')
  const partner = b.locator('main').getByTestId('cycle-partner')
  await tab(a, '我们')
  await tap(a, '生理期')
  assert.ok(!writes.some((row) => row.kind === 'cycleStatus'), '自愿开启前不应上传周期阶段')
  await tap(sheet(a), enable)
  await tap(sheet(a), '记录生理期')
  const date = sheet(a).getByLabel('开始日期')
  const today = await date.inputValue()
  const yesterday = shift(today, -1)
  await date.fill(yesterday)
  await tap(sheet(a), '较多')
  await sheet(a).getByLabel('备注').fill(note)
  await tap(sheet(a), '保存记录')
  await sheet(a).getByText(note, { exact: true }).waitFor()
  await finish(a)
  await tab(a, '首页')
  await own.filter({ hasText: '经期' }).waitFor()
  await partner.filter({ hasText: '经期' }).waitFor()
  assert.notEqual(await own.innerText(), await partner.innerText())
  assert.equal(await b.locator('main').getByTestId('cycle-self').count(), 0)
  assert.doesNotMatch(await b.locator('main').innerText(), /较多|仅本人可见的测试备注/)

  const publications = writes.filter((row) => row.kind === 'cycleStatus' && !row.deleted)
  assert.equal(publications.at(-1)?.data.phase, 'period')
  for (const row of publications) {
    const { createdAt, day, phase, ...extra } = row.data
    assert.equal(day, today)
    assert.ok(['unknown', 'period'].includes(phase))
    assert.deepEqual(extra, {})
    assert.ok(createdAt === undefined || Number.isSafeInteger(createdAt))
  }
  for (const p of [a, b]) {
    await tap(p, '消息与提醒')
    const prompt = sheet(p).getByTestId(p === a ? 'cycle-self' : 'cycle-partner')
    await prompt.filter({ hasText: '经期' }).waitFor()
    if (p === b) {
      assert.equal(await button(sheet(b), revoke).count(), 0)
      assert.doesNotMatch(await sheet(b).innerText(), /较多|仅本人可见的测试备注/)
    }
    await finish(p)
  }
  await tap(b, '记录')
  assert.equal(await button(sheet(b), '生理期').count(), 0)
  await finish(b)
  await tab(b, '我们')
  assert.equal(await button(b, '生理期').count(), 0)
  await tab(b, '首页')

  await tab(a, '我们')
  await tap(a, '生理期')
  // A stale status is never displayed as today's advice. The next visit
  // by the person who opted in refreshes it without opening the diary.
  await finish(a)
  const tomorrow = shift(today, 1)
  const startTomorrow = async (p) => {
    const noon = await p.evaluate((d) => new Date(d + 'T12:00:00').getTime(), tomorrow)
    await p.clock.setFixedTime(noon)
    await reload(p)
  }
  await startTomorrow(b)
  assert.equal(await partner.count(), 0)
  await startTomorrow(a)
  await partner.filter({ hasText: '经期' }).waitFor()
  assert.equal(writes.filter((row) => row.kind === 'cycleStatus').at(-1).data.day, tomorrow)
  await tab(a, '我们')
  await tap(a, '生理期')
  // Losing the revoke request must pause auto-publishing, including after restart.
  await a.route('**/api/record', (route) => route.abort('failed'), { times: 1 })
  await tap(sheet(a), revoke)
  await sheet(a)
    .getByText(/本机已停止更新/)
    .waitFor()
  await a.getByText(/服务器尚未确认撤回/).waitFor()
  await reload(a)
  await a.getByText(/分享尚未确认撤回/).waitFor()
  await tab(a, '我们')
  await tap(a, '生理期')
  await tap(sheet(a), revoke)
  await partner.waitFor({ state: 'hidden' })
  if (await sheet(a).isVisible()) await finish(a)
  assert.ok(writes.some((row) => row.kind === 'cycleStatus' && row.deleted))
  await reload(b)
  assert.equal(await partner.count(), 0)
  await tap(a, '生理期')
  await tap(sheet(a), enable)
  await sheet(a).getByText(note, { exact: true }).waitFor()
  await partner.filter({ hasText: '经期' }).waitFor()
  await finish(a)
  await tap(a, '编辑资料')
  await tap(sheet(a), '未设置')
  await sheet(a).getByRole('alert').filter({ hasText: '撤回' }).waitFor()
  await finish(a, '保存')
  await partner.waitFor({ state: 'hidden' })
  assert.equal(await button(a, '生理期').count(), 0)
  await reload(a)
  assert.equal(await own.count(), 0)
  await reload(b)
  assert.equal(await partner.count(), 0)
  // Check every submitted JSON body, including failed attempts and other endpoints.
  const serialized = JSON.stringify(writes)
  for (const privateValue of [note, '较多', yesterday, '"flow"', '"note"'])
    assert.ok(!serialized.includes(privateValue))
  console.log('自愿开启、阶段摘要、双端差异提醒、明细隐私、主动关闭及性别变更撤回通过')
}

try {
  const a = await page(320, 568, 1, withWebkit)
  const b = await page(390, 844, 1, withWebkit)
  await pair(a, b)
  const writes = []
  a.on('request', (request) => {
    if (request.method() === 'POST' && request.postData()) writes.push(request.postDataJSON())
  })
  await profiles(a, b)
  await backgrounds(a, b)
  await cycles(a, b, writes)
  assert.deepEqual(errors, [])
} finally {
  await close()
}
