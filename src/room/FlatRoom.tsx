import { useState } from 'react'
import type { RoomProps } from './RoomScene'
import { defaultLooks, spots } from '../lib/life'
import { FlatCast, studioCamera } from './FlatCast'
import { FlatCat } from './FlatCat'
import type { Action } from '../lib/model'
import cover from './cover.png'

// Projection of the default 3D camera into a 400-unit square. Match the
// landscape fit in engine.resize so the room stays put during WebGL startup.
const viewportHeight = (400 * 7.86) / 9.45
const places = {
  wall: [41.8, 172.5],
  shelf: [314.6, 212.8],
  table: [253, 276.1],
} as const

// SVG uses xMidYMid meet. Include letterboxing in the transform and size the
// touch area in CSS pixels, so the same object stays hittable on small screens.
export function flatHit(
  x: number,
  y: number,
  bounds: DOMRect,
  items: NonNullable<RoomProps['keepsakes']>,
  props?: Pick<RoomProps, 'daily' | 'focus'>,
) {
  const camera = studioCamera(props?.daily, props?.focus)
  const scale = camera.zoom * Math.min(bounds.width / 400, bounds.height / viewportHeight)
  if (!scale) return
  const cx = bounds.left + bounds.width / 2,
    cy = bounds.top + bounds.height / 2
  let nearest = Math.max(24, scale * 32) ** 2
  let id: string | undefined
  for (const spot of spots) {
    const item = items[spot]
    if (!item) continue
    const [sx, sy] = places[spot]
    const d = (x - cx - (sx - camera.x) * scale) ** 2 + (y - cy - (sy - camera.y) * scale) ** 2
    if (d < nearest) {
      nearest = d
      id = item.id
    }
  }
  return id
}

function icon(action: Action) {
  switch (action) {
    case 'walk':
      return (
        <g>
          <rect x="-9" y="-19" width="18" height="8" stroke="#68472f" strokeWidth="4" fill="none" rx="3" />
          <rect x="-22" y="-14" width="44" height="32" fill="#b8804c" rx="5" />
          <path d="M-12-14v32 M12-14v32" stroke="#865736" strokeWidth="5" />
          <path d="M0 9q-13-12-4-12q3 0 4 3q1-3 4-3q9 0-4 12" fill="#a64b3e" />
        </g>
      )
    case 'photo':
      return (
        <g>
          <path d="M-8-12h16" stroke="#48313b" strokeWidth="12" />
          <rect x="-22" y="-12" width="44" height="28" rx="5" fill="#fff7dc" />
          <path d="M-22 6h44" stroke="#be7462" strokeWidth="11" />
          <circle cy="2" r="10" fill="#393535" />
          <circle cy="2" r="6" fill="#758293" />
          <circle cx="-2" r="2" fill="#fff7dc" />
        </g>
      )
    case 'dance':
      return (
        <g>
          <circle cy="-1" r="21" fill="#2f2d2d" />
          <circle cy="-1" r="16" fill="none" stroke="#625c56" strokeWidth="2" />
          <circle cy="-1" r="9" fill="#c96c5d" />
          <circle cy="-1" r="3" fill="#fff1e0" />
        </g>
      )
    case 'hug':
      return <path d="M0 20 Q-31-4-16-14 Q-7-20 0-10 Q7-20 16-14 Q31-4 0 20" fill="#c96c5d" />
    case 'rest':
      return (
        <g>
          <path d="M0-21a21 21 0 1 0 20 28A18 18 0 0 1 0-21" fill="#d6a367" />
          <path d="M10-17l3 5 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1" fill="#fff6b9" />
        </g>
      )
    case 'picnic':
      return (
        <g>
          <rect x="-21" y="-8" width="42" height="26" fill="#cc8372" rx="6" />
          <path d="M-21 10h42" stroke="#c59167" strokeWidth="5" />
          <path d="M-21-4h42" stroke="#fff9e8" strokeWidth="9" />
          <circle cx="-7" cy="-13" r="6" fill="#bb4c42" />
          <circle cx="7" cy="-13" r="6" fill="#bb4c42" />
        </g>
      )
  }
}

