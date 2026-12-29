// All coordinates and addresses are fictitious. The in-memory server's request
// function never connects to a real map provider.
import assert from 'node:assert/strict'
import { setup } from './browser.mjs'

const withWebkit = process.argv.includes('--webkit')
const address = '上海市示例街道1号'
let lookups = 0
const tileRequests = []
const { page, close, errors } = await setup({
  withWebkit,
  serviceWorkers: 'block',
  env: { TENCENT_MAP_KEY: 'test-only' },
  request: async () => {
    lookups++
    return Response.json({ status: 0, result: { address } })
  },
})
const tap = (root, name) => root.getByRole('button', { name, exact: true }).tap()
const sheet = (p) => p.getByRole('dialog')
const mine = (p) => sheet(p).getByTestId('location-mine')
const other = (p) => sheet(p).getByTestId('location-other')
const checkbox = (p) => sheet(p).getByLabel('使用腾讯地图解析街道地址')
const calls = (p) => p.evaluate(() => window.mockGPS.calls)
const first = { latitude: 31.123456, longitude: 121.654321, accuracy: 12 }
const moved = { latitude: 31.128765, longitude: 121.654912, accuracy: 15 }
const second = { latitude: 31.218735, longitude: 121.672118, accuracy: 24 }

async function phone(width, height, coords) {
  const p = await page(width, height, 1, withWebkit)
  await p.clock.install()
  // Exercise Leaflet and its zoom controls, keeping the simulated positions
  // local. No URL containing even test tile indices reaches the public service.
  await p.route('https://tile.openstreetmap.org/**', async (route) => {
    const url = new URL(route.request().url())
    tileRequests.push(Number(url.pathname.split('/')[1]))
    await route.fulfill({ path: 'public/app-192.png', contentType: 'image/png' })
  })
  const writes = [],
    reads = []
  p.on('request', (r) => {
    if (r.method() === 'GET' && new URL(r.url()).pathname === '/api/location') reads.push(r)
    if (r.method() === 'GET' && new URL(r.url()).pathname === '/api/sync')
      assert.notEqual(new URL(r.url()).searchParams.get('location'), '1', '常规同步不能请求完整坐标')
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/location')
      writes.push(r.postDataJSON())
  })
  await p.addInitScript((coords) => {
    const gps = (window.mockGPS = { coords, calls: [], mode: 'ok' })
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition(success, fail, options) {
          gps.calls.push(options?.enableHighAccuracy)
          const position = { coords: gps.coords, timestamp: Date.now() }
          if (gps.mode === 'hold') {
            gps.release = () => success(position)
            return
          }
          if (gps.mode === 'deny')
            setTimeout(() => fail({ code: 1, PERMISSION_DENIED: 1, message: 'Permission denied' }), 0)
          else setTimeout(() => success(position), 0)
        },
      },
    })
    Object.defineProperty(navigator, 'permissions', {
      value: {
        async query() {
          return Object.assign(new EventTarget(), { state: 'granted' })
        },
      },
    })
  }, coords)
  await p.reload()
  await p.locator('.banner').waitFor()
  return { p, writes, reads }
}

async function connect(p, name, invite) {
  await tap(p.getByRole('navigation'), '我们')
  await tap(p, '邀请另一半')
  if (invite) {
    await tap(sheet(p), '加入空间')
    await sheet(p).getByLabel('邀请码').fill(invite)
  }
  const endpoint = sheet(p).getByLabel('服务地址')
  if (!(await endpoint.isVisible())) await sheet(p).locator('summary').tap()
  await endpoint.fill(new URL(p.url()).origin)
  await sheet(p).getByLabel('我的昵称').fill(name)
  await tap(sheet(p), invite ? '确认加入' : '生成邀请码')
}

async function open(p) {
  await tap(p.getByRole('navigation'), '我们')
  await tap(p, '位置共享')
  await p.getByRole('dialog', { name: '位置共享', exact: true }).waitFor()
  await mine(p).waitFor()
  await other(p).waitFor()
}

async function publish(p, action, trigger) {
  const [result] = await Promise.all([
    p.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === '/api/location' &&
        r.request().method() === 'POST' &&
        r.request().postDataJSON().action === action,
    ),
    trigger(),
  ])
  assert.ok(result.ok(), action + ' 共享请求应成功')
  return result.request().postDataJSON()
}

const post = (p, action, button) => publish(p, action, () => tap(sheet(p), button))

async function position(card, point) {
  await card
    .filter({ hasText: point.latitude.toFixed(6) })
    .filter({ hasText: point.longitude.toFixed(6) })
    .waitFor()
  assert.match(await card.innerText(), new RegExp(point.accuracy + '\\s*(米|m)', 'i'))
}

async function privacy(p) {
  const storage = await p.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  for (const value of [address, first.latitude, moved.latitude, second.longitude])
    assert.ok(!storage.includes(String(value)), '坐标和地址不得缓存到网页存储')
  assert.ok(await sheet(p).evaluate((s) => s.scrollWidth <= s.clientWidth + 1), '小屏位置面板横向溢出')
}

