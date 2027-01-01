import { useState } from 'react'
import type { RoomProps } from './RoomScene'
import { defaultLooks } from '../lib/life'
import { FlatOuting } from './FlatOuting'
import { FlatCast, studioCamera } from './FlatCast'
import { FlatCat } from './FlatCat'
import { Ornament } from './Ornament'
import cover from './cover.png'

// Projection of the default 3D camera into a 400-unit square. Match the
// landscape fit in engine.resize so the room stays put during WebGL startup.
const viewportHeight = (400 * 7.86) / 9.45

function icon(action: 'photo' | 'hug' | 'picnic') {
  switch (action) {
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
    case 'hug':
      return (
        <path
          d="M0 20 Q-31-4-16-14 Q-7-20 0-10 Q7-20 16-14 Q31-4 0 20"
          fill="#e37061"
          stroke="#ffe6cd"
          strokeWidth="2.5"
        />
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
  windowViews,
  place = 'home',
  appearance,
  feelings,
  decor,
  gift,
  giftFrom,
}: RoomProps) {
  const [ready, setReady] = useState(false)
  const camera = studioCamera(daily, focus)
  const width = 400 / camera.zoom,
    height = viewportHeight / camera.zoom
  const action = daily || gift ? undefined : base
  const images = [photo, companionPhoto].filter(Boolean)
  const multiple = action === 'hug' || action === 'dance'
  const outing = place !== 'home'
  return (
    <svg
      style={{ display: 'block', opacity: outing || ready ? 1 : 0 }}
      data-flat-place={place}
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
      {outing ? (
        <FlatOuting place={place} night={night} />
      ) : (
        <>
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
          {/* Existing rear opening projected through the same camera as
              the background. Leave empty panes transparent over the trees. */}
          <g transform="matrix(.7071 .284 0 .916 224.8 89.9)">
            {windowViews?.map(
              (src, i) =>
                src && (
                  <g key={i} transform={`translate(${i * 60} 0)`}>
                    <image href={src} width="52.8" height="76.1" preserveAspectRatio="xMidYMid slice" />
                    <rect
                      width="52.8"
                      height="76.1"
                      fill={night ? '#222945' : '#fff8e7'}
                      opacity={night ? 0.36 : 0.08}
                    />
                  </g>
                ),
            )}
            <rect data-flat-window="" x="-4" y="-4" width="121" height="84" fill="transparent" />
          </g>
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
        </>
      )}
      {!outing &&
        decor?.map(
          (obj, i) =>
            obj && (
              <g
                key={i}
                transform={i === 0 ? 'translate(80 295) scale(.428)' : 'translate(326 292) scale(.428)'}
                style={{ filter: night ? 'brightness(.68)' : undefined }}
              >
                <Ornament {...obj} />
              </g>
            ),
        )}
      <g
        transform={outing ? 'translate(200 277) scale(1.34) translate(-200 -288)' : undefined}
        className="hnroom-cast"
        style={{ filter: night ? 'brightness(.8) saturate(.86)' : undefined }}
        key={`${place}-${action}-${gift}-${giftFrom}-${replay}`}
      >
        <FlatCast
          appearance={appearance ?? defaultLooks}
          daily={daily}
          feelings={feelings}
          zoom={camera.zoom}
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
            {!feelings?.some(Boolean) && (
              <g transform={`translate(0 ${action === 'rest' || action === 'picnic' ? -68 : -78})`}>
                <g className="hnroom-step" style={{ animationDuration: '2.1s' }}>
                  {(multiple ? [-1, 0, 1] : [0]).map((i) => (
                    <g key={i} transform={`translate(${i * 14} ${i ? 5 : 0}) scale(${i ? 0.14 : 0.28})`}>
                      <g className="hnroom-pulse">{icon('hug')}</g>
                    </g>
                  ))}
                </g>
              </g>
            )}
          </g>
        )}
      </g>
      <g transform={outing ? 'translate(198 312) scale(1.12) translate(-197 -327)' : undefined}>
        <FlatCat call={catCall} night={night} />
      </g>
    </svg>
  )
}