function present(gift: NonNullable<RoomProps['gift']>) {
  if (gift === 'tea')
    return (
      <g>
        <path d="M13-6q24 2 0 16" fill="none" stroke="#b65d50" strokeWidth="5" />
        <rect x="-17" y="-9" width="34" height="28" fill="#b65d50" rx="7" />
        <ellipse cy="-8" rx="16" ry="5" fill="#b97135" stroke="#ffebdd" strokeWidth="3" />
        <path d="M-5-15c6-6-6-7 0-12M5-15c6-6-6-7 0-12" stroke="#fff9ed" strokeWidth="3" fill="none" />
        <path d="M0 14q-13-12-4-12q3 0 4 3q1-3 4-3q9 0-4 12" fill="#fff9ee" />
      </g>
    )
  if (gift === 'flower')
    return (
      <g>
        <path d="M-17-8L0 24 17-8Z" fill="#ffd189" />
        <path d="M0 15Q-22 8 0 8Q22 8 0 15" fill="#b75e55" />
        {['#fff9eb', '#c96c5d', '#df9c8c'].map((fill, i) => (
          <g key={i} transform={['translate(-10 -10)', 'translate(10 -14)', 'translate(1 0)'][i]}>
            {[0, 60, 120].map((a) => (
              <ellipse key={a} rx="5" ry="12" fill={fill} transform={`rotate(${a})`} />
            ))}
            <circle r="5" fill="#b8804c" />
          </g>
        ))}
      </g>
    )
  return (
    <path
      d="M0-24l8 15 17 3-12 12 2 17-15-8-15 8 2-17-12-12 17-3Z"
      fill="#f9de98"
      stroke="#c49046"
      strokeWidth="4"
      strokeLinejoin="round"
    />
  )
}