try {
  const { p: a, writes: aWrites, reads: aReads } = await phone(320, 568, first)
  const { p: b, writes: bWrites } = await phone(390, 844, second)
  await tap(a.getByRole('navigation'), '我们')
  await tap(a, '位置共享')
  await sheet(a).getByText('配对后再分享位置').waitFor()
  assert.deepEqual(await calls(a), [])
  await tap(sheet(a), '关闭')
  await connect(a, '青柠')
  await connect(b, '橙子', await sheet(a).locator('code').innerText())
  await sheet(b).waitFor({ state: 'hidden' })
  await sheet(a)
    .getByText(/已配对/)
    .first()
    .waitFor()
  await tap(sheet(a), '关闭')
  for (const p of [a, b]) {
    await open(p)
    await sheet(p).getByRole('button', { name: '开启位置共享' }).waitFor()
    assert.deepEqual(await calls(p), [], '未开通时不应请求定位')
  }
  await tap(sheet(a), '开启位置共享')
  await checkbox(a).waitFor()
  assert.equal(await checkbox(a).isChecked(), false)
  assert.deepEqual(await calls(a), [], '确认之前不能请求定位')
  await a.evaluate(() => {
    window.mockGPS.mode = 'deny'
  })
  await tap(sheet(a), '确认并共享')
  await a.waitForFunction(() => window.mockGPS.calls.length === 1)
  await a
    .getByText(/权限|拒绝|未允许/)
    .first()
    .waitFor()
  assert.ok(!aWrites.some((r) => r.action !== 'stop') && !bWrites.length)
  assert.equal(lookups, 0)
  await tap(sheet(a), '关闭')
  await a.evaluate(() => {
    window.mockGPS.mode = 'ok'
  })
  await open(a)
  await tap(sheet(a), '开启位置共享')
  const start = await post(a, 'start', '确认并共享')
  assert.equal(start.duration, 60)
  assert.equal(start.address, '')
  assert.equal(lookups, 0, '未勾选地址解析不能调用地图服务')
  await position(mine(a), first)
  await other(b).getByText('有新的位置可查看').waitFor()
  assert.ok(!(await other(b).innerText()).includes(first.latitude.toFixed(6)), '状态通知不拉取坐标')
  assert.equal(await other(b).getByRole('button', { name: '停止共享' }).count(), 0)
  const before = await calls(a)
  await Promise.all([
    b.waitForResponse((r) => new URL(r.url()).pathname === '/api/location' && r.ok()),
    tap(sheet(b), '刷新对方位置'),
  ])
  await position(other(b), first)
  assert.deepEqual(await calls(a), before, '对方刷新不应唤起本人设备定位')
  assert.deepEqual(await calls(b), [], '查看位置无需开放自己的定位')
  assert.equal(bWrites.length, 0)
  await a.evaluate((coords) => {
    window.mockGPS.coords = coords
  }, moved)
  await post(a, 'update', '刷新并同步')
  await other(b).getByText('有新的位置可查看').waitFor()
  await tap(sheet(b), '刷新对方位置')
  await position(other(b), moved)
  assert.ok((await calls(a)).every(Boolean), '应请求高精度定位')
  const idle = [aReads.length, aWrites.length, await calls(a)]
  await Promise.all([
    a.waitForResponse((r) => new URL(r.url()).searchParams.get('location') === 'status' && r.ok()),
    a.clock.fastForward(65_000),
  ])
  assert.deepEqual(
    [aReads.length, aWrites.length, await calls(a)],
    idle,
    '定时同步不能定位、上传或读取位置',
  )
  await tap(sheet(a), '关闭')
  const reopened = await publish(a, 'update', () => open(a))
  assert.equal(reopened.latitude, moved.latitude)
  assert.equal((await calls(a)).length, idle[2].length + 1)
  assert.equal(lookups, 0)
  console.log('默认关闭、拒绝授权、二次确认、单向刷新、进入面板更新和无定时定位通过')

  await b.reload()
  await open(b)
  await position(other(b), moved)
  assert.deepEqual(await calls(b), [])
  await tap(sheet(b), '开启位置共享')
  await checkbox(b).check()
  assert.equal(lookups, 0)
  const published = await post(b, 'start', '确认并共享')
  assert.equal(published.address, address)
  assert.equal(lookups, 1)
  await mine(b).filter({ hasText: address }).waitFor()
  await position(other(b), moved)
  await post(a, 'update', '刷新并同步')
  await other(a).filter({ hasText: address }).waitFor()
  await privacy(a)
  await privacy(b)
  console.log('独立同意地址解析、模拟街道地址、两端互相可见与小屏布局通过')

  // The OS can still deliver a fix after the user has tapped Stop.
  await a.evaluate(() => {
    window.mockGPS.mode = 'hold'
  })
  await tap(sheet(a), '刷新并同步')
  await a.waitForFunction(() => !!window.mockGPS.release)
  await post(a, 'stop', '停止共享')
  const sent = aWrites.length
  await a.evaluate(() => window.mockGPS.release())
  await other(b)
    .filter({ hasText: moved.latitude.toFixed(6) })
    .waitFor({ state: 'hidden' })
  assert.equal(aWrites.length, sent, '停止后丢弃迟到的定位回调')
  await mine(b).filter({ hasText: address }).waitFor()
  await a.reload()
  await open(a)
  await other(a).filter({ hasText: address }).waitFor()
  assert.deepEqual(await calls(a), [], '重新打开不能自动恢复已经停止的共享')
  assert.equal(tileRequests.length, 0, '未打开地图不应请求瓦片')
  await tap(other(a), '查看地图 · ' + address)
  const map = a.getByRole('dialog', { name: '地图', exact: true })
  await map.locator('.leaflet-tile-loaded').first().waitFor()
  await map.locator('.street-dot').waitFor()
  const zoom = tileRequests[0]
  assert.ok(Number.isInteger(zoom))
  await tap(map, '放大地图')
  await map
    .locator('.leaflet-tile-loaded[src*="org/' + (zoom + 1) + '/"]')
    .first()
    .waitFor()
  assert.ok(tileRequests.includes(zoom + 1), '放大后加载下一层街道地图')
  assert.deepEqual(await calls(a), [], '打开和缩放地图不会定位')
  await post(b, 'stop', '停止共享')
  await map.getByText(/该位置已更新、撤回或过期/).waitFor()
  await map.locator('.street-surface').waitFor({ state: 'detached' })
  assert.ok(!(await map.innerText()).includes(address))
  await tap(map, '返回')
  await other(a).filter({ hasText: address }).waitFor({ state: 'hidden' })
  console.log('按需打开街道地图、放大和查看中撤回通过')
  await b.reload()
  await open(b)
  assert.deepEqual(await calls(b), [])
  for (const p of [a, b]) {
    await sheet(p).getByRole('button', { name: '开启位置共享' }).waitFor()
    const content = await sheet(p).innerText()
    for (const value of [address, first.latitude, moved.latitude, second.longitude])
      assert.ok(!content.includes(String(value)), '撤回后不显示旧地址或坐标')
  }
  console.log('挂起定位时停止、丢弃迟到回调、单方停止互不影响和重载撤回通过')

  await tap(sheet(b), '开启位置共享')
  await tap(sheet(b), '15 分钟')
  const short = await post(b, 'start', '确认并共享')
  assert.equal(short.duration, 15)
  await tap(sheet(a), '刷新对方位置')
  await position(other(a), second)
  await a.context().setOffline(true)
  await a.clock.fastForward(181000)
  await other(a)
    .filter({ hasText: second.latitude.toFixed(6) })
    .waitFor({ state: 'hidden' })
  await b.context().setOffline(true)
  await tap(sheet(b), '停止共享')
  await mine(b)
    .getByText(/本机已停止定位/)
    .waitFor()
  await b.clock.fastForward(11000)
  await publish(b, 'stop', () => b.context().setOffline(false))
  await a.context().setOffline(false)
  await mine(b).getByRole('button', { name: '开启位置共享' }).waitFor()
  await other(a).getByText('暂时没有可查看的位置').waitFor()
  console.log('离线过期、停止共享断网提示、恢复网络后自动补发撤回通过')

  await b.evaluate(() => {
    window.mockGPS.coords.accuracy = 850
  })
  const previous = lookups
  await tap(sheet(b), '开启位置共享')
  await checkbox(b).check()
  await tap(sheet(b), '8 小时')
  const coarse = await post(b, 'start', '确认并共享')
  assert.equal(coarse.duration, 480)
  assert.equal(coarse.address, '')
  await tap(sheet(a), '刷新对方位置')
  await other(a).getByText('大致位置', { exact: true }).waitFor()
  assert.equal(lookups, previous, '定位精度不足时不查街道')
  await tap(sheet(b), '关闭')
  await publish(b, 'update', () => tap(b, '查看位置共享'))
  await b.evaluate(() => {
    window.mockGPS.mode = 'deny'
  })
  await publish(b, 'stop', () => tap(sheet(b), '刷新并同步'))
  await mine(b)
    .getByText(/定位权限已撤销/)
    .waitFor()
  await other(a).getByText('暂时没有可查看的位置').waitFor()
  await b.evaluate(() => {
    window.mockGPS.mode = 'ok'
  })
  console.log('大致位置、跳过街道解析、顶部入口和定位权限撤销通过')

  // Simulate a full storage quota after start has already reached the server.
  await b.evaluate(() => {
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('location:')) throw new DOMException('full', 'QuotaExceededError')
      return set.call(this, key, value)
    }
  })
  await tap(sheet(b), '开启位置共享')
  await publish(b, 'stop', () => post(b, 'start', '确认并共享'))
  await mine(b)
    .getByText(/无法保存本次授权/)
    .waitFor()
  await other(a).getByText('暂时没有可查看的位置').waitFor()
  assert.deepEqual(errors, [])
  console.log('存储空间耗尽时仍能自动撤回通过')
} finally {
  await close()
}
