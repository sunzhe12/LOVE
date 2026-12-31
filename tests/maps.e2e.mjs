// No location is read and no public tiles are requested. Test the actual
// MapLibre worker/canvas against a tiny local style, and force WebGL loss.
import assert from 'node:assert/strict'
import { setup } from './browser.mjs'
const webkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit: webkit, serviceWorkers: 'block' })
const style = {
  version: 8,
  sources: {},
  layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#bfd7cf' } }],
}
const retry = '地图未加载完整，点此重试'
try {
  const p = await page(320, 568, 1, webkit)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const tap = (name) => btn(name).tap()
  const phase = (source, state) =>
    p.locator('.map-sources[data-map="' + source + '"][data-phase="' + state + '"]').waitFor()
  const requests = []
  let vector = 0,
    bad = true,
    stylesFail = false
  await p.route('https://tile.openstreetmap.org/**', async (route) => {
    requests.push(new URL(route.request().url()).pathname)
    return bad ? route.abort() : route.fulfill({ path: 'public/app-192.png', contentType: 'image/png' })
  })
  await p.route('https://tiles.openfreemap.org/**', async (route) => {
    vector++
    assert.equal(route.request().url(), 'https://tiles.openfreemap.org/styles/liberty')
    return stylesFail
      ? route.abort()
      : route.fulfill({ json: style, headers: { 'access-control-allow-origin': '*' } })
  })
  await tap('相册')
  await tap('添加照片')
  await tap('试用样片')
  await tap('添加地点')
  assert.equal(requests.length + vector, 0)
  await tap('地图选点')
  await phase('osm', 'error')
  assert.ok(requests.length)
  assert.equal(vector, 0, '只访问所选图源')
  await p
    .locator('.street-frame')
    .screenshot({ path: 'test-output/maps-error-' + (webkit ? 'webkit' : 'chrome') + '.png' })
  bad = false
  await tap(retry)
  await phase('osm', 'ready')
  await tap('放大地图')
  await phase('osm', 'ready')
  const map = p.getByLabel('可缩放街道地图')
  await map.tap({ position: { x: 53, y: 55 } })
  await phase('osm', 'ready')
  assert.ok(await btn('选定这里').isEnabled())
  const zoom = requests.at(-1).split('/')[1]
  assert.equal(zoom, '4')
  await tap('切换底图')
  await p
    .getByRole('group', { name: '选择地图服务' })
    .getByRole('button', { name: /OpenFreeMap/ })
    .tap()
  const supported = await p.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
  if (!webkit || supported) {
    await phase('vector', 'ready')
    assert.equal(vector, 1)
    await p.locator('.map-vector canvas').waitFor()
    assert.ok(await btn('选定这里').isEnabled(), '切换后保留选点')
    assert.equal(await p.locator('.map-credit a').count(), 3)
    await tap('收起地图')
    stylesFail = true
    await tap('地图选点')
    await phase('vector', 'error')
    assert.ok(vector >= 2, '图源选择跨地图保留')
    await map.tap({ position: { x: 53, y: 55 } })
    assert.ok(await btn('选定这里').isDisabled())
    stylesFail = false
    await tap(retry)
    await phase('vector', 'ready')
    await tap('放大地图')
    await phase('vector', 'ready')
    await tap('切换底图')
    await p
      .getByRole('group', { name: '选择地图服务' })
      .getByRole('button', { name: /OpenStreetMap/ })
      .tap()
  } else {
    await phase('vector', 'unsupported')
    await tap('切换到 OpenStreetMap')
  }
  await phase('osm', 'ready')
  assert.equal(requests.at(-1).split('/')[1], zoom, '切换后保持缩放级别')
  await tap('选定这里')
  await p.getByLabel('地点名称').waitFor()
  const coord = await p
    .locator('.photo-place-form small')
    .filter({ hasText: /^[-\d.]+, / })
    .innerText()
  const [lat, lng] = coord.split(', ').map(Number)
  assert.ok(lat > 34 && lng < 103, '切换和重试后保留移动过的图钉 ' + coord)
  console.log('图层按需切换、选点、缩放与失败重试通过')
  await tap('关闭')
  await p.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.startsWith('webgl')) return null
      return original.call(this, type, ...args)
    }
    localStorage.setItem('heartnest-map-style', 'vector')
  })
  await tap('地点')
  await tap('查看地图 · 上海 · 武康路')
  await phase('vector', 'unsupported')
  await p.getByText('设备暂不支持矢量地图').waitFor()
  bad = true
  await tap('切换到 OpenStreetMap')
  await phase('osm', 'error')
  await p.context().setOffline(true)
  await p.getByText('已离线', { exact: true }).first().waitFor()
  bad = false
  await p.context().setOffline(false)
  await phase('osm', 'ready')
  assert.equal(await p.locator('.street-dot').count(), 1)
  await tap('关闭')
  assert.deepEqual(errors, [])
  console.log('不支持 WebGL 时切回标准图、离线提示与联网恢复通过')
} finally {
  await close()
}
