import type { Sky } from './windowView.ts'

export type WeatherCity = { title: string; latitude: number; longitude: number }

// Open-Meteo WMO codes, reduced to the five weather-driven window scenes.
// A sunset is a personal choice, not a weather forecast.
export function weatherSky(code: unknown, day: unknown): Sky | undefined {
  if (typeof code !== 'number' || (day !== 0 && day !== 1)) return
  if (code === 0 || code === 1) return day ? 'sun' : 'moon'
  if ([2, 3, 45, 48].includes(code)) return 'cloud'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow'
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99].includes(code)) return 'rain'
}

async function load(url: URL, signal: AbortSignal, request: typeof fetch) {
  if (signal.aborted) throw new DOMException('已取消查询', 'AbortError')
  const controller = new AbortController()
  const stop = () => controller.abort()
  signal.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(stop, 8000)
  try {
    const response = await request(url, {
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
    if (!response.ok) throw Error()
    const body = await response.json()
    if (controller.signal.aborted) throw Error()
    return body
  } catch {
    if (signal.aborted) throw new DOMException('已取消查询', 'AbortError')
    throw Error(
      controller.signal.aborted ? '查询超时，可手动选天空。' : '暂时无法查询，请稍后重试或手动选天空。',
    )
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}

function coordinate(value: unknown, limit: number) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit
    ? Math.round(value * 10) / 10
    : undefined
}

function label(value: unknown) {
  return typeof value === 'string' && value.length <= 80 && !/[\x00-\x1f\x7f]/.test(value)
    ? value.trim()
    : ''
}

export async function findWeatherCities(city: string, signal: AbortSignal, request = fetch) {
  const name = label(city)
  if ([...name].length < 2 || name.length > 24) throw Error('请输入 2 至 24 个字的城市名。')
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.search = new URLSearchParams({ name, count: '3', language: 'zh' }).toString()
  const body = await load(url, signal, request)
  if (!Array.isArray(body?.results)) return []
  const matches = new Map<string, WeatherCity | null>()
  for (const row of body.results.slice(0, 3)) {
    const latitude = coordinate(row?.latitude, 90)
    const longitude = coordinate(row?.longitude, 180)
    if (!label(row?.name) || latitude === undefined || longitude === undefined) continue
    const parts = [row.name, row.admin2, row.admin1, row.country].map(label).filter(Boolean)
    const title = [...new Set(parts)].join(' · ')
    const previous = matches.get(title)
    // Two places the user cannot distinguish by name must not choose for them.
    if (previous === undefined) matches.set(title, { title, latitude, longitude })
    else if (previous?.latitude !== latitude || previous.longitude !== longitude) matches.set(title, null)
  }
  return [...matches.values()].filter((city): city is WeatherCity => city !== null)
}

export async function readWindowWeather(city: WeatherCity, signal: AbortSignal, request = fetch) {
  // Only a rounded city centre is sent, never a device fix or photo location.
  const latitude = coordinate(city.latitude, 90)
  const longitude = coordinate(city.longitude, 180)
  if (latitude === undefined || longitude === undefined) throw Error('请重新选择城市。')
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'weather_code,is_day',
  }).toString()
  const { current } = (await load(url, signal, request)) ?? {}
  const sky = weatherSky(current?.weather_code, current?.is_day)
  if (!sky) throw Error('暂无可用的天气数据，可手动选天空。')
  return sky
}
