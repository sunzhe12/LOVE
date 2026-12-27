// Run after building. All photos are fixtures, all writes go to browser.mjs's temporary in-memory room.
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { setup } from './browser.mjs'
import { maxPhotoBytes } from '../src/lib/uploadImage.ts'

const { page, close, errors } = await setup()
const tap = (root, name) => root.getByRole('button', { name, exact: true }).click()
const tab = (p, name) => tap(p.getByRole('navigation'), name)
const sheet = (p) => p.getByRole('dialog')
const preview = (p) => sheet(p).getByRole('img', { name: '预览' })
const story = (p) => sheet(p).locator('textarea')
const cached = (p) => sheet(p).locator('[data-cache="saved"]').waitFor()
const photo = (p, name) => p.locator('.grid').getByText(name, { exact: true })

async function open(p) {
  await tab(p, '相册')
  await tap(p, '添加照片')
  await story(p).waitFor()
}

async function sample(p, caption) {
  await tap(sheet(p), '试用样片')
  await preview(p).waitFor()
  await story(p).fill(caption)
  await sheet(p).getByLabel('小屋动作').selectOption('walk')
  await cached(p)
}

async function discard(p) {
  await tap(sheet(p), '放弃草稿')
  await tap(sheet(p), '确认放弃')
  await preview(p).waitFor({ state: 'detached' })
  assert.equal(await story(p).inputValue(), '')
}

