// Exercise the Capacitor contract without accessing a phone, GPS, or live tiles.
import assert from 'node:assert/strict'
import { pair, setup } from './browser.mjs'
const webkit = process.argv.includes('--webkit')
const { page, close, errors } = await setup({ withWebkit: webkit, serviceWorkers: 'block' })
const tap = (p, name) => p.getByRole('button', { name, exact: true }).tap()
const sheet = (p) => p.getByRole('dialog')
try {
  const a = await page(390, 844, 1, webkit)
  const b = await page(320, 568, 1, webkit)
  await a.clock.install()
  await a.route('https://tile.openstreetmap.org/**', (r) =>
    r.fulfill({ path: 'public/app-192.png', contentType: 'image/png' }),
  )
  const sent = []
  a.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/location')
      sent.push(r.postDataJSON().action)
  })
  await a.addInitScript(
    (platform) => {
      window.CapacitorCustomPlatform = { name: platform }
      const state = (window.simulatedDevice = {
        behavior: 'ok',
        running: false,
        stopped: false,
        starts: 0,
        stops: 0,
        locations: 0,
      })
      window.Capacitor = {
        PluginHeaders: [
          {
            name: 'HeartnestLocation',
            methods: ['locate', 'reverse', 'startAuto', 'stopAuto', 'autoStatus'].map((name) => ({
              name,
              rtype: 'promise',
            })),
          },
        ],
        async nativePromise(plugin, method, options) {
          if (plugin !== 'HeartnestLocation') throw Error('unexpected call')
          if (method === 'locate') {
            state.locations++
            return { latitude: 32.5, longitude: 105.8, accuracy: 7, capturedAt: Date.now() }
          }
          if (method === 'reverse') return { address: '测试街道' }
          if (method === 'startAuto') {
            state.starts++
            state.contract =
              options.base === location.origin &&
              !!options.version &&
              !!options.token &&
              options.remainingMs > 0 &&
              options.remainingMs <= 3600000 &&
              options.address === false
            if (state.behavior !== 'ok') throw Object.assign(Error('declined'), { code: state.behavior })
            state.running = true
            state.stopped = false
          }
          if (method === 'stopAuto') {
            state.running = false
            state.stops++
          }
          if (method === 'autoStatus') return { running: state.running, stopped: state.stopped }
        },
      }
    },
    webkit ? 'ios' : 'android',
  )
  await a.reload()
  await pair(a, '青柠')
  await pair(b, '橙子', await sheet(a).locator('code').innerText())
  await sheet(a)
    .getByText(/已配对/)
    .first()
    .waitFor()
  await tap(sheet(a), '关闭')
  await tap(a.getByRole('navigation'), '我们')
  await tap(a, '位置共享')
  const start = async () => {
    await tap(sheet(a), '开启位置共享')
    await tap(sheet(a), '每 2 分钟')
    await tap(sheet(a), '确认并共享')
  }
  const state = () => a.evaluate(() => window.simulatedDevice)
  await start()
  await sheet(a)
    .getByText(/自动更新中/)
    .waitFor()
  assert.equal((await state()).contract, true)
  await a.clock.fastForward(125000)
  await a.waitForTimeout(350)
  assert.deepEqual(sent, ['start'], '原生服务接管时不重复调度网页更新')
  assert.equal((await state()).locations, 1)
  await tap(sheet(a), '手动刷新')
  await sheet(a)
    .getByText(/打开或刷新时同步/)
    .waitFor()
  assert.equal((await state()).stops, 1)
  await tap(sheet(a), '每 2 分钟')
  await tap(sheet(a), '开启自动更新')
  await sheet(a)
    .getByText(/自动更新中/)
    .waitFor()
  await a.evaluate(() => Object.assign(window.simulatedDevice, { running: false, stopped: true }))
  await a.clock.fastForward(13000)
  await sheet(a)
    .getByText(/已从系统停止共享/)
    .waitFor()
  assert.equal(sent.at(-1), 'stop')
  console.log('模拟原生定位接管、切换模式、系统撤回、避免双重定时通过')
  await a.evaluate(() =>
    Object.assign(window.simulatedDevice, { behavior: 'notifications', stopped: false }),
  )
  await start()
  await sheet(a)
    .getByText(/仅前台自动更新/)
    .waitFor()
  await Promise.all([
    a.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === '/api/location' &&
        r.request().method() === 'POST' &&
        r.request().postDataJSON().action === 'auto' &&
        r.ok(),
    ),
    a.clock.fastForward(121000),
  ])
  await tap(sheet(a), '停止共享')
  await sheet(a).getByRole('button', { name: '开启位置共享' }).waitFor()
  await a.evaluate(() => {
    window.simulatedDevice.behavior = 'denied'
  })
  await start()
  await sheet(a)
    .getByText(/已从系统停止共享/)
    .waitFor()
  assert.deepEqual(sent.slice(-2), ['start', 'stop'])
  assert.deepEqual(errors, [])
  console.log('模拟通知被拒仅前台更新、启动期间定位权限撤销即停止通过')
} finally {
  await close()
}
