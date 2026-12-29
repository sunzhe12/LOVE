import test from 'node:test'
import assert from 'node:assert/strict'
import { streetAddress } from './address.mjs'

const fix = { latitude: 30.1234567, longitude: 120.1234567, version: 'test-version' }
const snapshot = { version: fix.version }

test('地址解析只发送地图所需字段，不发送共享版本、成员、空间或令牌', async () => {
  let called = false
  const address = await streetAddress(' test-key ', fix, snapshot, async (url, init) => {
    called = { url, init }
    return Response.json({ status: 0, result: { address: '  示例市\n测试路 20 号 ' } })
  })
  const url = new URL(called.url)
  assert.equal(url.origin + url.pathname, 'https://apis.map.qq.com/ws/geocoder/v1/')
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    location: '30.123457,120.123457',
    key: 'test-key',
    coord_type: '1',
    get_poi: '0',
    output: 'json',
  })
  assert.equal(called.init.headers, undefined)
  assert.equal(called.init.redirect, 'error')
  assert.equal(called.init.cache, 'no-store')
  assert.ok(called.init.signal)
  assert.equal(address, '示例市 测试路 20 号')
})

test('没有地图配置、无效坐标、额外参数和已撤回的共享不能调用外部服务', async () => {
  let count = 0
  for (const [key, body, status] of [
    ['', fix, 503],
    ['test', { ...fix, latitude: 91 }, 400],
    ['test', { ...fix, memberId: 'other' }, 400],
    ['test', { ...fix, version: 'expired' }, 409],
  ]) {
    await assert.rejects(
      streetAddress(key, body, snapshot, async () => {
        count++
      }),
      { status },
    )
  }
  assert.equal(count, 0)
})

test('地图失败时只保留坐标，无地址、错误详情或密钥回传', async () => {
  for (const lookup of [
    async () => Response.json({ status: 1, result: { address: 'ignore' } }),
    async () => new Response('no results', { status: 429 }),
    async () => new Response('not json'),
    async () => {
      throw new Error('test-key')
    },
  ])
    assert.equal(await streetAddress('test-key', fix, snapshot, lookup), '')
})