export function FlatRoom({
  night,
  daily,
  focus,
  catCall,
  replay,
  action: base,
  photo,
  companionPhoto,
  keepsakes,
  appearance,
  gift,
  giftFrom,
  learned,
}: RoomProps) {
  const [ready, setReady] = useState(false)
  const camera = studioCamera(daily, focus)
  const width = 400 / camera.zoom,
    height = viewportHeight / camera.zoom
  const action = daily || gift ? undefined : base
  const images = [photo, companionPhoto].filter(Boolean)
  const multiple = action === 'hug' || action === 'dance' || learned
  return (
    <svg
      style={{ display: 'block', opacity: ready ? 1 : 0 }}
      viewBox={[camera.x - width / 2, camera.y - height / 2, width, height].join(' ')}
      width="100%"
      height="100%"
      aria-hidden="true"
    >
      <style>{`
        @keyframes hnroom-breathe{50%{transform:translateY(-1px)}}
        @keyframes hnroom-step{50%{transform:translateY(-3px)}}
        @keyframes hnroom-dance{50%{transform:translateY(-6px) rotate(4deg)}}
        @keyframes hnroom-pulse{0%{transform:scale(.45)}55%{transform:scale(1.23)}}
        @keyframes hnroom-give{
          0%,100%{opacity:0}
          10%,20%{transform:translateX(-10px);opacity:1}
          45%{transform:translateY(-5px);opacity:1}
          65%,90%,100%{transform:translateX(10px)}
          90%{opacity:1}
        }
        [data-room-paused] .hnroom-cast g{animation-play-state:paused}
        @media(prefers-reduced-motion:no-preference){
          .hnroom-breathe{animation:hnroom-breathe 2.9s ease-in-out infinite}
          .hnroom-step{animation:hnroom-step .9s ease-in-out infinite}
          .hnroom-dance{animation:hnroom-dance .68s ease-in-out infinite}
          .hnroom-give{animation:hnroom-give 5.6s ease-in-out infinite}
          .hnroom-pulse{animation:hnroom-pulse .6s ease-out}
        }
      `}</style>
      {/* Transparent day and night plates rendered with the same camera. */}
      <svg width="400" height="400" overflow="hidden">
        <image
          href={cover}
          onLoad={() => setReady(true)}
          onError={() => setReady(true)}
          x={night ? -400 : 0}
          width="800"
          height="400"
        />
      </svg>
      {/* Project the two photographs together onto the left wall, after cropping. */}
      <g transform="matrix(.7071 -.284 0 .916 68.4 146.92)">
        {images.length === 2 && <rect width="61.8" height="43.2" fill="#f3eddf" />}
        {images.map((src, i) => (
          <image
            href={src}
            key={i}
            x={i * 31.6}
            width={images.length > 1 ? 30.2 : 61.8}
            height="43.2"
            preserveAspectRatio="xMidYMid slice"
          />
        ))}
        {images.length > 0 &&
          (night ? (
            <rect width="61.8" height="43.2" fill="#27243c" opacity=".28" />
          ) : (
            <path d="M10 43.2L61.8 18V43.2Z" fill="#2a2520" opacity=".14" />
          ))}
      </g>
      <g
        className="hnroom-cast"
        style={{ filter: night ? 'brightness(.8) saturate(.86)' : undefined }}
        key={`${action}-${gift}-${giftFrom}-${replay}`}
      >
        <FlatCast
          appearance={appearance ?? defaultLooks}
          daily={daily}
          action={action}
          treat={(left) => (
            <g transform="translate(-10 -5) scale(.26)">{left ? icon('picnic') : present('tea')}</g>
          )}
        />
        {!daily && (
          <g transform="translate(200 288)">
            {action === 'photo' && <g transform="translate(0 -19) scale(.5)">{icon('photo')}</g>}
            {gift && (
              <g transform="translate(0 -23)">
                <g
                  className="hnroom-give"
                  style={{ animationDirection: giftFrom === 1 ? 'reverse' : 'normal' }}
                >
                  <g transform="scale(.45)">{present(gift)}</g>
                </g>
              </g>
            )}
            <g transform={`translate(0 ${action === 'rest' || action === 'picnic' ? -68 : -78})`}>
              <g className="hnroom-step" style={{ animationDuration: '2.1s' }}>
                {(multiple ? [-1, 0, 1] : [0]).map((i) => (
                  <g key={i} transform={`translate(${i * 14} ${i ? 5 : 0}) scale(${i ? 0.14 : 0.28})`}>
                    <g className="hnroom-pulse">{icon('hug')}</g>
                  </g>
                ))}
              </g>
            </g>
          </g>
        )}{' '}
      </g>
      <FlatCat call={catCall} night={night} />
      {spots.map((spot) => {
        const item = keepsakes?.[spot]
        const [x, y] = places[spot]
        return (
          item && (
            <g
              key={spot}
              data-keepsake={item.id}
              transform={`translate(${x} ${y})`}
              style={{ filter: night ? 'brightness(.86)' : undefined }}
            >
              {spot === 'wall' && (
                <g>
                  <path d="M-19 12L4 3 18 9-5 18Z" fill="#a47759" />
                  <path d="M-19 12L-5 18 18 9V12L-5 21-19 15Z" fill="#6d4831" />
                </g>
              )}
              {spot === 'table' && <ellipse cy="12" rx="18" ry="7" fill={night ? '#39353b' : '#4d4843'} />}
              <ellipse cy="11" rx="14" ry="4" fill="#201b17" opacity=".32" />
              <g transform="scale(.59)">
                {icon(item.action)}
                <path d="M18-33l2 7 6 2-6 2-2 7-2-7-6-2 6-2Z" fill="#fff9ed" />
                <path d="M25-20l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" fill="#ffd478" />
              </g>
            </g>
          )
        )
      })}
    </svg>
  )
}
