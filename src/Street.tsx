import { useLayoutEffect, useState } from 'react'
import { circle, divIcon, map as leafletMap, marker, type Map as LeafletMap } from 'leaflet'
import { LocateFixed, MapPin, Minus, Plus } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import MapTiles from './MapTiles'

type Place = { latitude: number; longitude: number; accuracy?: number }
type PickPoint = (lat: number, lon: number) => void
const format = (n: number) => Math.round(n * 1e6) / 1e6
export default function Street({ point, onPick }: { point?: Place; onPick?: PickPoint }) {
  const [host, mount] = useState<HTMLDivElement | null>(null)
  const [view, setView] = useState<LeafletMap | null>(null)
  const [loaded, available] = useState(false)
  const [ready, enable] = useState(false)
  const picking = !!onPick
  const latitude = point?.latitude ?? 33
  const longitude = point?.longitude ?? 105
  const accuracy = point?.accuracy || 0
  const startZoom = point
    ? Math.min(16, Math.max(6, Math.floor(Math.log2(11000000 / Math.max(1, accuracy)))))
    : 3
  const polar = Math.abs(latitude) > 85.0511
  useLayoutEffect(() => {
    if (!host || polar) return
    const map = leafletMap(host, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 2,
      maxZoom: 19,
      zoomAnimation: false,
      worldCopyJump: true,
      scrollWheelZoom: !picking,
      doubleClickZoom: !picking,
    }).setView([latitude, longitude], startZoom)
    setView(map)
    enable(false)
    if (picking) {
      map.on('click', (e) => {
        map.panTo(e.latlng, { animate: false })
        enable(true)
      })
      map.on('dragend', () => enable(true))
    } else {
      if (accuracy > 0)
        circle([latitude, longitude], {
          radius: accuracy,
          color: '#116659',
          weight: 1,
          fillOpacity: 0.13,
          interactive: false,
        }).addTo(map)
      marker([latitude, longitude], {
        interactive: false,
        keyboard: false,
        icon: divIcon({ className: 'street-dot', iconSize: [22, 22] }),
      }).addTo(map)
    }
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    observer.observe(host)
    return () => {
      observer.disconnect()
      map.remove()
      setView(null)
    }
  }, [host, latitude, longitude, accuracy, picking, polar, startZoom])

  if (polar) return <small>该地点超出街道地图的极区范围。可在足迹地球上查看打卡。</small>
  return (
    <div className={'street-wrap' + (onPick ? ' picking' : '')}>
      <div className="street-frame">
        {view && <MapTiles view={view} onReady={available} />}
        <div ref={mount} aria-label="可缩放街道地图" className="street-surface" />
        {picking && <MapPin className="street-cross" aria-hidden />}
        <div className="street-tools">
          <button type="button" aria-label="放大地图" onClick={() => view?.zoomIn()}>
            <Plus />
          </button>
          <button type="button" aria-label="缩小地图" onClick={() => view?.zoomOut()}>
            <Minus />
          </button>
          {point && (
            <button
              type="button"
              aria-label="回到标记点"
              onClick={() => {
                view?.setView([latitude, longitude], startZoom)
                enable(false)
              }}
            >
              <LocateFixed />
            </button>
          )}
        </div>
      </div>
      {onPick ? (
        <div className="street-pick">
          <small>双指缩放，拖动或轻点地图对准图钉。</small>
          <button
            type="button"
            className="primary"
            disabled={!ready || !loaded}
            onClick={() => {
              const latlng = view?.getCenter().wrap()
              if (latlng) onPick(format(latlng.lat), format(latlng.lng))
            }}
          >
            选定这里
          </button>
        </div>
      ) : (
        <small className="street-hint">双指缩放，拖动查看周边</small>
      )}
    </div>
  )
}
