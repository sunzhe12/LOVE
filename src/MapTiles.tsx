import { useEffect, useRef, useState } from 'react'
import { tileLayer, type Map as View } from 'leaflet'
import { Check, Layers, RefreshCw, WifiOff } from 'lucide-react'
import './map-tiles.css'

const providers = { osm: 'OpenStreetMap', vector: 'OpenFreeMap' } as const
type Source = keyof typeof providers
type Phase = 'loading' | 'ready' | 'error' | 'unsupported'
const preference = 'heartnest-map-style'
function savedSource(): Source {
  try {
    return localStorage.getItem(preference) === 'vector' ? 'vector' : 'osm'
  } catch {
    return 'osm'
  }
}

function paintRaster(map: View, report: (state: Phase) => void) {
  const layer = tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    referrerPolicy: 'origin',
    updateWhenIdle: true,
    keepBuffer: 0,
    maxZoom: 19,
  })
  layer.on('loading', () => report('loading'))
  layer.on('tileerror', ({ tile }) => {
    tile.classList.add('tile-missing')
  })
  layer.on('load', () => report(layer.getContainer()?.querySelector('.tile-missing') ? 'error' : 'ready'))
  layer.addTo(map)
  return () => {
    // Leaflet detaches the layer's view listeners on its own remove event.
    layer.remove()
    layer.off()
  }
}

// Both photo and live maps swap just the base layer. Rebuilding the view would
// reset a draft pin, a user's zoom and the selected participant.
export default function MapTiles({ view, onReady }: { view: View; onReady?: (value: boolean) => void }) {
  const [source, choose] = useState<Source>(savedSource)
  const [phase, setPhase] = useState<Phase>('loading')
  const [attempt, bump] = useState(0)
  const [menu, open] = useState(false)
  const vector = useRef<HTMLDivElement>(null)
  const [online, setOnline] = useState(navigator.onLine)
  const failed = phase === 'error' || phase === 'unsupported'
  const other = source === 'osm' ? 'vector' : 'osm'
  function select(next: Source) {
    open(false)
    if (next === source) return
    onReady?.(false)
    setPhase('loading')
    choose(next)
    try {
      localStorage.setItem(preference, next)
    } catch {
      /* In-memory choice still works. */
    }
  }
  useEffect(() => {
    // Leaflet's keyboard handler focuses on mousedown. If a phone sheet
    // scrolls to that focus before click, a tap can land on a different pin
    // or control. Focus first without moving the sheet, keeping arrow keys.
    const surface = view.getContainer()
    const focus = () => surface.focus({ preventScroll: true })
    surface.addEventListener('mousedown', focus, true)
    const close = () => open(false)
    const offline = () => setOnline(false)
    const reconnect = () => {
      setOnline(true)
      if (phase === 'error' || phase === 'loading') bump((i) => i + 1)
    }
    view.on('click movestart', close)
    window.addEventListener('offline', offline)
    window.addEventListener('online', reconnect)
    return () => {
      surface.removeEventListener('mousedown', focus, true)
      view.off('click movestart', close)
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', reconnect)
    }
  }, [view, phase])
  useEffect(() => {
    let disposed = false
    let remove: (() => void) | undefined
    let timeout: number
    function report(state: Phase) {
      if (disposed) return
      clearTimeout(timeout)
      setPhase(state)
      onReady?.(state === 'ready')
      if (state === 'loading') timeout = window.setTimeout(() => report('error'), 7000)
    }
    report('loading')
    if (source === 'osm') remove = paintRaster(view, report)
    else {
      void import('./lib/vectorMap')
        .then(({ paintVector }) => {
          if (!disposed && vector.current) remove = paintVector(vector.current, view, report)
        })
        .catch(() => report('error'))
    }
    return () => {
      disposed = true
      clearTimeout(timeout)
      remove?.()
    }
  }, [source, view, attempt, onReady])

  return (
    <>
      {source === 'vector' && <div key={attempt} className="map-vector" ref={vector} aria-hidden="true" />}
      <div className="map-sources" data-map={source} data-phase={phase}>
        <button
          type="button"
          className="map-layers"
          aria-label="切换底图"
          aria-expanded={menu}
          onClick={() => open(!menu)}
        >
          <Layers />
          底图
        </button>
        {menu && (
          <div className="map-choices" role="group" aria-label="选择地图服务">
            {(['osm', 'vector'] as const).map((id) => (
              <button key={id} type="button" aria-pressed={id === source} onClick={() => select(id)}>
                <span>
                  {providers[id]}
                  <small>{id === 'osm' ? '标准街道图' : '矢量街道图'}</small>
                </span>
                {id === source && <Check />}
              </button>
            ))}
            <small>仅向所选服务请求浏览区域，选择会保存在本机。</small>
          </div>
        )}
        {!menu &&
          (!online ? (
            <span className="map-network" role="status">
              <WifiOff />
              已离线
            </span>
          ) : failed ? (
            <div className="map-problem" role="status">
              {phase === 'unsupported' ? (
                <span>设备暂不支持矢量地图</span>
              ) : (
                <button type="button" onClick={() => bump((i) => i + 1)}>
                  <RefreshCw />
                  地图未加载完整，点此重试
                </button>
              )}
              <button type="button" onClick={() => select(other)}>
                切换到 {providers[other]}
              </button>
            </div>
          ) : (
            phase === 'loading' && (
              <span className="map-network loading" role="status">
                加载地图中…
              </span>
            )
          ))}
      </div>
      <div className="map-credit">
        {source === 'vector' && (
          <>
            <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">
              OpenFreeMap
            </a>{' '}
            ·{' '}
            <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">
              © OpenMapTiles
            </a>{' '}
            ·{' '}
          </>
        )}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap contributors
        </a>
      </div>
    </>
  )
}
