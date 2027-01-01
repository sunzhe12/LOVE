import assert from 'node:assert/strict'
import test from 'node:test'
import { findWeatherCities, readWindowWeather, weatherSky } from '../src/lib/windowWeather.ts'

const city = { name: '杭州', admin1: '浙江', country: '中国', latitude: 30.2741, longitude: 120.1551 }
const sample = { title: '杭州 · 浙江 · 中国', latitude: 30.3, longitude: 120.2 }
const response = (value) => async () => Response.json(value)

test('WMO 天气简化为窗景，晴夜与晴天分开，未知值不覆盖手选', () => {
  for (const code of [0, 1]) {
    assert.equal(weatherSky(code, 1), 'sun')
    assert.equal(weatherSky(code, 0), 'moon')
  }
  for (const code of [2, 3, 45, 48]) assert.equal(weatherSky(code, 1), 'cloud')
  for (const code of [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99])
    assert.equal(weatherSky(code, 0), 'rain')
  for (const code of [71, 73, 75, 77, 85, 86]) assert.equal(weatherSky(code, 0), 'snow')
  for (const code of [null, NaN, '0', undefined, 98]) assert.equal(weatherSky(code, 1), undefined)
  assert.equal(weatherSky(0, '1'), undefined)
})

test('城市查询和天气查询相互独立，仅发送所需字段，不携带登录凭据或来源页面', async () => {
  const { signal } = new AbortController()
  const calls = []
  const mock = async (url, init) => {
    calls.push({ url, init })
    return calls.length === 1
      ? Response.json({ results: [city] })
      : Response.json({ current: { weather_code: 61, is_day: 0 } })
  }
  assert.deepEqual(await findWeatherCities('  杭州&count=5  ', signal, mock), [sample])
  assert.equal(calls.length, 1)
  assert.equal(await readWindowWeather(sample, signal, mock), 'rain')
  assert.equal(calls.length, 2)
  const [search, weather] = calls.map(({ url }) => url)
  assert.equal(search.origin + search.pathname, 'https://geocoding-api.open-meteo.com/v1/search')
  assert.deepEqual(Object.fromEntries(search.searchParams), {
    name: '杭州&count=5',
    language: 'zh',
    count: '3',
  })
  assert.equal(weather.origin + weather.pathname, 'https://api.open-meteo.com/v1/forecast')
  assert.deepEqual(Object.fromEntries(weather.searchParams), {
    latitude: '30.3',
    longitude: '120.2',
    current: 'weather_code,is_day',
  })
  for (const { init } of calls) {
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'error')
    assert.equal(init.referrerPolicy, 'no-referrer')
    assert.equal(init.cache, 'no-store')
    assert.equal(init.headers, undefined)
    assert.equal(init.body, undefined)
  }
})

test('最多三个候选，跳过无效记录，不能区分的重名城市不自动匹配', async () => {
  const { signal } = new AbortController()
  const find = (results) => findWeatherCities('杭州', signal, response({ results }))
  assert.deepEqual(await find([city, city, { ...city, longitude: 300 }]), [sample])
  assert.deepEqual(await find([null, { ...city, latitude: '12' }, { ...city, name: '' }]), [])
  assert.deepEqual(await find([city, { ...city, longitude: -71 }]), [])
  const choices = await find(['甲', '乙', '丙', '丁'].map((admin1) => ({ ...city, admin1 })))
  assert.deepEqual(
    choices.map((c) => c.title),
    ['杭州 · 甲 · 中国', '杭州 · 乙 · 中国', '杭州 · 丙 · 中国'],
  )
  let count = 0
  const request = () => count++
  for (const value of ['', '杭', '甲'.repeat(25), '杭州\n地址'])
    await assert.rejects(findWeatherCities(value, signal, request), /城市名/)
  await assert.rejects(readWindowWeather({ ...sample, latitude: -91 }, signal, request), /选择城市/)
  assert.equal(count, 0)
})

test('无效天气、服务失败、超时与主动取消均不产生天空结果', async (t) => {
  const controller = new AbortController()
  const query = (mock) => readWindowWeather(sample, controller.signal, mock)
  for (const current of [null, { weather_code: 1 }, { weather_code: -1, is_day: 0 }])
    await assert.rejects(query(response({ current })), /暂无可用/)
  await assert.rejects(
    query(async () => new Response('internal', { status: 503 })),
    /暂时无法查询/,
  )

  t.mock.timers.enable({ apis: ['setTimeout'] })
  const slow = (_, { signal }) =>
    new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  const timed = query(slow)
  t.mock.timers.tick(8000)
  await assert.rejects(timed, /超时/)
  const delayed = Promise.withResolvers()
  const cancelled = query(() => delayed.promise)
  controller.abort()
  delayed.resolve(Response.json({ current: { weather_code: 0, is_day: 1 } }))
  await assert.rejects(cancelled, { name: 'AbortError' })
  await assert.rejects(query(slow), { name: 'AbortError' })
})
