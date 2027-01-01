import { useEffect, useRef, useState } from 'react'
import type { Daily } from '../lib/routines'
import type { Engine } from './engine'
import { playback } from './playback'
import type { Look } from '../lib/life'
import type { Action, Gift } from '../lib/model'
import { venues, type Venue } from '../lib/memory'
import { FlatRoom } from './FlatRoom'
import type { Decor } from './decor'
import { playHint, sprinkle } from './play'

export type RoomProps = {
  place?: Venue
  daily?: Daily
  focus?: 0 | 1
  catCall?: number
  action: Action
  replay: number
  night: boolean
  photo?: string
  companionPhoto?: string
  windowViews?: (string | undefined)[]
  onWindow?: () => void
  gift?: Gift
  giftFrom?: 0 | 1
  appearance?: Look[]
  feelings?: string[]
  decor?: (Decor | undefined)[]
  onTap?: () => void
}

type Gesture = {
  id: number
  startX: number
  startY: number
  previousX: number
  flatWindow: boolean
  axis?: 'horizontal' | 'vertical'
}

// Observe each side separately so replacing one photo never clears the
// other. A late image decode must not restore an already withdrawn view.
function useWindowPane(
  index: 0 | 1,
  source: string | undefined,
  room: React.RefObject<Engine | null>,
  wake: React.RefObject<() => void>,
) {
  useEffect(() => {
    const engine = room.current
    if (!engine) return
    engine.updatePane(index)
    wake.current()
    if (!source) return
    let image: HTMLImageElement | undefined = new Image()
    image.decoding = 'async'
    image.onload = image.onerror = () => {
      if (!image || room.current !== engine) return
      engine.updatePane(index, image)
      image = undefined
      wake.current()
    }
    image.src = source
    return () => {
      if (!image) return
      image.onload = image.onerror = null
      image.removeAttribute('src')
      image = undefined
    }
  }, [index, source, room, wake])
}

export default function RoomScene(props: RoomProps) {
  const mount = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<'loading' | 'flat' | '3d'>('loading')
  const flat = mode === 'flat'
  const destination = props.place && props.place !== 'home' ? venues[props.place] : '情侣小屋'
  const current = useRef(props)
  const room = useRef<Engine | null>(null)
  const wake = useRef(() => {})
  const drag = useRef<Gesture | null>(null)
  const tap = useRef<Gesture | null>(null)
  const home = !props.place || props.place === 'home'
  const panes = home && mode === '3d' ? props.windowViews : undefined
  useWindowPane(0, panes?.[0], room, wake)
  useWindowPane(1, panes?.[1], room, wake)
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
      before.place !== props.place
    if (changed) engine.reset()
    const dressed = [0, 1].some(
      (i) =>
        before.appearance?.[i]?.hair !== props.appearance?.[i]?.hair ||
        before.appearance?.[i]?.outfit !== props.appearance?.[i]?.outfit,
    )
    const called = !!props.catCall && props.catCall !== before.catCall
    if (called) engine.callCat()
    const styled = [0, 1].some(
      (i) =>
        before.feelings?.[i] !== props.feelings?.[i] ||
        before.decor?.[i]?.item !== props.decor?.[i]?.item ||
        before.decor?.[i]?.color !== props.decor?.[i]?.color,
    )
    if (changed || dressed || called || styled || props.focus !== before.focus) wake.current()
  }, [props])

  useEffect(() => {
    if (current.current.catCall) room.current?.callCat()
  }, [mode])

  useEffect(() => {
    room.current?.night(props.night)
    wake.current()
  }, [props.night, mode])

  useEffect(() => {
    const engine = room.current
    if (!engine) return
    // Only the frame at home needs an image. Outings should not decode
    // full-size uploads while the frame is hidden.
    engine.updatePhoto([])
    if (props.place && props.place !== 'home') return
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
  }, [props.place, props.photo, props.companionPhoto, mode])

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

  function touch(x?: number, y?: number) {
    if (mount.current && props.focus === undefined) sprinkle(mount.current, props.place ?? 'home', x, y)
    props.onTap?.()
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
      data-room-place={props.place ?? 'home'}
      role="button"
      tabIndex={0}
      aria-label={
        (mode === '3d' ? '3D ' + destination + '，左右滑动旋转，' : destination + '固定视角，') +
        (props.focus === undefined ? playHint[props.place ?? 'home'] + '并重播' : '点空处回到全景')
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
          flatWindow: e.target instanceof Element && e.target.hasAttribute('data-flat-window'),
        }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (d?.id === e.pointerId) move(e, d)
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
        // A horizontal camera drag can also synthesize a click.
        const gesture = tap.current
        tap.current = null
        if (e.detail === 0) return touch()
        if (!gesture) return
        if (
          home &&
          props.onWindow &&
          props.focus === undefined &&
          (gesture.flatWindow || room.current?.hitWindow(gesture.startX, gesture.startY))
        )
          return props.onWindow()
        touch(gesture.startX, gesture.startY)
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          touch()
        }
        if (mode === '3d' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault()
          room.current?.rotate(e.key === 'ArrowLeft' ? 0.16 : -0.16)
          wake.current()
        }
      }}
    >
      {mode !== '3d' ? (
        <FlatRoom {...props} />
      ) : (
        [0, 1].map((i) => (
          <span
            className="actor-feeling"
            data-mood={props.feelings?.[i] || undefined}
            hidden
            aria-hidden="true"
            key={i}
          >
            {props.feelings?.[i]}
          </span>
        ))
      )}
      <div className="play-effects" key={props.place} aria-hidden="true" />
    </div>
  )
}
