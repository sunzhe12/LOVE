import assert from 'node:assert/strict'
import sharp from 'sharp'
import { pair, setup } from './browser.mjs'

const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit, serviceWorkers: 'block' })
const button = (root, name) => root.getByRole('button', { name, exact: true })
const tap = (root, name) => button(root, name).tap()
const tab = (p, name) => tap(p.getByRole('navigation'), name)
const dialog = (p) => p.getByRole('dialog', { name: '同一扇窗', exact: true })
const editor = (p) => p.getByRole('dialog', { name: '分享窗景', exact: true })
const pane = (p, index) => dialog(p).getByTestId('window-pane-' + index)
const note = (p) => editor(p).getByLabel('窗边留言', { exact: true })
const weather = (p) => editor(p).getByRole('group', { name: '窗外天气' })
const writes = []
const locationWrites = []
const weatherRequests = []

async function phone(width, height) {
  const p = await page(width, height, 1, withWebkit)
  p.setDefaultTimeout(12000)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  // Keep the city, location and window data synthetic. No provider receives a request.
  await p.context().route('https://*.open-meteo.com/**', async (route) => {
    const url = new URL(route.request().url())
    weatherRequests.push(url)
    const json =
      url.pathname === '/v1/search'
        ? { results: [{ name: '风铃镇', latitude: 16.3285, longitude: 30.168 }] }
        : { current: { weather_code: 73, is_day: 1 } }
    await route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } })
  })
  p.context().on('request', (r) => {
    if (r.method() !== 'POST') return
    const path = new URL(r.url()).pathname
    if (path === '/api/record') writes.push(r.postDataJSON())
    if (path === '/api/location') locationWrites.push(path)
  })
  await p.context().addInitScript(() => {
    function requested(_ok, denied) {
      sessionStorage.setItem('test-gps', 'requested')
      denied?.({ code: 1 })
    }
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: requested, watchPosition: requested },
    })
  })
  await p.reload()
  return p
}

async function open(p) {
  await tab(p, '小屋')
  await tap(p, '同一扇窗')
  await dialog(p).waitFor()
}

async function checkWidth(p) {
  assert.ok(
    await p.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    '窗景面板不能横向溢出',
  )
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1), '小屏页面不能横向溢出')
}

async function publish(p, sky, city, text) {
  await tap(weather(p), sky)
  await editor(p).getByLabel('城市', { exact: true }).fill(city)
  await note(p).fill(text)
  await checkWidth(p)
  await tap(editor(p), '放到窗上')
  await button(dialog(p), '更新我的窗外').waitFor()
}

async function picker(p, name) {
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), tap(editor(p), name)])
  assert.equal(chooser.isMultiple(), false)
  return chooser
}

