import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { circle, map as leafletMap, tileLayer, type Map as LeafletMap, type TileLayer } from 'leaflet'
import { LocateFixed, Minus, Plus, RefreshCw } from 'lucide-react'
import type { Point } from './lib/location'
import 'leaflet/dist/leaflet.css'
import './shared-map.css'

type Side = 'mine' | 'other'
type Member = { name: string; avatar: string }
type Selection = { focus: Side | null; onFocus: (side: Side | null) => void }
type Pin = { side: Side; coords: [number, number]; accuracy: number }
const colors = { mine: '#187864', other: '#c54b66' }

function positions(mine: Point | null, other: Point | null) {
  const pins: Pin[] = []
  for (const side of ['mine', 'other'] as const) {
    const point = side === 'mine' ? mine : other
    if (!point || Math.abs(point.latitude) > 85.0511) continue
    const { latitude, longitude, accuracy } = point
    // Keep people on either side of the date line in the same world copy.
    const anchor = pins[0]?.coords[1] ?? longitude
    const lon = longitude + 360 * Math.round((anchor - longitude) / 360)
    pins.push({ side, coords: [latitude, lon], accuracy })
  }
  return pins
}

function frame(map: LeafletMap, pins: Pin[], focus: Side | null) {
  const selected = pins.filter((pin) => pin.side === focus)
  const active = selected.length ? selected : pins
  const accuracy = Math.max(1, ...active.map((pin) => pin.accuracy))
  map.fitBounds(
    active.map((pin) => pin.coords),
    {
      // Leave room above both portraits for the distance badge.
      paddingTopLeft: [56, active.length > 1 ? 118 : 74],
      paddingBottomRight: [80, 34],
      maxZoom: Math.min(16, Math.max(6, Math.floor(Math.log2(11000000 / accuracy)))),
      animate: false,
    },
  )
}

// Offset just the portraits when sharing a small area. The dots and their
// accuracy circles always stay at the measured coordinates.
function project(map: LeafletMap, pins: Pin[], nodes: Partial<Record<Side, HTMLDivElement>>) {
  const points = pins.map((pin) => map.latLngToContainerPoint(pin.coords))
  const [a, b] = points
  const left = b && a.x > b.x ? 1 : 0
  const split = b && Math.abs(b.y - a.y) < 54 ? Math.max(0, (58 - Math.abs(b.x - a.x)) / 2) : 0
  pins.forEach(({ side }, index) => {
    const node = nodes[side]
    if (!node) return
    const { x, y } = points[index]
    const shift = index === left ? -split : split
    node.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    node.style.setProperty('--offset', shift + 'px')
    node.style.setProperty('--length', Math.hypot(shift, 38) + 'px')
    node.style.setProperty('--angle', Math.atan2(shift, 38) + 'rad')
  })
}

