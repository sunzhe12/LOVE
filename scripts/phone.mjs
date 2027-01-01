// A deliberately disposable demo on one private network interface. No access
// to the normal server database, .env, model account or existing pairings.
import { networkInterfaces } from 'node:os'
import { existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { makeServer } from '../server/index.mjs'
if (!existsSync('dist/index.html')) throw Error('请先执行 npm run build')
const addresses = Object.entries(networkInterfaces()).flatMap(([name, interfaces]) =>
  (interfaces || [])
    .filter(
      (a) =>
        a.family === 'IPv4' &&
        !a.internal &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
    )
    .map((a) => ({ name, host: a.address })),
)
const selection = process.env.PHONE_HOST
const preferred = addresses.find((a) => /^en0$|^wlan0$|wi-?fi/i.test(a.name)) || addresses[0]
const host =
  selection === '127.0.0.1'
    ? selection
    : (selection ? addresses.find((a) => a.host === selection) : preferred)?.host
if (!host)
  throw Error('未找到可用的私有局域网地址，请连接家庭 Wi-Fi，或用 PHONE_HOST 指定本机的私网 IPv4 地址。')
if (!existsSync('dist/qr.mjs')) throw Error('缺少配对组件，请先执行 npm run build')
const { inviteArt } = await import('../dist/qr.mjs')
const trialKey = randomBytes(16).toString('hex')
const server = makeServer({ trialKey, env: { DB_PATH: ':memory:', MAX_ROOMS: '4', ROOM_MIB: '32' } })
const expires = new Date(Date.now() + 4 * 3600000).toLocaleString('zh-CN', { hour12: false })
server.listen(0, host, () => {
  const url = 'http://' + host + ':' + server.address().port + '/trial#try=' + trialKey
  const { svg, terminal } = inviteArt(url)
  console.log('恋屿 · V0.2.10   让第一台手机扫下方二维码。仅限同一可信 Wi-Fi，HTTP 明文，请使用示例照片。')
  console.log(terminal)
  console.log(url)
  console.log('第二台手机扫第一台屏幕上的邀请二维码。请保持电脑唤醒，按 Ctrl+C 结束。')
  console.log('测试服务将在 ' + expires + ' 自动关闭，服务结束时双人数据清空。')
  if (host !== '127.0.0.1') {
    const dir = resolve('test-output/双机体验', process.argv.includes('--new-card') ? 'V0.2.10' : '')
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const page = dir + '/手机扫码.html'
    writeFileSync(dir + '/入口.svg', svg, { mode: 0o600 })
    writeFileSync(
      page,
      '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>恋屿 · 双手机体验</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;color:#1c1c1e;background:#faf9f6;font:16px/1.7 -apple-system,BlinkMacSystemFont,sans-serif}main{width:min(92%,690px);padding:28px;border-radius:28px;background:white;text-align:center;box-shadow:0 10px 48px #19120b10}h1{font-size:25px;margin:10px 0}p{margin:4px}small{font-size:13px;color:#676563}b{color:#634a34}svg{width:min(95%,320px);height:auto;display:block;margin:auto}code{font-size:12px;overflow-wrap:anywhere;user-select:all}details{margin:10px}summary{cursor:pointer}</style><main><b>恋屿　·　双手机体验</b><h1>第一台手机扫这里</h1><p>电脑和两部手机连同一个可信 Wi-Fi</p>' +
        svg +
        '<p>取个昵称，点「创建体验空间」。</p><p><b>第二台手机扫第一台手机的邀请二维码。</b></p><details><summary>无法扫码？查看第一台手机的地址</summary><code>' +
        url +
        '</code></details><small>请保持电脑唤醒。' +
        expires +
        ' 到期，或按 Control+C 结束。<br>临时 HTTP 服务，传输未加密。只用示例数据，结束时清空服务端记录。</small></main></html>',
      { mode: 0o600 },
    )
    console.log('配对卡片已保存在 ' + page)
    if (process.argv.includes('--show') && process.platform === 'darwin')
      spawn('/usr/bin/open', [page], { stdio: 'ignore' }).on('error', () =>
        console.log('请手动打开配对卡片'),
      )
  }
})
function close() {
  server.close()
  server.closeAllConnections()
}
setTimeout(close, 4 * 3600000).unref()
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, close)
