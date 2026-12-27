import { spawn } from 'node:child_process'
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { once } from 'node:events'

test(
  '扫码演示器以独立内存数据库启动，不读取模型配置',
  { timeout: 10000, skip: !existsSync('dist/index.html') },
  async (t) => {
    const processHandle = spawn(process.execPath, ['scripts/phone.mjs'], {
      env: {
        ...process.env,
        PHONE_HOST: '127.0.0.1',
        AI_MODEL: 'test',
        AI_API_KEY: 'fixture',
        AI_BASE_URL: 'https://model.invalid',
      },
    })
    const exit = once(processHandle, 'exit')
    t.after(async () => {
      processHandle.kill()
      await exit
    })
    let output = ''
    for await (const chunk of processHandle.stdout) {
      output += chunk.toString()
      const link = output.match(/http:\/\/127\.0\.0\.1:\d+\/trial#try=([0-9a-f]{32})/)
      if (!link) continue
      const url = new URL(link[0]).origin
      const create = (key) =>
        fetch(url + '/api/create', {
          method: 'POST',
          headers: { 'X-Heartnest-Trial': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: '本地试用' }),
        })
      assert.equal((await create('invalid')).status, 403)
      assert.equal((await create(link[1])).status, 200)
      assert.deepEqual(await fetch(url + '/api/status').then((r) => r.json()), { ok: true, ai: false })
      assert.equal((await fetch(url)).status, 200)
      assert.equal((await fetch(url + '/third-party.txt')).status, 200)
      return
    }
    assert.fail('未能读取扫码演示服务地址')
  },
)
