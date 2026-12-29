import { lazy, Suspense } from 'react'
import { MapPinned, Maximize2 } from 'lucide-react'
import type { PhotoPlace } from './lib/model'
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

// Resolve the photo on each render so removing a place clears an open map.
export function PlaceMap({ label, photoId }: { label: string; photoId: string }) {
  const { open } = useApp()
  return (
    <button
      type="button"
      className="street-link"
      aria-label={'查看地图 · ' + label}
      onClick={() => open('map', { id: photoId })}
    >
      <span className="street-symbol">
        <MapPinned />
      </span>
      <span>
        <b>{label}</b>
        <small>向 OpenStreetMap 请求此区域的地图</small>
      </span>
      <Maximize2 />
    </button>
  )
}

export function MapPanel({ id }: Screen) {
  const { photos } = useApp()
  const photo = photos.find((p) => p.id === id)
  const point = photo?.data.place
  if (!point)
    return (
      <p className="street-progress" role="status">
        这个打卡地点已移除。
      </p>
    )
  return (
    <div className="street-sheet">
      <div>
        <h3>{point.name}</h3>
        <small>
          {photo?.data.date}
          {point.accuracy !== undefined && ' · 精度约 ' + Math.max(1, Math.ceil(point.accuracy)) + ' 米'}
        </small>
      </div>
      <Suspense fallback={loading}>
        <Street point={point} />
      </Suspense>
    </div>
  )
}
