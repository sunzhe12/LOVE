// Run after npm run build. browser.mjs serves dist on a fresh loopback port with an in-memory DB.
import assert from 'node:assert/strict'
import { setup } from './browser.mjs'
import { iso, shift } from '../src/lib/model.ts'

const button = (root, name) => root.getByRole('button', { name, exact: true })
const tap = (root, name) => button(root, name).click()
const tab = (p, name) => tap(p.getByRole('navigation'), name)
const dialog = (p) => p.getByRole('dialog')
const text = (root, name) => root.getByText(name, { exact: true })
const photo = (p, caption) => text(p.locator('.grid'), caption)
const control = (root, name) => root.getByTestId(name)
const inSheet = (p, name) => control(dialog(p), name)
const detached = { state: 'detached' }

async function detail(p, caption) {
  await tab(p, '相册')
  await photo(p, caption).click()
  await dialog(p).getByRole('img', { name: caption, exact: true }).waitFor()
}

// Match the exact write on the other phone, even if it is polling for an older update.
async function share(author, partner, action) {
  const saved = author.waitForResponse('**/api/record').then((r) => {
    assert.ok(r.ok(), '双人空间保存失败')
    return r.json()
  })
  const received = partner.waitForResponse(async (r) => {
    if (new URL(r.url()).pathname !== '/api/sync' || !r.ok()) return false
    const { records } = await r.json()
    const row = await saved
    return records.some((change) => change.id === row.id && change.seq === row.seq)
  })
  const [row, sync] = await Promise.all([saved, received, action.click()])
  return { row, records: (await sync.json()).records }
}

async function connect(p, name, invite) {
  await tab(p, '我们')
  await tap(p, '邀请另一半')
  const sheet = dialog(p)
  if (invite) {
    await tap(sheet, '加入空间')
    await sheet.getByLabel('邀请码').fill(invite)
  }
  // Override any VITE_API_ORIGIN baked into the build, including a production origin.
  await sheet.locator('summary').click()
  await sheet.getByLabel('服务地址').fill(new URL(p.url()).origin)
  await sheet.getByLabel('我的昵称').fill(name)
  await tap(sheet, invite ? '确认加入' : '生成邀请码')
}

async function pair(a, b) {
  await connect(a, '小北')
  const invite = await dialog(a).locator('code').innerText()
  await connect(b, '小南', invite)
  await text(dialog(a), '小北 和 小南 已配对').waitFor()
  await tap(dialog(a), '关闭')
  await text(b, '添加第一张照片').waitFor()
}

async function upload(p, caption, date, image) {
  await tab(p, '相册')
  await tap(p, '添加照片')
  const sheet = dialog(p)
  await sheet.locator('input[type=file]').setInputFiles('public/art/photo' + image + '.webp')
  await sheet.getByRole('img', { name: '预览' }).waitFor()
  await sheet.locator('textarea').fill(caption)
  await sheet.getByLabel('拍摄日期').fill(date)
  await sheet.getByLabel('小屋动作').selectOption('picnic')
  await tap(sheet, '存入相册')
  await photo(p, caption).waitFor()
}

async function reply(p, message, link = false) {
  await inSheet(p, 'echo-open').click()
  await inSheet(p, 'gift-tea').click()
  if (link) await inSheet(p, 'companion-0').click()
  await inSheet(p, 'echo-input').fill(message)
  await inSheet(p, 'echo-save').click()
  await inSheet(p, 'echo-text').filter({ hasText: message }).waitFor()
}

async function local(p) {
  const posts = []
  const record = (req) => {
    if (req.method() === 'POST') posts.push(new URL(req.url()).pathname)
  }
  p.on('request', record)
  await detail(p, '周末的下午茶')
  assert.equal(await button(dialog(p), '删除').count(), 0, '不可删除对方的照片')
  await reply(p, '只留在这台手机上的下午茶')
  await p.reload()
  await detail(p, '周末的下午茶')
  await inSheet(p, 'echo-text').filter({ hasText: '只留在这台手机上的下午茶' }).waitFor()
  await inSheet(p, 'echo-open').click()
  await inSheet(p, 'echo-remove').click()
  await inSheet(p, 'echo-open').waitFor()
  assert.equal(await inSheet(p, 'echo-text').count(), 0)
  await tap(dialog(p), '关闭')
  await detail(p, '海边的落日')
  assert.equal(await inSheet(p, 'echo-open').count(), 0, '不可回应自己的照片')
  await tap(dialog(p), '关闭')
  await tab(p, '小屋')
  assert.equal(await p.getByText('小习惯').count(), 0)
  await control(p, 'keepsakes-open').click()
  await inSheet(p, 'item-shell').click()
  await dialog(p).getByAltText('海边的落日').waitFor()
  await tap(dialog(p), '在相册中定位')
  await p.locator('.grid .located').getByAltText('海边的落日').waitFor()
  await p.getByLabel('搜索相册').fill('贝壳')
  assert.equal(await p.locator('.grid button').count(), 1)
  p.off('request', record)
  assert.deepEqual(posts, [])
  console.log('本机回应编辑、刷新、撤回、物品墙定位与搜索均未发起网络写入')
}

