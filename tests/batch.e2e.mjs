// Both phones use a temporary room. Images and GPS fixes are synthetic.
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { pair, setup } from './browser.mjs'

const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit, serviceWorkers: 'block' })
const button = (root, name) => root.getByRole('button', { name, exact: true })
const tap = (root, name) => button(root, name).tap()
const sheet = (p) => p.getByRole('dialog')
const album = (p) => tap(p.getByRole('navigation'), '相册')
const photo = (p, text) => p.locator('.grid').getByText(text, { exact: true })
const cameraTag = 'private-camera-tag'

async function picker(p, title, multiple) {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), tap(sheet(p), title)])
  assert.equal(chooser.isMultiple(), multiple, title)
  return chooser
}

async function fixture(index, background) {
  const buffer = await sharp({ create: { width: 200 + index, height: 120, channels: 3, background } })
    .withExif({ IFD0: { Artist: cameraTag } })
    .jpeg()
    .toBuffer()
  assert.ok(buffer.includes(cameraTag))
  return { name: 'sample-' + index + '.jpg', mimeType: 'image/jpeg', buffer }
}

async function smallScreen(panel) {
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), '批量编辑面板不能横向溢出')
}

try {
  const a = await page(320, 568, 1, withWebkit)
  const b = await page(390, 844, 1, withWebkit)
  const editor = sheet(a)
  const story = editor.locator('textarea')
  const first = '第一张 · 海边散步'
  const last = '第三张 · 一起跳舞'
  const saved = () => editor.locator('[data-cache="saved"]').waitFor()
  const samples = await Promise.all([fixture(1, '#7abbee'), fixture(2, '#ffb178'), fixture(3, '#ff88cc')])
  await a.addInitScript(() => {
    window.gpsCalls = 0
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition(success) {
          window.gpsCalls++
          success({ coords: { latitude: 24.1, longitude: 118.1, accuracy: 8 }, timestamp: Date.now() })
        },
      },
    })
  })
  await a.reload()
  await pair(a, '青柠')
  await pair(b, '橙子', await editor.locator('code').innerText())
  await editor.getByText('青柠 和 橙子 已配对').waitFor()
  await tap(editor, '关闭')
  await sheet(b).waitFor({ state: 'hidden' })
  for (const p of [a, b]) await album(p)

  const sends = []
  const hold = Promise.withResolvers()
  let failed = false
  await a.route('**/api/record', async (route) => {
    const row = route.request().postDataJSON()
    if (row.kind !== 'photo') return route.continue()
    sends.push(row)
    await hold.promise
    if (!failed && row.data.text === last) {
      failed = true
      return route.fulfill({ status: 503, json: { code: 'SERVER', error: '模拟单张保存失败' } })
    }
    return route.continue()
  })
  await tap(a, '添加照片')
  await (await picker(a, '拍照', false)).setFiles([])
  const ten = Array.from({ length: 10 }, (_, i) => ({ ...samples[0], name: i + '.jpg' }))
  await (await picker(a, '从相册选', true)).setFiles(ten)
  await editor
    .getByRole('alert')
    .filter({ hasText: /最多选择 9 张/ })
    .waitFor()
  assert.equal(await editor.getByRole('img', { name: '预览' }).count(), 0, '超限不应悄悄截断选择')
  await (await picker(a, '从相册选', true)).setFiles(ten.slice(0, 9))
  await tap(editor, '选择第 9 张')
  await editor.getByRole('button', { name: '选择第 9 张', pressed: true }).waitFor()
  assert.equal(await button(editor, '继续添加').count(), 0)
  await smallScreen(editor)
  await tap(editor, '放弃草稿')
  await tap(editor, '确认放弃')
  await editor.getByRole('img', { name: '预览' }).waitFor({ state: 'detached' })
  await (await picker(a, '从相册选', true)).setFiles(samples)
  await button(editor, '选择第 3 张').waitFor()
  await smallScreen(editor)
  await tap(editor, '选择第 2 张')
  await tap(editor, '移除第 2 张')
  await button(editor, '选择第 3 张').waitFor({ state: 'detached' })
  await tap(editor, '选择第 1 张')
  await story.fill(first)
  await editor.getByLabel('拍摄日期').fill('2025-07-11')
  assert.equal(await a.evaluate(() => window.gpsCalls), 0, '多选不自动请求定位')
  await tap(editor, '添加地点')
  await tap(editor, '使用当前位置')
  await editor.getByLabel('地点名称').fill('测试沙滩')
  await tap(editor, '选择第 2 张')
  assert.equal(await story.inputValue(), '')
  await button(editor, '添加地点').waitFor()
  await story.fill(last)
  await editor.getByLabel('拍摄日期').fill('2025-07-12')
  await saved()
  assert.equal(await a.evaluate(() => window.gpsCalls), 1, '打卡只用于主动选中的照片')
  await tap(editor, '关闭')
  await a.reload()
  await album(a)
  await tap(a, '添加照片')
  await tap(editor, '选择第 1 张')
  assert.equal(await story.inputValue(), first)
  await button(editor, '编辑地点').waitFor()
  await tap(editor, '选择第 2 张')
  assert.equal(await story.inputValue(), last)
  await button(editor, '添加地点').waitFor()
  await smallScreen(editor)
  assert.equal(sends.length, 0, '重载后恢复整组草稿，不自动发送')
  console.log('相册多选、超限保护、移除预览、单图打卡、独立配文与整组恢复通过')

  try {
    // Both requests must reach the wire before either response is released.
    let started = 0
    await Promise.all([
      a.waitForRequest(
        (r) =>
          new URL(r.url()).pathname === '/api/record' &&
          r.method() === 'POST' &&
          r.postDataJSON().kind === 'photo' &&
          ++started === 2,
      ),
      tap(editor, '存入相册（2 张）'),
      editor.getByTestId('batch-progress').waitFor(),
    ])
  } finally {
    hold.resolve()
  }
  await button(editor, '重试保存').waitFor()
  await editor.getByRole('alert').filter({ hasText: '已保存 1 张，剩余 1 张可重试' }).waitFor()
  assert.equal(await story.inputValue(), last)
  await photo(b, first).waitFor({ timeout: 12000 })
  assert.equal(await photo(b, last).count(), 0)
  assert.equal(sends.length, 2)
  const ok = sends.find((r) => r.data.text === first)
  const rejected = sends.find((r) => r.data.text === last)
  assert.notEqual(ok.id, rejected.id)
  assert.equal(ok.data.place.name, '测试沙滩')
  assert.equal(rejected.data.place, undefined, '其他图片不能继承打卡坐标')
  for (const [row, width, action, day] of [
    [ok, 201, 'walk', '2025-07-11'],
    [rejected, 203, 'dance', '2025-07-12'],
  ]) {
    assert.equal(row.createOnly, true)
    assert.equal(row.data.action, action)
    assert.equal(row.data.date, day)
    const bytes = Buffer.from(row.data.image.split(',')[1], 'base64')
    const result = await sharp(bytes).metadata()
    assert.equal(result.width, width, '已移除的中间一张不能被提交')
    // WebKit adds its own EXIF dimensions when encoding the canvas.
    assert.equal(bytes.includes(cameraTag), false, '不能保留原图的私有 EXIF 字段')
  }
  await a.reload()
  await album(a)
  await tap(a, '添加照片')
  await button(editor, '重试保存').waitFor()
  assert.equal(sends.length, 2, '未成功的照片必须等待主动重试')
  await tap(editor, '重试保存')
  await editor.waitFor({ state: 'hidden' })
  assert.equal(sends.length, 3)
  assert.deepEqual(sends[2], rejected, '重试只提交失败项，保留原编号、内容和时间')
  for (const p of [a, b]) {
    await photo(p, last).waitFor({ timeout: 12000 })
    assert.equal(await p.locator('.grid button').count(), 2)
  }
  console.log('批量保存进度、双端同步、单项失败后重启与幂等重试通过')

  await tap(a, '添加照片')
  await story.waitFor()
  assert.equal(await story.inputValue(), '')
  assert.equal(await editor.getByTestId('upload-cache').count(), 0)
  const broken = { name: 'broken.heic', mimeType: 'image/heic', buffer: Buffer.from('broken') }
  await (await picker(a, '从相册选', true)).setFiles([samples[0], broken, samples[1]])
  await editor
    .getByRole('alert')
    .filter({ hasText: /已跳过第 2 张/ })
    .waitFor()
  await button(editor, '选择第 2 张').waitFor()
  await (await picker(a, '继续添加', true)).setFiles([samples[2]])
  await button(editor, '选择第 3 张').waitFor()
  await tap(editor, '存入相册（3 张）')
  await editor.waitFor({ state: 'hidden' })
  await b.locator('.grid button').nth(4).waitFor({ timeout: 12000 })
  assert.equal(sends.length, 6)
  assert.equal(new Set(sends.map((item) => item.id)).size, 5)
  assert.ok(sends.slice(3).every((item) => !item.data.place))
  console.log('混合选图跳过无效文件、继续添加、一键保存整组并同步通过')

  // Open the untagged photo so this test never needs public map servers.
  await photo(a, last).tap()
  await tap(editor, '编辑')
  await (await picker(a, '更换照片', false)).setFiles([])
  await tap(editor, '关闭')
  await photo(b, last).tap()
  assert.equal(await button(sheet(b), '编辑').count(), 0)
  await sheet(b).getByTestId('echo-open').tap()
  await tap(sheet(b), '添加自己的照片')
  await (await picker(b, '从相册选', false)).setFiles([])
  assert.deepEqual(errors, [])
  console.log('成功后清空草稿、拍照和编辑及回应保持单选、对方只读通过')
} finally {
  await close()
}
