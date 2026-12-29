import { useEffect, useRef, useState } from 'react'
import { circle, divIcon, map as leafletMap, marker, tileLayer, type Map as LeafletMap } from 'leaflet'
import { LocateFixed, MapPin, Minus, Plus } from 'lucide-react'
import 'leaflet/dist/leaflet.css'

type Place = { latitude: number; longitude: number; accuracy?: number }
type PickPoint = (lat: number, lon: number) => void
const tiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const format = (n: number) => Math.round(n * 1e6) / 1e6
export default function Street({ point, onPick }: { point?: Place; onPick?: PickPoint }) {
  const host = useRef<HTMLDivElement>(null)
  const leaflet = useRef<LeafletMap | null>(null)
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [ready, enable] = useState(false)
  const picking = !!onPick
  const latitude = point?.latitude ?? 33
  const longitude = point?.longitude ?? 105
  const accuracy = point?.accuracy || 0
  const startZoom = point
    ? Math.min(16, Math.max(6, Math.floor(Math.log2(11000000 / Math.max(1, accuracy)))))
    : 3
  const polar = Math.abs(latitude) > 85.0511
  useEffect(() => {
    const element = host.current
    if (!element || polar) return
    let alive = true
    let loaded = false
    const map = leafletMap(element, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 2,
      maxZoom: 19,
      zoomAnimation: false,
      worldCopyJump: true,
      scrollWheelZoom: !picking,
      doubleClickZoom: !picking,
    }).setView([latitude, longitude], startZoom)
    leaflet.current = map
    const layer = tileLayer(tiles, { referrerPolicy: 'origin', updateWhenIdle: true, keepBuffer: 0 })
    const timeout = setTimeout(() => {
      if (alive && !loaded) fail(true)
    }, 10000)
    layer.on('tileload', () => {
      if (alive) {
        loaded = true
        fail(false)
        clearTimeout(timeout)
      }
    })
    layer.on('load', () => {
      if (alive && !loaded) fail(true)
    })
    layer.on('tileerror', () => {
      if (alive) fail(true)
    })
    layer.addTo(map)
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
    const observer = new ResizeObserver(() => {
      if (alive) map.invalidateSize({ pan: false })
    })
    observer.observe(element)
    return () => {
      alive = false
      clearTimeout(timeout)
      observer.disconnect()
      map.remove()
      leaflet.current = null
    }
  }, [latitude, longitude, accuracy, attempt, picking, polar, startZoom])

  if (polar) return <small>该地点超出街道地图的极区范围。可在足迹地球上查看打卡。</small>
  return (
    <div className={'street-wrap' + (onPick ? ' picking' : '')}>
      <div className="street-frame">
        <div ref={host} aria-label="可缩放街道地图" className="street-surface" />
        {picking && <MapPin className="street-cross" aria-hidden />}
        <div className="street-tools">
          <button type="button" aria-label="放大地图" onClick={() => leaflet.current?.zoomIn()}>
            <Plus />
          </button>
          <button type="button" aria-label="缩小地图" onClick={() => leaflet.current?.zoomOut()}>
            <Minus />
          </button>
          {point && (
            <button
              type="button"
              aria-label="回到标记点"
              onClick={() => {
                leaflet.current?.setView([latitude, longitude], startZoom)
                enable(false)
              }}
            >
              <LocateFixed />
            </button>
          )}
        </div>
        <a
          className="street-credit"
          target="_blank"
          rel="noopener noreferrer"
          href="https://www.openstreetmap.org/copyright"
        >
          © OpenStreetMap contributors
        </a>
        {error && (
          <button
            className="street-retry"
            type="button"
            onClick={() => {
              fail(false)
              enable(false)
              retry(attempt + 1)
            }}
          >
            地图未加载完整，点此重试
          </button>
        )}
      </div>
      {onPick ? (
        <div className="street-pick">
          <small>双指缩放，拖动或轻点地图对准图钉。</small>
          <button
            type="button"
            className="primary"
            disabled={!ready || error}
            onClick={() => {
              const latlng = leaflet.current?.getCenter().wrap()
              if (latlng) onPick(format(latlng.lat), format(latlng.lng))
            }}
          >
            选定这里
          </button>
        </div>
      ) : (
        <small className="street-hint">
          双指缩放，拖动查看周边 · {latitude.toFixed(6)}, {longitude.toFixed(6)}
        </small>
      )}
    </div>
  )
}
