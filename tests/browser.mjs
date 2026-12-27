import { chromium, webkit } from 'playwright-core'
import { makeServer } from '../server/index.mjs'
import { mkdir } from 'node:fs/promises'
export async function setup(opts = {}) {
  await mkdir('test-output', { recursive: true })
  const server = makeServer({
    dist: process.env.HEARTNEST_TEST_DIST,
    trialKey: opts.trialKey,
    env: { DB_PATH: ':memory:', ...opts.env },
    request: opts.request,
  })
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
  const url = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  })
  const secondary = opts.withWebkit ? await webkit.launch({ headless: true }) : undefined
  const errors = []
  async function page(width = 390, height = 844, dpr = 1, onWebkit = false) {
    const target = await (onWebkit && secondary ? secondary : browser).newPage({
      // Route-based failure tests need direct network requests on WebKit.
      serviceWorkers: opts.serviceWorkers ?? 'allow',
      viewport: { width, height },
      isMobile: width < 800,
      hasTouch: width < 800,
      deviceScaleFactor: dpr,
      locale: 'zh-CN',
    })
    target.on('pageerror', (e) => {
      errors.push(e)
      console.error(e)
    })
    target.setDefaultTimeout(6500)
    await target.goto(url)
    await target.locator('.banner').waitFor()
    return target
  }
  const close = async () => {
    await secondary?.close()
    await browser.close()
    server.closeAllConnections()
    server.close()
  }
  return { page, close, errors, browser }
}
