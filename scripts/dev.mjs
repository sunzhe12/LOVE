import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'
const port = process.env.PORT
// Only the API child may load the credentials in server/.env.
if (!port && existsSync('server/.env')) {
  const { readFileSync } = await import('node:fs')
  const { parseEnv } = await import('node:util')
  process.env.PORT = parseEnv(readFileSync('server/.env', 'utf8')).PORT || '8787'
}
const api = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit' })
const web = await createServer()
api.on('exit', async (code) => {
  await web.close()
  process.exit(code || 0)
})
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => api.kill())
process.on('exit', () => api.kill())
await web.listen()
web.printUrls()
