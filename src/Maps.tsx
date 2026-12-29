import { lazy, Suspense } from 'react'
import { MapPinned, Maximize2 } from 'lucide-react'
import type { PhotoPlace } from './lib/model'
import { time } from './lib/model'
import type { Point } from './lib/location'
import { useApp, type Screen } from './lib/store'
import './maps.css'

const Street = lazy(() => import('./Street'))
const loading = (
  <div className="street-progress" role="status">
    正在打开地图…
  </div>
)

export function PlacePicker({
  point,
  onPick,
}: {
  point?: PhotoPlace
  onPick: (latitude: number, longitude: number) => void
}) {
  return (
    <Suspense fallback={loading}>
      <Street point={point} onPick={onPick} />
    </Suspense>
  )
}

// Store only the source in the sheet stack. Expiry, withdrawal or a deleted
// photo must also remove the full-size map, even while it is being viewed.
export function PlaceMap({
  point,
  label,
  photoId,
}: {
  point: PhotoPlace | Point
  label: string
  photoId?: string
}) {
  const { open, sharing } = useApp()
  const mapFor = photoId ? 'photo' : point === sharing.mine ? 'mine' : 'other'
  return (
    <button
      type="button"
      className="street-link"
      aria-label={'查看地图 · ' + label}
      onClick={() => open('map', { id: photoId, mapFor })}
    >
      <span className="street-symbol">
        <MapPinned />
      </span>
      <span>
        <b>{photoId ? label : '查看街道地图'}</b>
        <small>向 OpenStreetMap 请求此区域的地图</small>
      </span>
      <Maximize2 />
    </button>
  )
}

export function MapPanel({ id, mapFor }: Screen) {
  const { photos, sharing, other } = useApp()
  const photo = photos.find((p) => p.id === id)
  const point = mapFor === 'photo' ? photo?.data.place : mapFor && sharing[mapFor]
  if (!point)
    return (
      <p className="street-progress" role="status">
        {mapFor === 'photo' ? '这个打卡地点已移除。' : '该位置已更新、撤回或过期，请返回刷新。'}
      </p>
    )
  const title =
    'name' in point
      ? point.name
      : point.address || (mapFor === 'other' ? other.name + '的位置' : '我的位置')
  return (
    <div className="street-sheet">
      <div>
        <h3>{title}</h3>
        <small>
          {'updatedAt' in point ? time(point.updatedAt) + ' 更新' : photo?.data.date}
          {point.accuracy !== undefined && ' · 精度约 ' + Math.max(1, Math.ceil(point.accuracy)) + ' 米'}
        </small>
      </div>
      <Suspense fallback={loading}>
        <Street point={point} />
      </Suspense>
    </div>
  )
}
