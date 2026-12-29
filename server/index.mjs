import { createServer } from 'node:http'
import { createReadStream, existsSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Store } from './store.mjs'
import { LocationShares } from './location.mjs'
import { streetAddress } from './address.mjs'
import { aiConfig, writeText } from './writing.mjs'
import { ApiError, keys, KiB, memberName, MiB } from './validation.mjs'

function integer(value, fallback) {
  if (value === undefined) return fallback
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 1) throw new Error('服务配置需要正整数')
  return number
}

function respond(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function bodyOf(req, limit) {
  const contentType = req.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/json') throw new ApiError(415, 'TYPE', '请求应为 JSON')
  const large = new ApiError(413, 'TOO_LARGE', '内容过大，请压缩照片或缩短文字')
  // Drain modest overflow without buffering it. Closing the socket mid-upload
  // otherwise races the structured 413 response (notably on mobile connections).
  const drainLimit = limit + MiB
  if (Number(req.headers['content-length']) > drainLimit) throw large
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > drainLimit) throw large
    if (size <= limit) chunks.push(chunk)
  }
  if (size > limit) throw large
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString())
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {
    /* Do not reveal request details in JSON parse errors. */
  }
  throw new ApiError(400, 'BAD_JSON', '请求格式有误')
}

function cors(req, res, origins) {
  const origin = req.headers.origin
  if (!origin) return
  const dev = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin)
  const same = /^https?:\/\//.test(origin) && origin.split('//')[1] === req.headers.host
  if (!dev && !same && !origins.has(origin)) throw new ApiError(403, 'ORIGIN', '请检查服务器允许的来源')
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}

function rateLimiter() {
  const counts = new Map()
  let start = Date.now()
  return (key, limit) => {
    if (Date.now() - start >= 60000) {
      counts.clear()
      start = Date.now()
    }
    const n = (counts.get(key) ?? 0) + 1
    if (n > limit || counts.size > 10000) throw new ApiError(429, 'RATE_LIMIT', '操作太频繁，请稍后再试')
    counts.set(key, n)
  }
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
}

async function staticFile(req, res, path, dist) {
  const missing = new ApiError(404, 'NOT_FOUND', '未找到资源，请先运行 npm run build')
  if (!['GET', 'HEAD'].includes(req.method)) throw missing
  try {
    let file = decodeURIComponent(path).slice(1)
    if (file.split(/[\\/]/).some((s) => s.startsWith('.'))) throw missing
    if (!extname(file)) file = 'index.html'
    const type = types[extname(file)]
    if (!type) throw missing
    const root = await realpath(dist)
    const target = await realpath(resolve(root, file))
    if (!target.startsWith(root + sep)) throw missing
    const info = await stat(target)
    if (!info.isFile()) throw missing
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': info.size,
      'Cache-Control': file.startsWith('assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
    })
    if (req.method === 'HEAD') return res.end()
    createReadStream(target)
      .once('error', () => res.destroy())
      .pipe(res)
  } catch {
    throw missing
  }
}

