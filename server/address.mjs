import { checkCoordinates } from './location.mjs'
import { ApiError, keys } from './validation.mjs'

// Only called after a separate opt-in. Never log the URL: it includes both the
// service key and the coordinates. No member or room identifiers leave this server.
export async function streetAddress(key, body, snapshot, request) {
  keys(body, ['latitude', 'longitude', 'version'])
  checkCoordinates(body)
  if (!key?.trim()) throw new ApiError(503, 'NO_GEOCODER', '尚未配置地址解析')
  if (body.version !== snapshot.version) throw new ApiError(409, 'CONFLICT', '位置共享已变化')
  const url = new URL('https://apis.map.qq.com/ws/geocoder/v1/')
  url.search = new URLSearchParams({
    key: key.trim(),
    location: body.latitude.toFixed(6) + ',' + body.longitude.toFixed(6),
    coord_type: '1',
    get_poi: '0',
    output: 'json',
  }).toString()
  try {
    const response = await request(url.href, {
      redirect: 'error',
      signal: AbortSignal.timeout(4500),
      cache: 'no-store',
    })
    if (!response.ok) return ''
    const data = await response.json()
    if (data?.status !== 0) return ''
    const text = data.result?.address || data.result?.formatted_addresses?.recommend
    return typeof text === 'string'
      ? text
          .replace(/[\u0000-\u001f\u007f]/g, ' ')
          .trim()
          .slice(0, 300)
      : ''
  } catch {
    // A temporary provider failure must not block sharing a valid fix.
    return ''
  }
}
