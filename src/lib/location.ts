import { meters } from './footprints'
import { Capacitor } from '@capacitor/core'
import { locateDevice, deviceAddress } from './deviceLocation'
export type Fix = { latitude: number; longitude: number; accuracy: number; capturedAt: number }
export type Point = Omit<Fix, 'capturedAt'> & { address: string; updatedAt: number; expiresAt: number }
export type ShareMode = 'manual' | 'auto'
export type LocationSnapshot = {
  mode: ShareMode
  legacy: boolean
  mineUpdatedAt: number
  serverNow: number
  serial: number
  revision: number
  version: string
  activeUntil: number
  geocoder: boolean
  mineRef: string | null
  otherRef: string | null
  otherExpiresAt: number
  // Only the explicit location endpoint returns point data.
  mine?: Point | null
  other?: Point | null
}
export type Duration = 15 | 60 | 480
export const native = Capacitor.isNativePlatform()
export const preciseRange = 100

export function secureLocation(base: string) {
  if (!native && !window.isSecureContext) return false
  try {
    const url = new URL(base || window.location.origin)
    return (
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    )
  } catch {
    return false
  }
}

function denied() {
  return Object.assign(Error('未获得定位权限，请允许使用应用时定位。'), { code: 'denied' })
}
export async function locate(interactive: boolean): Promise<Fix> {
  if (native) return locateDevice(interactive)
  if (!navigator.geolocation) throw Error('当前浏览器不支持定位，请使用系统浏览器。')
  if (!interactive) {
    // Entering the panel with active sharing must not prompt for a new grant.
    let permission
    try {
      permission = await navigator.permissions?.query({ name: 'geolocation' })
    } catch {
      /* Manual refresh remains available. */
    }
    if (permission?.state === 'denied') throw denied()
    if (permission?.state !== 'granted') throw Error('当前浏览器需要手动更新位置，请点「刷新并同步」。')
  }
  if (document.hidden) throw Error('请回到应用前台后再定位。')
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        resolve({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          capturedAt: timestamp,
        })
      },
      (error) =>
        reject(
          error.code === 1
            ? denied()
            : Error(
                error.code === 3
                  ? '定位超时，请到信号更好的地方重试。'
                  : '无法定位，请检查系统定位服务后重试。',
              ),
        ),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    )
  })
}

export function validFix(point: Fix) {
  const { latitude, longitude, accuracy, capturedAt } = point
  return (
    [latitude, longitude, accuracy, capturedAt].every(Number.isFinite) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180 &&
    accuracy >= 0 &&
    accuracy <= 100000 &&
    Math.abs(Date.now() - capturedAt) < 45000
  )
}
export const localAddress = async (fix: Fix) =>
  native && fix.accuracy <= preciseRange
    ? (await deviceAddress(fix.latitude, fix.longitude)).slice(0, 300)
    : ''

export function distanceHint(a: Point, b: Point) {
  const m = meters(a, b)
  if (m <= a.accuracy + b.accuracy) return '定位范围重叠'
  return m >= 1000
    ? '相距约 ' + (m / 1000).toFixed(m >= 100000 ? 0 : 1) + ' 公里'
    : '相距约 ' + Math.max(10, Math.round(m / 10) * 10) + ' 米'
}