const routes = new Set([
  'create',
  'join',
  'record',
  'invite',
  'profile',
  'leave',
  'ai',
  'location',
  'address',
])
export function makeServer({
  env = {},
  request = fetch,
  trialKey,
  dist = resolve(import.meta.dirname, '../dist'),
} = {}) {
  const config = aiConfig(env)
  const daily = integer(env.AI_DAILY_LIMIT, 30)
  const origins = new Set([
    'capacitor://localhost',
    ...(env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()),
  ])
  const path =
    env.DB_PATH === ':memory:'
      ? ':memory:'
      : resolve(import.meta.dirname, env.DB_PATH || 'data/heartnest.sqlite')
  const store = new Store(path, integer(env.ROOM_MIB, 256), integer(env.MAX_ROOMS, 20))
  const locations = new LocationShares(Boolean(env.TENCENT_MAP_KEY?.trim()))
  const rate = rateLimiter()

  async function handle(req, res, url) {
    cors(req, res, origins)
    if (req.method === 'OPTIONS') return respond(res, 204)
    const ip = req.socket.remoteAddress
    rate(ip, 600)
    const action = url.pathname.slice('/api/'.length)
    if (req.method === 'GET') {
      if (action === 'status') return respond(res, 200, { ok: true, ai: Boolean(config) })
      if (action === 'location') {
        const member = store.authenticate(req.headers.authorization)
        if (trialKey) throw new ApiError(403, 'TRIAL_DISABLED', '局域网体验模式不支持共享位置')
        if (!store.isPaired(member)) throw new ApiError(403, 'NOT_PAIRED', '请先完成双人配对')
        return respond(res, 200, locations.snapshot(member, url.searchParams.get('status') === '1'))
      }
      if (action === 'sync') {
        const member = store.authenticate(req.headers.authorization)
        const result = store.sync(member, url.searchParams.get('after') ?? '0')
        if (trialKey) result.photoPlaces = false
        const mode = url.searchParams.get('location')
        // Older clients explicitly ask for full points. New clients poll for status.
        if (!trialKey && result.members.length === 2 && (mode === '1' || mode === 'status'))
          result.location = locations.snapshot(member, mode === 'status')
        return respond(res, 200, result)
      }
    }
    if (req.method !== 'POST' || !routes.has(action)) throw new ApiError(404, 'NOT_FOUND', '未找到接口')
    if (action === 'create' || action === 'join') {
      rate(ip + ':' + action, action === 'create' ? 12 : 20)
      if (action === 'create' && trialKey && req.headers['x-heartnest-trial'] !== trialKey)
        throw new ApiError(403, 'TRIAL', '请用第一台手机重新扫描电脑上的体验码')
      const body = await bodyOf(req, 4 * KiB)
      keys(body, action === 'create' ? ['name'] : ['name', 'invite'])
      const name = memberName(body.name)
      return respond(res, 200, action === 'create' ? store.create(name) : store.join(name, body.invite))
    }
    // 在读大文件前验证。读取期间空间可能被另一台手机解散，读完需再验证。
    const identity = store.authenticate(req.headers.authorization)
    if (trialKey && (action === 'address' || action === 'location'))
      throw new ApiError(403, 'TRIAL_DISABLED', '局域网体验模式不支持共享位置')
    if (action === 'address') {
      rate(identity.id + ':address', 12)
      const body = await bodyOf(req, KiB)
      const member = store.authenticate(req.headers.authorization)
      if (!store.isPaired(member)) throw new ApiError(403, 'NOT_PAIRED', '请先完成双人配对')
      const address = await streetAddress(env.TENCENT_MAP_KEY, body, locations.snapshot(member), request)
      store.authenticate(req.headers.authorization)
      if (locations.snapshot(member).version !== body.version)
        throw new ApiError(409, 'CONFLICT', '位置共享已变化')
      return respond(res, 200, { address })
    }
    if (action === 'location') {
      const body = await bodyOf(req, 4 * KiB)
      const member = store.authenticate(req.headers.authorization)
      if (!store.isPaired(member)) throw new ApiError(403, 'NOT_PAIRED', '请先完成双人配对')
      // 频繁刷新达到限额时，仍允许本人立即停止共享。
      if (body.action !== 'stop') rate(member.id + ':location', 30)
      return respond(res, 200, locations.write(member, body, url.searchParams.get('status') === '1'))
    }
    rate(identity.id + ':' + action, action === 'ai' ? 5 : action === 'record' ? 150 : 12)
    const body = await bodyOf(req, action === 'record' ? 3 * MiB : 32 * KiB)
    const member = store.authenticate(req.headers.authorization)
    if (trialKey && action === 'record' && body.kind === 'photo' && body.data?.place !== undefined)
      throw new ApiError(403, 'TRIAL_DISABLED', '局域网体验模式不支持照片打卡')
    if (action === 'record') return respond(res, 200, store.save(member, body))
    if (action === 'ai') {
      const result = await writeText(config, body, () => store.chargeAI(daily), request)
      store.authenticate(req.headers.authorization)
      return respond(res, 200, result)
    }
    keys(body, action === 'profile' ? ['name', 'gender'] : [])
    if (action === 'profile')
      return respond(res, 200, store.profile(member, memberName(body.name), body.gender))
    if (action === 'invite') return respond(res, 200, store.invite(member))
    const result = store.leave(member)
    locations.clear(member.roomId)
    return respond(res, 200, result)
  }

  const server = createServer({ requestTimeout: 30000, headersTimeout: 10000 }, async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname.startsWith('/api/')) await handle(req, res, url)
      else await staticFile(req, res, url.pathname, dist)
    } catch (e) {
      if (!req.complete) {
        res.setHeader('Connection', 'close')
        req.resume()
      }
      if (e instanceof ApiError) respond(res, e.status, { code: e.code, error: e.message })
      else respond(res, 500, { code: 'SERVER', error: '服务暂时不可用' })
    }
  })
  server.once('close', () => {
    locations.close()
    store.close()
  })
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const envFile = resolve(import.meta.dirname, '.env')
  if (existsSync(envFile)) process.loadEnvFile(envFile)
  const port = integer(process.env.PORT, 8787)
  const host = process.env.HOST || '127.0.0.1'
  const server = makeServer({ env: process.env })
  server.listen(port, host, () => console.log('Heartnest API listening on http://' + host + ':' + port))
}
