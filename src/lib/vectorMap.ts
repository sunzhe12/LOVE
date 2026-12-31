import { Map as VectorMap, setWorkerCount, setWorkerUrl } from 'maplibre-gl'
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Map as View } from 'leaflet'

setWorkerUrl(worker)
setWorkerCount(1)

// Leaflet owns all gestures, pins and the selected WGS84 coordinate. MapLibre
// draws only the basemap. Its world is 512 px wide at zoom 0, Leaflet's 256.
export function paintVector(
  host: HTMLDivElement,
  view: View,
  report: (state: 'loading' | 'ready' | 'error' | 'unsupported') => void,
) {
  const camera = () => {
    const { lng, lat } = view.getCenter()
    return { center: [lng, lat] as [number, number], zoom: view.getZoom() - 1 }
  }
  let layer: VectorMap
  try {
    layer = new VectorMap({
      container: host,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      ...camera(),
      minZoom: -1,
      interactive: false,
      trackResize: false,
      attributionControl: false,
      refreshExpiredTiles: true,
      fadeDuration: 0,
      pixelRatio: Math.min(2, window.devicePixelRatio || 1),
      localIdeographFontFamily: 'PingFang SC, Noto Sans CJK SC, sans-serif',
      transformRequest(url) {
        // Don't let a changed remote style send tile requests to a new origin.
        if (new URL(url).origin !== 'https://tiles.openfreemap.org') throw Error('地图资源域名不匹配')
        return { url }
      },
    })
  } catch {
    host.replaceChildren()
    report('unsupported')
    return
  }
  const move = () => layer.jumpTo(camera())
  const resize = () => {
    layer.resize()
    move()
  }
  view.on('move', move)
  view.on('resize', resize)
  let hasError = false
  let initialized = false
  const loading = () => {
    hasError = false
    report('loading')
  }
  const ready = () => {
    if (initialized && !hasError && layer.areTilesLoaded()) report('ready')
  }
  const failed = () => {
    hasError = true
    report('error')
  }
  layer.on('load', () => {
    initialized = true
    ready()
  })
  layer.on('idle', ready)
  // A pan cannot recover a missing style. Keep retry available until
  // the first load, even when the user moves the empty map.
  layer.on('movestart', () => {
    if (initialized) loading()
  })
  layer.on('error', failed)
  layer.on('webglcontextlost', failed)
  layer.on('webglcontextrestored', loading)
  return () => {
    view.off('move', move)
    view.off('resize', resize)
    layer.remove()
  }
}
