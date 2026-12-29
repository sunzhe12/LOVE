import type { Photo } from './life.ts'
import type { PhotoPlace } from './model.ts'

export type Destination = { id: string; point: PhotoPlace; photos: Photo[] }
const rad = Math.PI / 180
type Coordinates = Pick<PhotoPlace, 'latitude' | 'longitude'>
export function meters(a: Coordinates, b: Coordinates) {
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

// The latest photo represents a pin. Repeated visits to the same named site
// share a group, but identically named places in distant cities stay separate.
export function destinations(photos: Photo[]) {
  const places: Destination[] = []
  const unplaced: Photo[] = []
  const byName = new Map<string, Destination[]>()
  for (const photo of photos) {
    const point = photo.data.place
    if (!point) {
      unplaced.push(photo)
      continue
    }
    const unnamed = /^\d+\.\d{3}°[NS] · \d+\.\d{3}°[EW]$/.test(point.name)
    const key = unnamed ? '' : point.name.replace(/\s+/g, '').toLowerCase()
    const candidates = byName.get(key) ?? []
    const existing = candidates.find((site) => meters(point, site.point) < (unnamed ? 120 : 1500))
    if (existing) existing.photos.push(photo)
    else {
      const site = { id: photo.id, point, photos: [photo] }
      candidates.push(site)
      byName.set(key, candidates)
      places.push(site)
    }
  }
  return { places, unplaced }
}

export type Center = { lat: number; lon: number }
export function project(point: PhotoPlace, center: Center) {
  const d = (point.longitude - center.lon) * rad
  const p = point.latitude * rad
  const a = center.lat * rad
  const front = Math.cos(p) * Math.cos(d)
  return {
    x: Math.cos(p) * Math.sin(d),
    y: front * Math.sin(a) - Math.sin(p) * Math.cos(a),
    z: front * Math.cos(a) + Math.sin(p) * Math.sin(a),
  }
}
