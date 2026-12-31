// The mock phone never requests a real fix. Use local in-memory image responses
// for every tile so the test neither queries nor depends on a public map server.
import assert from 'node:assert/strict'
import { pair, setup } from './browser.mjs'

const withWebkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit, serviceWorkers: 'block' })
const tile = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFAAH/VscvDQAAAABJRU5ErkJggg==',
  'base64',
)
const tap = (p, name) => p.getByRole('button', { name, exact: true }).tap()
try {
  const p = await page(withWebkit ? 390 : 320, withWebkit ? 844 : 568, 1, withWebkit)
  const sheet = p.getByRole('dialog')
  const input = sheet.getByLabel('地点名称')
  const noPlace = () => input.waitFor({ state: 'detached' })
  let tiles = 0
  await p.route('https://tile.openstreetmap.org/**', (route) => {
    tiles++
    return route.fulfill({ contentType: 'image/png', body: tile })
  })
  await p.addInitScript(() => {
    const mock = (window.mock = { calls: 0, mode: 'deny' })
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition(success, fail) {
          mock.calls++
          const release = () =>
            success({
              coords: { latitude: 30.123456, longitude: 120.438754, accuracy: 15 },
              timestamp: Date.now(),
            })
          if (mock.mode === 'deny') fail({ code: 1 })
          if (mock.mode === 'ok') release()
          if (mock.mode === 'hold') mock.release = release
        },
      },
    })
  })
  const requests = []
  p.on('request', (r) => {
    if (r.method() === 'POST') requests.push(r.url())
  })
  await p.reload()
  await p.locator('.banner').waitFor()
  await tap(p.getByRole('navigation'), '相册')
  await tap(p, '添加照片')
  await tap(sheet, '试用样片')
  await sheet.locator('textarea').fill('临时地点测试')
  await sheet.getByLabel('小屋动作').selectOption('walk')
  await tap(sheet, '添加地点')
  await noPlace()
  assert.equal(await p.evaluate(() => window.mock.calls), 0)
  await tap(sheet, '使用当前位置')
  await sheet.getByText(/未获得定位权限/).waitFor()
  await noPlace()
  assert.ok(await sheet.getByRole('button', { name: '存入相册', exact: true }).isEnabled())
  assert.equal(tiles, 0)
  await tap(sheet, '地图选点')
  await sheet.locator('.leaflet-tile-loaded').first().waitFor()
  await tap(sheet, '放大地图')
  const surface = sheet.getByLabel('可缩放街道地图')
  const bounds = await surface.boundingBox()
  await surface.tap({ position: { x: 60, y: 100 } })
  await tap(sheet, '选定这里')
  await input.waitFor()
  // A partially visible map must not scroll between touch and click.
  // World size at zoom 4 is 4096 px, initial centre is 33 N, 105 E.
  const picked = await sheet
    .locator('.photo-place-form small')
    .filter({ hasText: /^[-\d.]+, / })
    .innerText()
  const [lat, lon] = picked.split(', ').map(Number)
  const size = 256 * 2 ** 4
  const mercator = Math.asinh(Math.tan((33 * Math.PI) / 180))
  const wantedLat =
    (Math.atan(Math.sinh(mercator + ((bounds.height / 2 - 100) * 2 * Math.PI) / size)) * 180) / Math.PI
  assert.ok(Math.abs(lat - wantedLat) < 0.25, '选点纬度应与触摸位置一致 ' + picked)
  assert.ok(Math.abs(lon - (105 + ((60 - bounds.width / 2) * 360) / size)) < 0.25)
  assert.ok(tiles > 0)
  assert.equal(await p.evaluate(() => window.mock.calls), 1, '手动选点不触发 GPS')
  await tap(sheet, '移除地点')
  await tap(sheet, '添加地点')
  console.log('打卡仅主动授权、拒绝后仍可保存和手动地图选点通过')

  await p.evaluate(() => {
    window.mock.mode = 'hold'
  })
  await tap(sheet, '使用当前位置')
  await tap(sheet, '取消查询')
  await p.evaluate(() => window.mock.release())
  await noPlace()
  await tap(sheet, '使用当前位置')
  await tap(sheet, '关闭')
  await p.evaluate(() => window.mock.release())
  await tap(p, '添加照片')
  await tap(sheet, '添加地点')
  await noPlace()
  await p.evaluate(() => (window.mock.mode = 'ok'))
  await tap(sheet, '使用当前位置')
  await input.fill('散步地点')
  await sheet.locator('[data-cache="saved"]').waitFor()
  assert.ok(await sheet.evaluate((s) => s.scrollWidth <= s.clientWidth + 1))
  await tap(sheet, '关闭')
  await tap(p, '添加照片')
  await input.waitFor()
  assert.equal(await input.inputValue(), '散步地点')
  await tap(sheet, '试用样片')
  await sheet.getByText(/更换照片后已移除/).waitFor()
  await noPlace()
  await tap(sheet, '使用当前位置')
  await input.waitFor()
  await tap(sheet, '移除地点')
  await noPlace()
  await tap(sheet, '存入相册')
  await sheet.waitFor({ state: 'hidden' })
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log('地点查询取消、关窗丢弃迟到回调、恢复本机草稿、换图清除地点和移除后保存通过')

  const b = await page(390, 844, 1, withWebkit)
  await b.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: tile }),
  )
  await pair(p, '青柠')
  await pair(b, '橙子', await sheet.locator('code').innerText())
  await sheet.getByText('青柠 和 橙子 已配对').waitFor()
  await tap(sheet, '关闭')
  const other = b.getByRole('dialog')
  await other.waitFor({ state: 'hidden' })
  for (const device of [p, b]) await tap(device.getByRole('navigation'), '相册')
  await tap(b, '地点')
  await tap(p, '添加照片')
  await tap(sheet, '试用样片')
  await sheet.locator('textarea').fill('花园一角')
  await sheet.getByLabel('小屋动作').selectOption('walk')
  await tap(sheet, '添加地点')
  await tap(sheet, '使用当前位置')
  await input.fill('测试花园')
  await tap(sheet, '存入相册')
  await sheet.waitFor({ state: 'hidden' })
  await b.getByRole('heading', { name: '测试花园' }).first().waitFor({ timeout: 12000 })
  await tap(b, '查看地图 · 测试花园')
  await other.locator('.leaflet-tile-loaded').first().waitFor()
  await p.locator('.grid button').filter({ hasText: '花园一角' }).tap()
  await tap(sheet, '编辑')
  await tap(sheet, '移除地点')
  await tap(sheet, '存入相册')
  await other.getByText('这个打卡地点已移除。').waitFor({ timeout: 12000 })
  assert.equal(await other.locator('.leaflet-container').count(), 0)
  await tap(other, '关闭')
  await b.getByText('未添加地点', { exact: true }).waitFor()
  assert.equal(await b.locator('.grid button').count(), 1)
  assert.equal(
    requests.some((url) => new URL(url).pathname === '/api/location'),
    false,
  )
  assert.deepEqual(errors, [])
  console.log('双端打卡同步、编辑移除后对端收起地图并保留照片、未开启临时位置共享通过')
} finally {
  await close()
}