function MapView({
  pins,
  people,
  focus,
  onFocus,
}: Selection & { pins: Pin[]; people: Record<Side, Member> }) {
  const surface = useRef<HTMLDivElement>(null)
  const nodes = useRef<Partial<Record<Side, HTMLDivElement>>>({})
  const tiles = useRef<TileLayer | null>(null)
  const view = useRef<LeafletMap | null>(null)
  const manual = useRef(false)
  const previous = useRef(focus)
  const [error, fail] = useState(false)

  useLayoutEffect(() => {
    const map = leafletMap(surface.current!, {
      zoomControl: false,
      attributionControl: false,
      zoomAnimation: false,
      minZoom: 0,
      maxZoom: 19,
    })
    view.current = map
    const layer = tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      referrerPolicy: 'origin',
      updateWhenIdle: true,
      keepBuffer: 0,
      maxZoom: 19,
    })
    tiles.current = layer
    let timeout: number
    layer.on('loading', () => {
      clearTimeout(timeout)
      timeout = window.setTimeout(() => fail(true), 10000)
    })
    layer.on('tileerror', ({ tile }) => {
      tile.classList.add('shared-tile-error')
      fail(true)
    })
    layer.on('load', () => {
      clearTimeout(timeout)
      fail(!!layer.getContainer()?.querySelector('.shared-tile-error'))
    })
    layer.addTo(map)
    map.on('movestart', () => (manual.current = true))
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(surface.current!)
    return () => {
      observer.disconnect()
      clearTimeout(timeout)
      layer.off()
      map.remove()
      view.current = null
      tiles.current = null
    }
  }, [])

  useLayoutEffect(() => {
    const reset = () => onFocus(null)
    const map = view.current!
    map.on('click', reset)
    return () => {
      map.off('click', reset)
    }
  }, [onFocus])

  useLayoutEffect(() => {
    const map = view.current!
    const show = () => {
      frame(map, pins, focus)
      manual.current = false
    }
    const adjust = () => {
      if (!manual.current) show()
    }
    // Receiving another fix must not undo a pinch or a drag.
    if (!manual.current || focus !== previous.current) show()
    previous.current = focus
    const locate = () => project(map, pins, nodes.current)
    const circles = pins.map((pin) =>
      circle(pin.coords, {
        radius: pin.accuracy,
        color: colors[pin.side],
        weight: 1,
        opacity: 0.45,
        fillOpacity: 0.09,
        interactive: false,
      }).addTo(map),
    )
    locate()
    map.on('move zoom', locate)
    map.on('resize', adjust)
    return () => {
      map.off('move zoom', locate)
      map.off('resize', adjust)
      for (const ring of circles) ring.remove()
    }
  }, [pins, focus])

  return (
    <>
      <div className="shared-map-surface" ref={surface} aria-label="双人位置地图" />
      {pins.map(({ side }) => (
        <div
          key={side}
          className="shared-pin"
          ref={(node) => {
            if (node) nodes.current[side] = node
            else delete nodes.current[side]
          }}
          style={{ color: colors[side] }}
        >
          <button
            type="button"
            data-testid={'location-pin-' + side}
            aria-label={side === 'mine' ? '聚焦我的位置' : '聚焦' + people[side].name + '的位置'}
            aria-pressed={focus === side}
            onClick={() => {
              if (focus === side) {
                frame(view.current!, pins, side)
                manual.current = false
              } else onFocus(side)
            }}
          >
            <img src={people[side].avatar} alt="" draggable={false} />
          </button>
        </div>
      ))}
      <div className="shared-map-controls">
        <div>
          <button type="button" aria-label="放大地图" onClick={() => view.current?.zoomIn()}>
            <Plus />
          </button>
          <button type="button" aria-label="缩小地图" onClick={() => view.current?.zoomOut()}>
            <Minus />
          </button>
        </div>
        <button
          type="button"
          aria-label="回到共享位置"
          onClick={() => {
            onFocus(null)
            frame(view.current!, pins, null)
            manual.current = false
          }}
        >
          <LocateFixed />
        </button>
      </div>
      <a
        className="shared-map-credit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
      >
        © OpenStreetMap contributors
      </a>
      {error && (
        <button
          className="shared-map-retry"
          type="button"
          onClick={() => {
            fail(false)
            tiles.current?.redraw()
          }}
        >
          <RefreshCw />
          地图未加载完整，点此重试
        </button>
      )}
    </>
  )
}

export default function SharedMap({
  mine,
  other,
  me,
  partner,
  focus,
  onFocus,
}: Selection & { mine: Point | null; other: Point | null; me: Member; partner: Member }) {
  const pins = useMemo(() => positions(mine, other), [mine, other])
  return (
    <div className="shared-map">
      {!!pins.length && (
        // Dropping a participant also drops the old tile layer and viewport.
        <MapView
          key={pins.map((pin) => pin.side).join('-')}
          pins={pins}
          people={{ mine: me, other: partner }}
          focus={focus}
          onFocus={onFocus}
        />
      )}
      {pins.length < Number(!!mine) + Number(!!other) && (
        <span className="shared-map-polar">有位置超出街道地图的极区范围</span>
      )}
    </div>
  )
}