async function postcard(p, partner) {
  await pair(partner, p)
  await upload(partner, '今天的第一杯', iso(), 1)
  await upload(p, '窗边喝一杯', iso(), 2)
  await detail(p, '今天的第一杯')
  await inSheet(p, 'echo-open').click()
  await inSheet(p, 'companion-0').click()
  const selected = dialog(p).locator('.reel .chosen img')
  assert.equal(await selected.getAttribute('alt'), '窗边喝一杯')
  await inSheet(p, 'echo-input').fill('隔空碰杯')
  await tap(dialog(p), '添加自己的照片')
  await dialog(p).locator('input[type=file]').setInputFiles('public/art/photo4.webp')
  await dialog(p).getByRole('img', { name: '预览' }).waitFor()
  await dialog(p).locator('textarea').fill('刚烤好的甜点')
  await dialog(p).getByLabel('小屋动作').selectOption('picnic')
  await tap(dialog(p), '存入相册并带回回应')
  await dialog(p).getByRole('img', { name: '刚烤好的甜点' }).waitFor()
  assert.equal(await selected.getAttribute('alt'), '刚烤好的甜点')
  assert.equal(await inSheet(p, 'echo-input').inputValue(), '隔空碰杯')
  await inSheet(p, 'echo-save').click()
  await inSheet(p, 'echo-companion').filter({ hasText: '刚烤好的甜点' }).waitFor()
  await detail(partner, '今天的第一杯')
  await inSheet(partner, 'echo-text').filter({ hasText: '隔空碰杯' }).waitFor()
  await inSheet(partner, 'echo-companion').filter({ hasText: '刚烤好的甜点' }).waitFor()
  await p.close()
  await partner.close()
  console.log('双端从相册回应、手动换为新拍配图、草稿保留与双图回看通过')
}

const first = '海边的蓝莓'
const second = '沙滩上的三明治'
const fresh = '看海时带了草莓'
const companion = '另一边的柠檬蛋糕'
const note = '给你的蓝莓配一杯茶'

async function setUpPhotos(a, b) {
  const today = iso()
  await upload(a, first, shift(today, -2), 0)
  await upload(a, second, today, 1)
  await upload(a, fresh, today, 2)
  await upload(b, companion, shift(today, -2), 3)
  await detail(a, first)
  assert.equal(await inSheet(a, 'echo-open').count(), 0, '不能回应自己的照片')
  await detail(b, first)
  await reply(b, note, true)
  await inSheet(a, 'echo-text').filter({ hasText: note }).waitFor()
  await inSheet(a, 'echo-companion').click()
  await dialog(a).getByRole('img', { name: companion, exact: true }).waitFor()
  await tap(dialog(a), '关闭')
  await tap(dialog(b), '去海边看「递杯茶」')
  await b.locator('.scene[data-place="beach"] [data-room-place="beach"]').waitFor()
  await control(b, 'room-echo').filter({ hasText: note }).waitFor()
  await control(b, 'keepsakes-open').click()
  const shell = inSheet(b, 'item-shell')
  await shell.filter({ hasText: '3 张' }).waitFor()
  assert.equal(await shell.count(), 1)
  await shell.click()
  assert.equal(await dialog(b).locator('.memory-day').count(), 2)
  assert.equal(await dialog(b).locator('.memory-day').first().locator('button').count(), 2)
  await text(dialog(b), first).click()
  assert.equal(await button(dialog(b), '编辑').count(), 0)
  await dialog(b).getByRole('img', { name: first, exact: true }).waitFor()
  await tap(dialog(b), '关闭')
  await detail(b, second)
  await reply(b, '这次换我泡茶')
  await tap(dialog(b), '关闭')
  console.log('两端回应、关联照片、同日归组和从海边回看原图通过')
}

