import assert from 'node:assert/strict'
import { setup } from './browser.mjs'
const withWebkit = process.argv.includes('--webkit')
const engine = withWebkit ? 'webkit' : 'chrome'
const { page, close, errors } = await setup({ withWebkit, serviceWorkers: 'block' })
try {
  const p = await page(withWebkit ? 320 : 390, withWebkit ? 568 : 844, 1, withWebkit)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const tap = (name) => btn(name).tap()
  const snap = (name) => p.screenshot({ path: 'test-output/atlas-' + engine + '-' + name + '.png' })
  let tiles = 0
  await p.route('https://tile.openstreetmap.org/**', (route) => {
    tiles++
    return route.abort()
  })
  await tap('相册')
  assert.equal(await btn('时间').getAttribute('aria-pressed'), 'true')
  assert.equal(await p.locator('.grid button').count(), 6)
  await tap('地点')
  await p.waitForFunction(() => document.querySelector('.fp-globe canvas')?.width >= 300)
  await p.waitForTimeout(360)
  await snap('globe')
  assert.equal(tiles, 0, '足迹地球不访问街道地图')
  assert.equal(await p.locator('.album-group').count(), 5)
  assert.equal(await p.locator('.grid button').count(), 6)
  await p.getByText('未添加地点', { exact: true }).waitFor()
  const canvas = p.locator('.fp-globe canvas')
  const center = async () =>
    canvas.evaluate((el) =>
      el
        .getContext('2d')
        .getImageData(el.width / 2, el.height / 2, 1, 1)
        .data.toString(),
    )
  const initial = await center()
  assert.notEqual(initial, '0,0,0,0')
  const box = await canvas.boundingBox()
  await p.mouse.move(box.x + box.width * 0.24, box.y + box.height * 0.42)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * 0.74, box.y + box.height * 0.39, { steps: 6 })
  await p.mouse.up()
  await p.waitForTimeout(170)
  assert.notEqual(await center(), initial)
  await tap('放大地球')
  assert.ok(await btn('缩小地球').isEnabled())
  await tap('回到打卡点')
  await tap('下一处足迹')
  await tap('查看此处照片 · 上海 · 武康路')
  assert.equal(await p.locator('.album-group:focus .grid button').count(), 2)
  await tap('查看地图 · 上海 · 武康路')
  await p.getByText('地图未加载完整，点此重试').waitFor()
  assert.ok(tiles > 0)
  await tap('关闭')
  await p.getByLabel('搜索相册').fill('上海')
  assert.equal(await p.locator('.grid button').count(), 2)
  await p.getByLabel('搜索相册').fill('')
  await tap('场景')
  await p.evaluate(() => window.scrollTo(0, 0))
  await p.waitForTimeout(220)
  await snap('scene')
  await tap('物品墙')
  await p.getByRole('dialog').getByTestId('item-shell').tap()
  await p.getByRole('dialog', { name: '照片详情' }).getByText('厦门 · 环岛路').waitFor()
  await tap('关闭')
  await tap('去咖啡馆重温')
  await p.locator('.scene[data-place="cafe"]').waitFor()
  await tap('相册')
  assert.equal(await btn('时间').getAttribute('aria-pressed'), 'true')
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1))
  assert.deepEqual(errors, [])
  console.log(
    engine,
    '时间默认、地点聚合和未标记照片、地球交互、地图失败提示、地名筛选、场景与物品墙联动通过',
  )
} finally {
  await close()
}