try {
  const a = await phone(320, 568)
  const b = await phone(390, 844)
  // A solo view must stay on this device when its owner later joins a shared room.
  await open(a)
  await tap(dialog(a), '分享我的窗外')
  await editor(a).getByLabel('城市', { exact: true }).fill('风铃镇')
  await tap(editor(a), '查天气')
  assert.equal(weatherRequests.length, 0, '城市输入与提示页不得发出请求')
  await tap(editor(a), '查询城市')
  await button(editor(a), '风铃镇').waitFor()
  assert.equal(weatherRequests.length, 1)
  assert.equal(weatherRequests[0].searchParams.get('name'), '风铃镇')
  await tap(editor(a), '风铃镇')
  await weather(a).getByRole('button', { name: '下雪', pressed: true }).waitFor()
  assert.equal(weatherRequests.length, 2)
  assert.equal(weatherRequests[1].searchParams.get('latitude'), '16.3')
  assert.equal(weatherRequests[1].searchParams.get('longitude'), '30.2')
  assert.equal(writes.length, 0, '查询不能代替保存')
  await publish(a, '下雨', '风铃镇', '只有我看见的雨')
  await pane(a, 0).getByText('下雨', { exact: true }).waitFor()
  console.log('模拟天气需先确认再选城市、只使用粗略市中心，仍可手动改选通过')
  await tap(dialog(a), '关闭')
  await a.reload()
  await open(a)
  await pane(a, 0).getByText('只有我看见的雨').waitFor()
  assert.equal(writes.length, 0)
  await tap(dialog(a), '关闭')

  await pair(a, '青柠')
  await pair(b, '橙子', await a.getByRole('dialog').locator('code').innerText())
  await a.getByText('青柠 和 橙子 已配对').waitFor()
  await tap(a.getByRole('dialog'), '关闭')
  await b.getByRole('dialog').waitFor({ state: 'hidden' })
  for (const p of [a, b]) {
    await open(p)
    await button(dialog(p), '分享我的窗外').waitFor()
    assert.equal(await dialog(p).getByText('只有我看见的雨').count(), 0)
  }
  assert.equal(writes.length, 0, '进入双人空间不上传本机窗景')
  const first = '海面上还有一点橘色'
  const second = '这里的月亮也升起来了'
  await tap(dialog(a), '分享我的窗外')
  for (const sky of ['晴天', '多云', '下雨', '下雪', '晚霞', '月夜'])
    await button(weather(a), sky).waitFor()
  await publish(a, '晚霞', '蓝湾城', first)
  await pane(b, 0).getByText(first).waitFor()
  await pane(b, 0).locator('img[src^="data:image/svg+xml"]').waitFor()
  await button(dialog(b), '分享我的窗外').waitFor()
  assert.equal(await button(dialog(b), '撤回我的窗景').count(), 0, '对方不能撤回我的窗景')
  assert.equal(writes.length, 1)
  assert.equal(writes[0].kind, 'windowView')
  assert.equal(writes[0].data.sky, 'sunset')
  assert.equal(writes[0].data.city, '蓝湾城')
  assert.equal(writes[0].data.image, '')
  assert.match(writes[0].data.localTime, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  console.log('本机窗景持久化与空间隔离、插画天气及对方只读通过')

  await tap(dialog(b), '分享我的窗外')
  await (await picker(b, '拍照')).setFiles([])
  const tag = 'test-only-camera-id'
  const band = await sharp({ create: { width: 550, height: 720, channels: 3, background: '#2059cb' } })
    .png()
    .toBuffer()
  const buffer = await sharp({ create: { width: 1400, height: 720, channels: 3, background: '#cc3433' } })
    .composite([{ input: band, left: 850, top: 0 }])
    .withExif({ IFD0: { Artist: tag } })
    .jpeg()
    .toBuffer()
  assert.ok(buffer.includes(tag))
  await (await picker(b, '从相册选')).setFiles({ name: 'sky.jpg', mimeType: 'image/jpeg', buffer })
  const crop = editor(b).getByRole('slider', { name: '移动照片取景' })
  await crop.waitFor()
  await crop.locator('img').evaluate((img) => img.decode())
  await crop.focus()
  await crop.press('ArrowRight')
  assert.equal(await crop.getAttribute('aria-valuenow'), '55')
  const box = await crop.boundingBox()
  await b.mouse.move(box.x + box.width - 5, box.y + box.height / 2)
  await b.mouse.down()
  await b.mouse.move(box.x + 1, box.y + box.height / 2, { steps: 4 })
  await b.mouse.up()
  assert.ok(Number(await crop.getAttribute('aria-valuenow')) > 97, '可拖动预览显示边缘的蓝色区域')
  await publish(b, '月夜', '橘子岛', second)
  for (const p of [a, b]) {
    await pane(p, 0).getByText(first).waitFor()
    await pane(p, 1).getByText(second).waitFor()
    await pane(p, 1).locator('img[src^="data:image/jpeg"]').waitFor()
    await pane(p, 1).getByText('橘子岛').waitFor()
    await checkWidth(p)
  }
  assert.equal(writes.length, 2)
  assert.notEqual(writes[0].id, writes[1].id)
  assert.equal(writes[1].data.sky, 'moon')
  const encoded = sharp(Buffer.from(writes[1].data.image.split(',')[1], 'base64'))
  const { width, height } = await encoded.metadata()
  assert.deepEqual([width, height], [720, 1040])
  const color = await encoded.resize(1, 1).raw().toBuffer()
  assert.ok(color[2] > color[0] * 2, '仅提交框内的蓝色区域，丢弃横图左侧')
  assert.match(writes[1].data.image, /^data:image\/jpeg;base64,/)
  assert.equal(Buffer.from(writes[1].data.image.split(',')[1], 'base64').includes(tag), false)
  await a.reload()
  await open(a)
  await pane(a, 0).getByText(first).waitFor()
  await pane(a, 1).getByText(second).waitFor()
  console.log('两端窗格顺序一致、单张选图、去除私有 EXIF、双人窗景重载通过')

  await tap(dialog(a), '更新我的窗外')
  assert.equal(await note(a).inputValue(), first, '更新应打开本人窗景')
  await note(a).fill('原页面尚未保存的文字')
  const popup = a.waitForEvent('popup')
  await a.evaluate(() => void window.open(location.href, '_blank'))
  const otherTab = await popup
  otherTab.on('pageerror', (e) => errors.push(e))
  await otherTab.locator('.banner').waitFor()
  await open(otherTab)
  await tap(dialog(otherTab), '更新我的窗外')
  await publish(otherTab, '多云', '蓝湾城', '云慢慢飘过来了')
  await otherTab.close()
  await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await button(editor(a), '载入最新窗景').waitFor()
  assert.equal(await note(a).inputValue(), '原页面尚未保存的文字')
  assert.equal(await button(editor(a), '放到窗上').count(), 0, '旧草稿不能覆盖新版本')
  await tap(editor(a), '载入最新窗景')
  assert.equal(await note(a).inputValue(), '云慢慢飘过来了')
  await tap(editor(a), '返回')
  await pane(b, 0).getByText('云慢慢飘过来了').waitFor()
  assert.equal(writes[2].id, writes[0].id)
  assert.ok(writes[2].ifSeq > 0)
  await tap(pane(a, 1), '放大窗景 · 橙子')
  await button(dialog(a), '回到双窗').waitFor()
  await tap(dialog(b), '撤回我的窗景')
  assert.equal(writes.length, 3, '撤回需确认')
  await tap(dialog(b), '确认撤回')
  await button(dialog(b), '分享我的窗外').waitFor()
  await pane(a, 1).getByText(second).waitFor({ state: 'detached' })
  await button(dialog(a), '回到双窗').waitFor({ state: 'detached' })
  assert.equal(writes[3].id, writes[1].id)
  assert.equal(writes[3].deleted, true)
  assert.ok(writes[3].ifSeq > 0)
  for (const p of [a, b]) {
    await pane(p, 0).getByText('云慢慢飘过来了').waitFor()
    assert.equal(await dialog(p).getByText(second).count(), 0)
    assert.equal(await pane(p, 1).locator('img[src^="data:image/jpeg"]').count(), 0, '撤回应移除旧图')
    await tap(dialog(p), '关闭')
    await tab(p, '相册')
    await p.locator('.album-search').getByText('0 张').waitFor()
    assert.equal(await p.evaluate(() => sessionStorage.getItem('test-gps')), null, '窗景不主动启动定位')
  }
  assert.equal(writes.length, 4)
  assert.deepEqual(locationWrites, [])
  assert.equal(weatherRequests.length, 2, '再次编辑和查看不会自动查询天气')
  assert.deepEqual(errors, [])
  console.log('更新和撤回仅作用于本人一侧、无定位请求、相册保持独立通过')
} finally {
  await close()
}