async function rematch(a, b) {
  await tab(b, '小屋')
  await control(b, 'keepsakes-open').click()
  await detail(a, fresh)
  await tap(dialog(a), '编辑')
  await dialog(a).getByLabel('纪念物').selectOption('bag')
  const { row } = await share(a, b, button(dialog(a), '存入相册'))
  assert.equal(row.data.souvenir, 'bag')
  await inSheet(b, 'item-shell').filter({ hasText: '2 张' }).waitFor()
  await inSheet(b, 'item-bag').click()
  await dialog(b).getByAltText(fresh).waitFor()
  await tap(dialog(b), '去商场看「野餐」')
  await b.locator('.scene[data-place="mall"]').waitFor()
  await a.reload()
  await detail(a, fresh)
  await tap(dialog(a), '编辑')
  const choose = dialog(a).getByLabel('纪念物')
  assert.equal(await choose.inputValue(), 'bag')
  await choose.selectOption('')
  const restored = await share(a, b, button(dialog(a), '存入相册'))
  assert.equal(restored.row.data.souvenir, undefined)
  await b.locator('.scene[data-place="beach"]').waitFor()
  await control(b, 'keepsakes-open').click()
  await inSheet(b, 'item-shell').filter({ hasText: '3 张' }).waitFor()
  assert.equal(await inSheet(b, 'item-bag').count(), 0)
  await tap(dialog(b), '关闭')
  await detail(b, second)
  await inSheet(b, 'echo-open').click()
  await share(b, a, inSheet(b, 'echo-remove'))
  await inSheet(b, 'echo-open').waitFor()
  await tap(dialog(b), '关闭')
  await detail(a, second)
  assert.equal(await inSheet(a, 'echo-text').count(), 0)
  await tap(dialog(a), '关闭')
  console.log('纪念物手动选择、自动还原、切换场景和撤回回应双端同步通过')
}

async function removePhoto(p, observer, caption) {
  await detail(p, caption)
  await tap(dialog(p), '删除')
  const { records } = await share(p, observer, button(dialog(p), '确认删除'))
  await photo(p, caption).waitFor(detached)
  return records
}

async function cleanup(a, b) {
  await detail(a, first)
  await inSheet(a, 'echo-companion').waitFor()
  const changed = await removePhoto(b, a, companion)
  const echo = changed.find((r) => r.kind === 'echo' && r.data?.text === note)
  assert.equal(echo?.data.companionId, '', '配图被删除后，保留原话并解除关联')
  await inSheet(a, 'echo-companion').waitFor(detached)
  await inSheet(a, 'echo-text').filter({ hasText: note }).waitFor()
  await tap(dialog(a), '关闭')
  await detail(b, first)
  const removed = await removePhoto(a, b, first)
  assert.ok(
    removed.some((r) => r.id === echo.id && r.deleted),
    '原图删除同步移除回应',
  )
  assert.equal(
    removed.some((r) => r.kind === 'pin' || r.kind === 'habit'),
    false,
  )
  await text(dialog(b), '照片已删除').waitFor()
  await tap(dialog(b), '关闭')
  await b.reload()
  await tab(b, '小屋')
  await control(b, 'keepsakes-open').click()
  await inSheet(b, 'item-shell').filter({ hasText: '2 张' }).waitFor()
  await removePhoto(a, b, second)
  await inSheet(b, 'item-shell').filter({ hasText: '1 张' }).waitFor()
  await removePhoto(a, b, fresh)
  await text(dialog(b), '第一件纪念物，会是什么？').waitFor()
  assert.equal(await inSheet(b, 'item-shell').count(), 0)
  await tap(dialog(b), '添加照片')
  await dialog(b).getByLabel('选择照片').waitFor({ state: 'attached' })
  console.log('删配图保留回应，删原图移除回应，删最后一张后另一端物品墙同步清空')
}

const { page, close, errors } = await setup()
try {
  await postcard(await page(320, 760), await page())
  const a = await page()
  const b = await page(375, 812)
  await local(a)
  await pair(a, b)
  await setUpPhotos(a, b)
  await rematch(a, b)
  await cleanup(a, b)
  assert.deepEqual(errors, [])
} finally {
  await close()
}
