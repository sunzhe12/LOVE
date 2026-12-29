import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Crosshair, Minus, Plus } from 'lucide-react'
import { project, type Center, type Destination } from './lib/footprints'

const limit = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const wrap = (deg: number) => ((deg + 540) % 360) - 180
const clampZoom = (z: number) => limit(z, 1, 5)
const viewOf = (site?: Destination) => ({
  lat: site?.point.latitude ?? 27,
  lon: site?.point.longitude ?? 111,
})
const rad = Math.PI / 180

// Ray-cast a textured sphere with an orthographic camera. This also works on
// WebViews without WebGL. Sample fewer pixels during drags, redraw at rest.
function paint(
  ctx: CanvasRenderingContext2D,
  texture: Uint8ClampedArray,
  center: Center,
  zoom: number,
  fast: boolean,
) {
  const side = fast
    ? 216
    : Math.max(300, Math.min(620, Math.ceil(ctx.canvas.clientWidth * devicePixelRatio)))
  if (ctx.canvas.width !== side) ctx.canvas.width = ctx.canvas.height = side
  const pixels = ctx.createImageData(side, side)
  const out = pixels.data
  const cos = Math.cos(center.lat * rad),
    sin = Math.sin(center.lat * rad)
  for (let j = 0; j < side; j++) {
    const y = (side - 2 * j - 1) / (side * zoom)
    for (let i = 0; i < side; i++) {
      const x = (2 * i + 1 - side) / (side * zoom)
      const z2 = 1 - x * x - y * y
      if (z2 <= 0) continue
      const z = Math.sqrt(z2)
      const lon = Math.atan2(x, z * cos - y * sin) + center.lon * rad
      const lat = Math.asin(limit(y * cos + z * sin, -1, 1))
      const u = Math.floor(1024 + (lon * 1024) / Math.PI) & 2047
      const v = limit(Math.floor(512 - (lat * 1024) / Math.PI), 0, 1023)
      const src = (v * 2048 + u) * 4,
        dst = (j * side + i) * 4
      const light = 0.61 + 0.6 * Math.max(0, -0.35 * x + 0.55 * y + 0.85 * z)
      const atmosphere = (1 - z) ** 3
      out[dst] = texture[src] * light + atmosphere * 115
      out[dst + 1] = texture[src + 1] * light + atmosphere * 180 + 6
      out[dst + 2] = texture[src + 2] * light + atmosphere * 218 + 18
      out[dst + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
}

export default function FootprintGlobe({
  sites,
  jump,
}: {
  sites: Destination[]
  jump: (id: string) => void
}) {
  const [picked, select] = useState('')
  const index = Math.max(
    0,
    sites.findIndex((g) => g.id === picked),
  )
  const active = sites[index]
  const [center, move] = useState(() => viewOf(active))
  const [zoom, scale] = useState(1)
  const surface = useRef<HTMLCanvasElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const focus = useRef(0)
  const [texture, loaded] = useState<Uint8ClampedArray>()
  const [broken, failed] = useState(false)
  useEffect(() => {
    const image = new Image()
    image.onload = () => {
      const buffer = document.createElement('canvas')
      buffer.width = 2048
      buffer.height = 1024
      const ctx = buffer.getContext('2d')
      if (!ctx) {
        failed(true)
        return
      }
      ctx.drawImage(image, 0, 0, buffer.width, buffer.height)
      loaded(ctx.getImageData(0, 0, buffer.width, buffer.height).data)
    }
    image.onerror = () => failed(true)
    image.src = '/art/earth-blue-marble.jpg'
    return () => {
      image.onload = null
      image.onerror = null
    }
  }, [])
  function fly(site?: Destination) {
    const dest = viewOf(site)
    const delta = wrap(dest.lon - center.lon)
    const start = performance.now()
    cancelAnimationFrame(focus.current)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      move(dest)
      return
    }
    function tick(now: number) {
      const progress = 1 - (1 - limit((now - start) / 460, 0, 1)) ** 3
      move({
        lat: center.lat + (dest.lat - center.lat) * progress,
        lon: wrap(center.lon + delta * progress),
      })
      if (progress < 1) focus.current = requestAnimationFrame(tick)
    }
    focus.current = requestAnimationFrame(tick)
  }
  useEffect(() => {
    fly(active)
    return () => cancelAnimationFrame(focus.current)
  }, [active?.id, active?.point.latitude, active?.point.longitude])
  useEffect(() => {
    const ctx = surface.current?.getContext('2d')
    if (!ctx || !texture) return
    paint(ctx, texture, center, zoom, true)
    const timer = setTimeout(() => paint(ctx, texture, center, zoom, false), 100)
    return () => clearTimeout(timer)
  }, [texture, center, zoom])
  const distance = () => {
    const [a, b] = Array.from(fingers.current.values())
    return b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 1
  }
  const rotate = (dx: number, dy: number) => {
    cancelAnimationFrame(focus.current)
    move((prev) => ({ lat: limit(prev.lat + dy / zoom, -90, 90), lon: wrap(prev.lon - dx / zoom) }))
  }
  const checkIns = sites.reduce((n, g) => n + g.photos.length, 0)
  return (
    <div className="footprints">
      <div className="fp-title">
        <div>
          <h3>我们的足迹</h3>
          <span>
            {sites.length} 个地点 · {checkIns} 张照片
          </span>
        </div>
        <button
          type="button"
          aria-label="回到打卡点"
          onClick={() => {
            scale(1)
            fly(active)
          }}
        >
          <Crosshair />
        </button>
      </div>
      <div className="fp-stage">
        <div className="fp-globe">
          <canvas
            ref={surface}
            aria-label="3D 足迹地球，可拖动旋转或用方向键操作"
            tabIndex={0}
            onPointerDown={(e) => {
              cancelAnimationFrame(focus.current)
              e.currentTarget.setPointerCapture(e.pointerId)
              fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
            }}
            onPointerMove={(e) => {
              const old = fingers.current.get(e.pointerId)
              if (!old) return
              const before = distance()
              fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
              if (fingers.current.size > 1) {
                const ratio = distance() / before
                scale((z) => clampZoom(z * ratio))
              } else {
                const step = 145 / e.currentTarget.clientWidth
                rotate((e.clientX - old.x) * step, (e.clientY - old.y) * step)
              }
            }}
            onLostPointerCapture={(e) => {
              fingers.current.delete(e.pointerId)
            }}
            onKeyDown={(e) => {
              const vector: Record<string, number[]> = {
                ArrowLeft: [-12, 0],
                ArrowRight: [12, 0],
                ArrowUp: [0, -12],
                ArrowDown: [0, 12],
              }
              const change = vector[e.key]
              if (change) {
                e.preventDefault()
                rotate(change[0], change[1])
              }
            }}
          />
          {sites.map((g) => {
            const { x, y, z } = project(g.point, center)
            if (z <= 0 || Math.hypot(x, y) * zoom > 1) return null
            return (
              <button
                type="button"
                className="fp-pin"
                key={g.id}
                aria-label={'打卡 · ' + g.point.name}
                aria-pressed={g === active}
                style={{ left: (1 + x * zoom) * 50 + '%', top: (1 + y * zoom) * 50 + '%' }}
                onClick={() => {
                  if (g === active) jump(g.id)
                  else select(g.id)
                }}
              >
                <span />
              </button>
            )
          })}
        </div>
        <div className="fp-tools">
          <button aria-label="放大地球" disabled={zoom >= 5} onClick={() => scale(clampZoom(zoom * 1.6))}>
            <Plus />
          </button>
          <button aria-label="缩小地球" disabled={zoom <= 1} onClick={() => scale(clampZoom(zoom / 1.6))}>
            <Minus />
          </button>
        </div>
      </div>
      <span className="fp-instruction">
        {broken ? '地球纹理暂不可用，可在下方查看照片' : '拖动旋转 · 双指缩放'}
      </span>
      {active ? (
        <div className="fp-preview">
          {sites.length > 1 && (
            <button
              aria-label="上一处足迹"
              onClick={() => select(sites[(index + sites.length - 1) % sites.length].id)}
            >
              <ChevronLeft />
            </button>
          )}
          <button
            className="fp-current"
            aria-label={'查看此处照片 · ' + active.point.name}
            onClick={() => jump(active.id)}
          >
            <img alt="" src={active.photos[0].data.image} />
            <span>
              <b>{active.point.name}</b>
              <small>
                {active.photos[0].sample ? '示例 · ' : ''}
                {active.photos.length} 张 · 查看照片
              </small>
            </span>
          </button>
          {sites.length > 1 && (
            <button aria-label="下一处足迹" onClick={() => select(sites[(index + 1) % sites.length].id)}>
              <ChevronRight />
            </button>
          )}
        </div>
      ) : (
        <p>上传或编辑照片时添加地点，在地球上留下第一枚印记。</p>
      )}
    </div>
  )
}
