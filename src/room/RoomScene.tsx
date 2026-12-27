import { useEffect, useRef, useState } from 'react'
import type { Daily } from '../lib/routines'
import type { Engine } from './engine'
import { playback } from './playback'
import { spots, type Look } from '../lib/life'
import type { Action, Gift, Spot } from '../lib/model'
import { FlatRoom, flatHit } from './FlatRoom'

export type RoomProps = {
  daily?: Daily
  focus?: 0 | 1
  catCall?: number
  action: Action
  replay: number
  night: boolean
  photo?: string
  companionPhoto?: string
  keepsakes?: Partial<Record<Spot, { id: string; action: Action; image: string }>>
  onKeepsake?: (id: string) => void
  gift?: Gift
  giftFrom?: 0 | 1
  learned?: boolean
  appearance?: Look[]
  onTap?: () => void
}

type Gesture = {
  id: number
  startX: number
  startY: number
  previousX: number
  axis?: 'horizontal' | 'vertical'
  memory?: string
}

export default function RoomScene(props: RoomProps) {
  const mount = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<'loading' | 'flat' | '3d'>('loading')
  const flat = mode === 'flat'
  const current = useRef(props)
  const room = useRef<Engine | null>(null)
  const wake = useRef(() => {})
  const drag = useRef<Gesture | null>(null)
  const tap = useRef<Gesture | null>(null)
  useEffect(() => {
    const host = mount.current
    if (!host || flat) return
    const canvas = document.createElement('canvas')
    let active = true
    const fallback = () => {
      if (active) setMode('flat')
    }
    let context: WebGL2RenderingContext | null
    try {
      context = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })
    } catch {
      context = null
    }
    if (!context) {
      fallback()
      return
    }
    const gl = context
    canvas.addEventListener('webglcontextlost', fallback)
    // Phones without WebGL can use the postcard immediately, without parsing Three.
    void import('./engine')
      .then(({ createEngine }) => {
        if (!active) return
        if (gl.isContextLost()) return fallback()
        room.current = createEngine(canvas, gl)
        host.appendChild(canvas)
        setMode('3d')
      })
      .catch(fallback)
    return () => {
      active = false
      canvas.removeEventListener('webglcontextlost', fallback)
      canvas.remove()
      if (room.current) room.current.dispose()
      else gl.getExtension('WEBGL_lose_context')?.loseContext()
      room.current = null
    }
  }, [flat])

  useEffect(() => {
    const host = mount.current
    if (!host) return
    const loop = playback(
      host,
      room.current,
      () => current.current,
      () => setMode('flat'),
    )
    wake.current = loop.wake
    return () => {
      loop.dispose()
      drag.current = null
      wake.current = () => {}
    }
  }, [mode])

  useEffect(() => {
    const before = current.current
    current.current = props
    const engine = room.current
    if (!engine) return
    const switched = before.daily?.[0] !== props.daily?.[0] || before.daily?.[1] !== props.daily?.[1]
    const changed =
      switched ||
      before.action !== props.action ||
      before.replay !== props.replay ||
      before.gift !== props.gift ||
      before.giftFrom !== props.giftFrom ||
      before.learned !== props.learned
    if (changed) engine.reset()
    const dressed = [0, 1].some(
      (i) =>
        before.appearance?.[i]?.hair !== props.appearance?.[i]?.hair ||
        before.appearance?.[i]?.outfit !== props.appearance?.[i]?.outfit,
    )
    const moved = spots.some(
      (spot) =>
        before.keepsakes?.[spot]?.id !== props.keepsakes?.[spot]?.id ||
        before.keepsakes?.[spot]?.action !== props.keepsakes?.[spot]?.action,
    )
    if (moved) engine.updateKeepsakes(props.keepsakes)
    const called = !!props.catCall && props.catCall !== before.catCall
    if (called) engine.callCat()
    if (changed || dressed || moved || called || props.focus !== before.focus) wake.current()
  }, [props])

  useEffect(() => {
    room.current?.updateKeepsakes(current.current.keepsakes)
    if (current.current.catCall) room.current?.callCat()
  }, [mode])

  useEffect(() => {
    room.current?.night(props.night)
    wake.current()
  }, [props.night, mode])

  useEffect(() => {
    const engine = room.current
    if (!engine) return
    engine.updatePhoto([])
    wake.current()
    const sources = [props.photo, props.companionPhoto].filter((s): s is string => !!s)
    let pending = sources.length
    const images = sources.map(() => new Image())
    function settle() {
      if (--pending || !engine || room.current !== engine) return
      engine.updatePhoto(images.filter((img) => img.naturalWidth > 0 && img.naturalHeight > 0))
      // Only the small frame texture is needed once both full-size images are drawn.
      images.length = 0
      wake.current()
    }
    images.forEach((img, i) => {
      if (/^https?:/i.test(sources[i])) img.crossOrigin = 'anonymous'
      img.onload = img.onerror = settle
      img.src = sources[i]
    })
    return () => {
      for (const img of images) img.onload = img.onerror = null
    }
  }, [props.photo, props.companionPhoto, mode])

  function memoryAt(x: number, y: number, host: HTMLDivElement) {
    if (!props.onKeepsake || !props.keepsakes) return
    const bounds = host.getBoundingClientRect()
    if (mode === '3d') return room.current?.hit(x, y, bounds)
    return flatHit(x, y, bounds, props.keepsakes, props)
  }

  function move(e: React.PointerEvent<HTMLDivElement>, d: Gesture) {
    if (!d.axis) {
      const x = Math.abs(e.clientX - d.startX),
        y = Math.abs(e.clientY - d.startY)
      // Measure displacement instead of accumulating finger jitter. Lock the axis once.
      if (Math.max(x, y) < (e.pointerType === 'mouse' ? 5 : 10)) return
      d.axis = x > y ? 'horizontal' : 'vertical'
    }
    if (d.axis !== 'horizontal' || mode !== '3d') return
    const width = Math.max(260, e.currentTarget.clientWidth)
    const dx = e.clientX - d.previousX
    d.previousX = e.clientX
    if (!dx) return
    room.current?.rotate((-dx * 2.4) / width)
    wake.current()
  }

  return (
    <div
      ref={mount}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        touchAction: mode === '3d' ? 'pan-y pinch-zoom' : 'manipulation',
        cursor: mode === '3d' ? 'grab' : 'pointer',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
      data-room-mode={mode}
      role="button"
      tabIndex={0}
      aria-label={
        mode === '3d'
          ? '3D 情侣小屋，左右滑动旋转，点物件看回忆，' +
            (props.focus === undefined ? '点空处重播' : '点空处回到全景')
          : '小屋固定视角，点物件看回忆，' + (props.focus === undefined ? '点空处重播' : '点空处回到全景')
      }
      onPointerDown={(e) => {
        tap.current = null
        if (!e.isPrimary || e.button !== 0) {
          drag.current = null
          return
        }
        drag.current = {
          id: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          previousX: e.clientX,
          memory: memoryAt(e.clientX, e.clientY, e.currentTarget),
        }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (d?.id === e.pointerId) move(e, d)
        else if (mode === '3d' && e.pointerType === 'mouse' && props.onKeepsake) {
          e.currentTarget.style.cursor = memoryAt(e.clientX, e.clientY, e.currentTarget)
            ? 'pointer'
            : 'grab'
        }
      }}
      onPointerCancel={(e) => {
        if (drag.current?.id === e.pointerId) drag.current = null
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.id === e.pointerId) drag.current = null
      }}
      onPointerUp={(e) => {
        const d = drag.current
        if (d?.id !== e.pointerId) return
        drag.current = null
        move(e, d)
        if (!d.axis) tap.current = d
      }}
      onClick={(e) => {
        // Opening a sheet on pointerup sends the following touch click to the
        // new sheet's backdrop or controls. Wait for that click before opening.
        const gesture = tap.current
        tap.current = null
        if (e.detail === 0) return props.onTap?.()
        if (!gesture) return
        const id = gesture.memory
        if (id) {
          // A sync can replace the collection while a finger rests on the old object.
          if (spots.some((s) => props.keepsakes?.[s]?.id === id)) props.onKeepsake?.(id)
        } else props.onTap?.()
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          props.onTap?.()
        }
        if (mode === '3d' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault()
          room.current?.rotate(e.key === 'ArrowLeft' ? 0.16 : -0.16)
          wake.current()
        }
      }}
    >
      {mode !== '3d' && <FlatRoom {...props} />}
    </div>
  )
}