async function inputAndCompression(p) {
  await open(p)
  const file = sheet(p).locator('input[type=file]')
  for (const [button, capture] of [
    ['拍照', 'environment'],
    ['从相册选', null],
  ]) {
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), tap(sheet(p), button)])
    assert.equal(await file.getAttribute('capture'), capture)
    await chooser.setFiles([])
  }
  await file.setInputFiles({ name: 'broken.heic', mimeType: 'image/heic', buffer: Buffer.from('broken') })
  await sheet(p).getByRole('alert').filter({ hasText: 'HEIC' }).waitFor()
  const buffer = await sharp({ create: { width: 4800, height: 3200, channels: 3, background: '#ffc7b1' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()
  await file.setInputFiles({ name: 'portrait.jpg', mimeType: 'image/jpeg', buffer })
  await preview(p).waitFor({ timeout: 15000 })
  const data = await preview(p).getAttribute('src')
  assert.ok(data.startsWith('data:image/jpeg;base64,'))
  const bytes = Buffer.from(data.split(',')[1], 'base64')
  const meta = await sharp(bytes).metadata()
  assert.deepEqual([meta.width, meta.height], [1120, 1680])
  assert.equal(meta.exif, undefined)
  assert.ok(bytes.length <= maxPhotoBytes)
  await story(p).fill('本机的竖屏照片')
  await cached(p)
  await tap(sheet(p), '关闭')
  await tab(p, '小屋')
  await p.getByTestId('switch-person').click()
  await open(p)
  assert.equal(await story(p).inputValue(), '')
  await p.reload()
  await open(p)
  await preview(p).waitFor()
  assert.equal(await story(p).inputValue(), '本机的竖屏照片')
  await discard(p)
  await tap(sheet(p), '关闭')
  console.log('系统选图与相机入口、HEIC 提示、竖图方向、压缩、草稿隔离与放弃通过')
}

async function nestedPhoto(p) {
  await photo(p, '周末的下午茶').click()
  await sheet(p).getByTestId('echo-open').click()
  await tap(sheet(p), '添加自己的照片')
  await sample(p, '带回回应的样片')
  await tap(sheet(p), '存入相册并带回回应')
  await sheet(p).getByRole('button', { name: '带回回应的样片', pressed: true }).waitFor()
  await tap(sheet(p), '关闭')
  await open(p)
  await sample(p, '只留在本机')
  await tap(sheet(p), '关闭')
}

async function enterSharedRoom(p) {
  await tab(p, '我们')
  await tap(p, '邀请另一半')
  await sheet(p).locator('summary').click()
  await sheet(p).getByLabel('服务地址').fill(new URL(p.url()).origin)
  await sheet(p).getByLabel('我的昵称').fill('测试昵称')
  await tap(sheet(p), '生成邀请码')
  await sheet(p).locator('code').waitFor()
  await tap(sheet(p), '关闭')
  await open(p)
  assert.equal(await story(p).inputValue(), '')
}

async function delayedSave(p) {
  await sample(p, '慢网中的第一张')
  const hold = Promise.withResolvers()
  await p.route(
    '**/api/record',
    async (route) => {
      await hold.promise
      await route.continue()
    },
    { times: 1 },
  )
  try {
    const sending = p.waitForRequest('**/api/record')
    await tap(sheet(p), '存入相册')
    await sending
    await tap(sheet(p), '关闭')
    await open(p)
    await story(p).fill('重新打开后编辑的第二张')
    await cached(p)
  } finally {
    hold.resolve()
  }
  await sheet(p)
    .getByText(/上一张已存入相册/)
    .waitFor()
  await tap(sheet(p), '关闭')
  await open(p)
  assert.equal(await story(p).inputValue(), '重新打开后编辑的第二张', '旧请求不能清除新草稿')
  await tap(sheet(p), '存入相册')
  await photo(p, '重新打开后编辑的第二张').waitFor()
  assert.equal(await photo(p, '慢网中的第一张').count(), 1)
  await open(p)
  assert.equal(await story(p).inputValue(), '')
  console.log('慢网保存期间关闭并重新编辑，旧请求回包不会清除新草稿')
}

async function retry(p) {
  // Commit the first upload but discard its response, simulating network loss at the worst time.
  const uploads = []
  await p.route('**/api/record', async (route) => {
    const sent = route.request().postDataJSON()
    const response = await route.fetch()
    const record = await response.json()
    uploads.push({ sent, record })
    if (uploads.length === 1 || sent.data?.text === '修改回包丢失') await route.abort('failed')
    else await route.fulfill({ response })
  })
  await sample(p, '两次请求只存一张')
  await p.context().setOffline(true)
  await p.waitForFunction(() => !navigator.onLine)
  await tap(sheet(p), '存入相册')
  await sheet(p).getByRole('alert').filter({ hasText: '尚未发出' }).waitFor()
  await p.context().setOffline(false)
  await p.reload()
  await open(p)
  assert.equal(await story(p).inputValue(), '两次请求只存一张')
  assert.equal(uploads.length, 0, '联网或重启不能自动发送')
  await tap(sheet(p), '重试保存')
  await sheet(p).getByRole('alert').filter({ hasText: '暂未确认送达' }).waitFor()
  assert.equal(uploads[0].sent.createOnly, true)
  assert.equal(uploads[0].record.kind, 'photo')
  await p.reload()
  await open(p)
  assert.equal(uploads.length, 1)
  await tap(sheet(p), '重试保存')
  await sheet(p).waitFor({ state: 'detached' })
  await photo(p, '两次请求只存一张').click()
  assert.equal(uploads.length, 2)
  assert.ok(JSON.stringify(uploads[0].sent) === JSON.stringify(uploads[1].sent), '重试必须逐字段相同')
  assert.equal(uploads[0].record.seq, uploads[1].record.seq)
  await tap(sheet(p), '编辑')
  await story(p).fill('保留原图的编号')
  await tap(sheet(p), '存入相册')
  await photo(p, '保留原图的编号').waitFor()
  assert.equal(uploads[2].sent.ifSeq, uploads[1].record.seq)
  assert.equal(uploads[2].sent.id, uploads[0].sent.id)
  assert.equal(uploads[2].sent.createOnly, undefined)
  await photo(p, '保留原图的编号').click()
  await tap(sheet(p), '编辑')
  await story(p).fill('修改回包丢失')
  await tap(sheet(p), '存入相册')
  await tap(sheet(p), '修改已同步，返回相册')
  assert.equal(uploads.length, 4, '已同步的编辑不再重复发送')
  console.log('离线后重启不自动发送、丢失回包后幂等重试、编辑版本检查通过')
}

async function draftRooms(p) {
  return p.evaluate(async () => {
    const request = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    const db = await request(indexedDB.open('heartnest-photo-drafts'))
    const keys = await request(db.transaction('drafts').objectStore('drafts').getAllKeys())
    db.close()
    return keys.map((key) => key[0])
  })
}

async function leave(p) {
  const existing = photo(p, '修改回包丢失')
  await existing.click()
  await tap(sheet(p), '编辑')
  await story(p).fill('原图删除时一起清除')
  await cached(p)
  assert.equal((await draftRooms(p)).length, 2)
  await tap(sheet(p), '关闭')
  await existing.click()
  await tap(sheet(p), '删除')
  await tap(sheet(p), '确认删除')
  await existing.waitFor({ state: 'detached' })
  assert.deepEqual(await draftRooms(p), ['local'], '原图删除时清除关联编辑草稿')
  await open(p)
  assert.equal(await story(p).inputValue(), '')
  await sample(p, '空间专属草稿')
  await tap(sheet(p), '关闭')
  await tab(p, '我们')
  await tap(p, '查看邀请码')
  await tap(sheet(p), '解散双人空间')
  await tap(sheet(p), '确认解散')
  await sheet(p).waitFor({ state: 'detached' })
  await open(p)
  assert.equal(await story(p).inputValue(), '只留在本机')
  assert.deepEqual(await draftRooms(p), ['local'])
  console.log('嵌套上传返回回应，退出空间清除共享草稿并保留个人草稿')
}

try {
  const p = await page(375, 812)
  await inputAndCompression(p)
  await nestedPhoto(p)
  await enterSharedRoom(p)
  await delayedSave(p)
  await retry(p)
  await leave(p)
  assert.deepEqual(errors, [])
} finally {
  await close()
}
