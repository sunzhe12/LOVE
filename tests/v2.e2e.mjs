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

async function room(p, caption) {
  await detail(p, caption)
  await tap(dialog(p), '去小屋看「野餐」')
  await p.locator('.scene canvas').waitFor({ timeout: 15000 })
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
  await chooseHabit(p)
  assert.equal(await control(p, 'switch-person').count(), 0)
  await inSheet(p, 'habit-yes').click()
  await inSheet(p, 'habit-inactive').filter({ hasText: '我 · 递杯茶' }).waitFor()
  assert.equal(await inSheet(p, 'habit-preview').count(), 0, '本机不能替对方同意')
  await tap(dialog(p), '关闭')
  p.off('request', record)
  assert.deepEqual(posts, [])
  console.log('本机回应编辑、刷新、撤回、仅本人可选习惯均未发起网络写入')
}

async function postcard(p, partner) {
  await pair(partner, p)
  await upload(partner, '今天的第一杯', iso(), 1)
  await upload(p, '窗边喝一杯', iso(), 2)
  await tab(p, '首页')
  await text(p, '试着拼在一起').click()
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
  await text(p, '翻看两张照片').click()
  await inSheet(p, 'echo-companion').filter({ hasText: '刚烤好的甜点' }).waitFor()
  await detail(partner, '今天的第一杯')
  await inSheet(partner, 'echo-text').filter({ hasText: '隔空碰杯' }).waitFor()
  await inSheet(partner, 'echo-companion').filter({ hasText: '刚烤好的甜点' }).waitFor()
  await p.close()
  await partner.close()
  console.log('双端同日提议、手动换为新拍配图、草稿保留与首页双图回看通过')
}

const first = '草坪上的蓝莓'
const second = '河边的三明治'
const fresh = '今天带了草莓'
const companion = '另一边的柠檬蛋糕'
const note = '给你的蓝莓配一杯茶'

async function setUpPhotos(a, b) {
  const today = iso()
  await upload(a, first, shift(today, -2), 0)
  await upload(a, second, shift(today, -1), 1)
  await upload(a, fresh, today, 2)
  await upload(b, companion, shift(today, -2), 3)
  await detail(a, first)
  assert.equal(await inSheet(a, 'echo-open').count(), 0, '不能回应自己的照片')
  await inSheet(a, 'place-open').click()
  await inSheet(a, 'spot-table').click()
  await inSheet(a, 'place-open').waitFor()
  await detail(b, first)
  await reply(b, note, true)
  await inSheet(a, 'echo-text').filter({ hasText: note }).waitFor()
  await inSheet(a, 'echo-companion').click()
  await dialog(a).getByRole('img', { name: companion, exact: true }).waitFor()
  await tap(dialog(a), '关闭')
  await tap(dialog(b), '去小屋看「野餐」')
  await control(b, 'room-echo').filter({ hasText: note }).waitFor()
  await control(b, 'keepsakes-open').click()
  const table = inSheet(b, 'pin-table')
  await table.and(b.locator('[data-pinned="true"]')).waitFor()
  await table.click()
  await dialog(b).getByRole('img', { name: first, exact: true }).waitFor()
  await tap(dialog(b), '关闭')
  await detail(b, second)
  await reply(b, '这次换我泡茶')
  await tap(dialog(b), '关闭')
  console.log('两端回应、关联照片、回忆摆放和从小屋回看原图通过')
}

async function chooseHabit(p) {
  await control(p, 'habits-open').click()
  await inSheet(p, 'habit-picnic').click()
  await inSheet(p, 'gift-tea').click()
}

async function vote(p, partner, state, gift = 'tea') {
  const { row } = await share(p, partner, inSheet(p, 'habit-' + state))
  assert.equal(row.kind, 'habit')
  assert.equal(row.data.state, state)
  assert.equal(row.data.action, 'picnic')
  assert.equal(row.data.gift, gift)
}

async function habits(a, b) {
  await room(a, fresh)
  await room(b, fresh)
  await chooseHabit(a)
  await vote(a, b, 'yes')
  await inSheet(a, 'habit-inactive').waitFor()
  await chooseHabit(b)
  await inSheet(b, 'habit-inactive').waitFor()
  await inSheet(b, 'gift-flower').click()
  await vote(b, a, 'yes', 'flower')
  for (const p of [a, b]) await inSheet(p, 'habit-inactive').waitFor()
  await inSheet(b, 'gift-tea').click()
  await vote(b, a, 'yes')
  for (const p of [a, b]) {
    await inSheet(p, 'habit-active').waitFor()
    await tap(dialog(p), '关闭')
    await control(p, 'room-learned').waitFor()
  }
  await chooseHabit(a)
  await inSheet(a, 'habit-preview').click()
  await control(a, 'room-learned').waitFor()
  await tap(a, '结束预演，回到小屋')
  await control(b, 'room-learned').waitFor()
  await a.reload()
  await room(a, fresh)
  await control(a, 'room-learned').waitFor()
  await chooseHabit(b)
  await vote(b, a, 'no')
  await inSheet(b, 'habit-inactive').waitFor()
  await tap(dialog(b), '关闭')
  for (const p of [a, b]) await control(p, 'room-learned').waitFor(detached)
  console.log('仅双方同意同一礼物后启用习惯，刷新保留，一方撤回双端停用')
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
  assert.ok(
    removed.some((r) => r.id === 'pin_table' && r.deleted),
    '原图删除同步移除固定',
  )
  await text(dialog(b), '照片已删除').waitFor()
  await tap(dialog(b), '关闭')
  await b.reload()
  await tab(b, '小屋')
  await control(b, 'keepsakes-open').click()
  await inSheet(b, 'pin-table').and(b.locator('[data-pinned="false"]')).waitFor()
  console.log('删配图保留回应，删原图移除回应和固定，另一端刷新后恢复自动摆放')
}

const { page, close, errors } = await setup()
try {
  await postcard(await page(320, 760), await page())
  const a = await page()
  const b = await page(375, 812)
  await local(a)
  await pair(a, b)
  await setUpPhotos(a, b)
  await habits(a, b)
  await cleanup(a, b)
  assert.deepEqual(errors, [])
} finally {
  await close()
}
