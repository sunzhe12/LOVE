import { useId, type ReactNode } from 'react'
import type { Look } from '../lib/life'
import type { Action } from '../lib/model'
import type { Activity, Daily } from '../lib/routines'
import { hairColor, outfitColor } from './palette'

// Coordinates are the projection of the seat (or standing hip) on the
// 400-unit cover. Alternate seats let two people pick the same pastime.
type Seat = readonly [x: number, y: number]
const sofa: Seat = [149, 266]
const seats: Record<Activity, readonly [Seat, Seat]> = {
  work: [[102, 246], sofa],
  read: [sofa, [112, 282]],
  tea: [
    [211, 282],
    [158, 289],
  ],
  music: [
    [282, 256],
    [246, 243],
  ],
  nap: [
    [188, 212],
    [153, 226],
  ],
}
function seat(daily: Daily, i: number) {
  return seats[daily[i]][i === 1 && daily[0] === daily[1] ? 1 : 0]
}

export function studioCamera(daily?: Daily, focus?: 0 | 1) {
  if (!daily || focus === undefined) return { x: 200, y: 200, zoom: 1 }
  const [cx, cy] = seat(daily, focus)
  const nap = daily[focus] === 'nap'
  return { x: Math.max(105, cx - (nap ? 12 : 0)), y: cy - (nap ? 6 : 15), zoom: 1.95 }
}

function Daisy() {
  return (
    <g>
      {[0, 60, 120].map((a) => (
        <ellipse key={a} rx="1.42" ry="3.8" fill="#fff3de" transform={'rotate(' + a + ')'} />
      ))}
      <circle r="1.6" fill="#d49543" />
    </g>
  )
}

type Props = {
  look: Look
  side: number
  action?: Action
  daily?: Daily
  treat?: ReactNode
  feeling?: string
  zoom: number
}
type FaceProps = {
  lookingDown: boolean
  id: string
  girl: boolean
  closed: boolean
  music: boolean
  turn: number
}
function Face({ id, girl, closed, music, turn, lookingDown }: FaceProps) {
  const hair = 'url(#' + id + 'hair)'
  const skin = 'url(#' + id + 'skin)'
  return (
    <g fill={hair}>
      {girl ? (
        <g transform="translate(0 -13)">
          <path fill="#ce9972" d="M-7-1Q-2-7 7-1V2H-7Z" />
          <ellipse rx="7" ry="5.9" cy="-4" />
          <path
            d="M-5-4Q-3-9 3-8M-1-3Q2-7 5-6"
            fill="none"
            stroke="#e9b693"
            opacity=".28"
            strokeLinecap="round"
            strokeWidth=".68"
          />
        </g>
      ) : (
        <path d="M-6-12Q-11-18-8-19Q-4-19-1-15C2-20 6-19 8-19Q4-16 4-13Z" />
      )}
      <ellipse cy="-2" rx="16.5" ry="15.6" />
      {girl && <path d="M-15-4Q-21 13-11 16L-8 8L9 8L12 15Q20 14 16-4Z" />}
      {[-1, 1].map((s) => (
        <g key={s}>
          <ellipse cx={s * 14.6} cy="2.3" rx="2.5" ry="3.35" fill={skin} />
          {girl && <circle cx={s * 15.2} cy="5" r="1.22" fill="#efba74" />}
        </g>
      ))}
      <path d="M-14-3Q-14-14 0-14Q14-14 14-3C16 8 11 13 0 13C-10 13-16 9-14-3Z" fill={skin} />
      <path
        d={
          girl
            ? 'M-16 2Q-19-13-3-15C8-18 18-10 15 4Q12 0 11-7C7-3 1-3-1-5L1-9Q-5-2-9-4L-7-7Q-11-4-13-5L-14 2Z'
            : 'M-16 3C-21-15-1-20 10-13Q17-11 17-2L14-4L13 3L11-5C7-1 2-4 2-4L6-8C1-4-2-3-6-5L-4-8Q-7-5-12-6L-15 3Z'
        }
      />
      <path
        d="M-12-8Q-10-13-5-14M-8-9Q-5-14 1-14M3-14Q9-14 12-10"
        stroke="#ead3bc"
        strokeLinecap="round"
        strokeWidth=".85"
        fill="none"
        opacity=".2"
      />
      <g transform={'translate(' + turn + (lookingDown ? ' 1.45) scale(.93 .88)' : ' 0)')}>
        {[-1, 1].map((s) => (
          <g key={s} transform={'translate(' + s * 5.1 + ' 0)'}>
            <ellipse cx={s * 3} cy="5.7" rx="2.8" ry="1.44" fill="#d9776c" opacity=".48" />
            <path
              d="M-2-1.6Q0-3 2-1.8"
              fill="none"
              stroke="#5c4033"
              strokeLinecap="round"
              strokeWidth=".92"
            />
            {closed ? (
              <path
                d="M-2 2Q0 3.6 2 2"
                stroke="#362119"
                fill="none"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            ) : (
              <g transform="translate(0 2.1)">
                <g className="hnr-blink">
                  <ellipse rx="1.6" ry="2.12" fill="#38251f" />
                  <circle cx=".43" cy="-.85" r=".56" fill="#fff7e7" />
                  {girl && (
                    <path
                      d={'M' + s + '-1l' + s + '-.74'}
                      stroke="#402d25"
                      strokeWidth=".85"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              </g>
            )}
          </g>
        ))}
        <path d="M-.6 4.3q.6.6 1.1 0" fill="none" stroke="#cc8f6b" strokeWidth=".82" />
        <path
          d="M-1.94 7.25q1.94 1.9 3.88 0"
          fill="none"
          stroke="#8a4b3d"
          strokeLinecap="round"
          strokeWidth=".96"
        />
      </g>
      {girl && (
        <g transform="translate(-10 -9.5)">
          <Daisy />
        </g>
      )}
      {music && (
        <g>
          <path d="M-17 2C-20-24 20-24 17 2" fill="none" stroke="#242329" strokeWidth="2.4" />
          {[-1, 1].map((i) => (
            <g key={i} transform={'translate(' + i * 16 + ' 2)'}>
              <rect x="-3" y="-5" rx="2.6" width="6.2" height="10" fill="#1f2023" />
              <ellipse rx="2" ry="4" cx={0.92 * i} fill="#817a72" />
            </g>
          ))}
        </g>
      )}
    </g>
  )
}

function Book() {
  return (
    <g transform="translate(5 -10) rotate(-8)">
      <path d="M-11-5L0-1 11-5V6L0 10-11 6Z" fill="#885436" />
      <path d="M-11-7Q-7-8 0-3Q5-8 11-7V-4L0-.6-11-4Z" fill="#f3e1c4" />
      <path d="M-10-4L0 0 10-4V5L0 8-10 5Z" fill="#a66b43" />
      <path d="M0 0V8M-7 0l4 1M3 1l4-1" stroke="#dfb67f" />
      <g className="hnr-page">
        <path d="M0-1Q2-9 10-8L9-4Z" fill="#fff5db" />
      </g>
    </g>
  )
}
function Tea() {
  return (
    <g transform="translate(0 -10)">
      <g className="hnr-swirl" stroke="#fffcf2" opacity=".68" strokeWidth=".9" fill="none">
        <path d="M-2-5q3-2 0-5M2-6q3-2 1-5" />
      </g>
      <path d="M-6-3Q-7 8 0 7Q7 8 6-3Z" fill="#eee0cd" />
      <path d="M5-2Q12-3 6 4" fill="none" stroke="#decbb7" strokeWidth="1.6" />
      <ellipse cy="-3" rx="5.7" ry="2.1" fill="#875741" stroke="#fff2db" />
      <path d="M-5 3Q2 5 6 2" fill="none" stroke="#a98968" strokeWidth="1.2" />
    </g>
  )
}
function Laptop() {
  return (
    <g transform="translate(7 -7)">
      <path d="M-14 5L-3 11 12 7 2 2Z" fill="#c9c3bd" />
      <path d="M-3 11L-3-2 14-5 12 8Z" fill="#89847f" />
      <path d="M-3-2L13-5" stroke="#cec6bf" strokeWidth="1.3" />
      <circle cx="5" cy="2.4" r="1.6" fill="#e9e4db" />
    </g>
  )
}

function Avatar({ look, side, action, daily, treat, feeling, zoom }: Props) {
  const id = useId()
  const hair = hairColor[look.hair],
    cloth = outfitColor[look.outfit]
  const index = side < 0 ? 0 : 1,
    girl = side < 0
  const task = daily?.[index],
    extra = index === 1 && daily?.[0] === task
  const hug = !daily && action === 'hug',
    dance = !daily && action === 'dance',
    walk = !daily && action === 'walk'
  const photo = !daily && action === 'photo',
    picnic = !daily && action === 'picnic',
    rest = !daily && action === 'rest'
  const nap = task === 'nap',
    work = task === 'work',
    music = task === 'music',
    tea = task === 'tea',
    read = task === 'read'
  const desk = work && !extra
  const sit = picnic || rest,
    lounge = read || (work && extra)
  const gap = hug ? 14 : sit || photo ? 19 : dance ? 26 : 22
  const [x, y] = daily ? seat(daily, index) : [200 + gap * side, 288 - (sit ? 8 : 19)]
  const headX = desk ? 2 : hug ? side * 2 : lounge ? 1.4 : 0
  const headAngle = desk ? -15 : hug ? -side * 7 : rest ? -side * 12 : music ? -5 : read ? 7 : 0
  const shade = 'url(#' + id + 'cloth)'
  const sleeve = girl ? '#e6dece' : cloth
  const skin = 'url(#' + id + 'skin)'
  // Wrist and elbow anchors use the same coordinate system as the props.
  function arm(i: number): [number, number, number, number, string?, number?] {
    const alternate = i < 0 ? 0 : -0.46
    if (desk) return [-17 + i * 3, -19 - i * 2, -10 + i * 3, -9, 'hnr-type', i < 0 ? 0 : -0.28]
    if (work) return [8 + i * 7, -8, i * 11.5, -6, 'hnr-type', i < 0 ? 0 : -0.28]
    if (read) return [5 + i * 10, -8, i * 11.5, -6]
    if (tea) return [i * 6, -10, i * 11.5, -6, 'hnr-sip', girl ? 0 : -3.5]
    if (music) return [i * 16, -23, i * 17, -12, 'hnr-arms', alternate]
    if (dance || (photo && i === side)) return [i * 21, -25, i * 16, -18, 'hnr-arms', alternate]
    if (hug) return [-i * 6, -5, i * 11.5, -6]
    if (i !== side && ((!action && !daily) || photo)) return [i * 19, -7, i * 11.5, -6]
    return [i * 12, nap ? -4 : -1, i * 11.5, -6, walk ? 'hnr-swing' : undefined, alternate]
  }
  return (
    <g transform={'translate(' + x + ' ' + y + ')'} data-flat-actor={index} data-flat-activity={task}>
      <defs>
        <radialGradient id={id + 'skin'} cx="65%" cy="42%" r="63%">
          <stop stopColor="#ffe7d1" />
          <stop offset=".55" stopColor="#f3d4b7" />
          <stop offset="1" stopColor="#bd8c72" />
        </radialGradient>
        <radialGradient id={id + 'hair'} cx="65%" cy="28%" r="66%">
          <stop stopColor={hair} />
          <stop offset=".46" stopColor={hair} />
          <stop offset="1" stopColor="#171416" />
        </radialGradient>
        <linearGradient id={id + 'cloth'} x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#4b3732" />
          <stop offset=".48" stopColor={cloth} />
          <stop offset=".9" stopColor={cloth} />
          <stop offset="1" stopColor="#e9d3ba" />
        </linearGradient>
      </defs>
      {nap ? (
        <ellipse cx="-3" cy="4" rx="36" ry="11.2" fill="#130f0d" opacity=".32" transform="rotate(21)" />
      ) : (
        <ellipse
          cx={lounge ? 7 : -3}
          cy={lounge || desk ? 4 : sit ? 8 : 19}
          rx="17.8"
          ry="5.6"
          fill="#120f0f"
          opacity=".33"
        />
      )}
      {feeling && (
        <g
          data-mood={feeling}
          opacity=".75"
          transform={
            'translate(' +
            (nap ? -27 : headX) +
            ' ' +
            (nap ? -40 : -66) +
            ') scale(' +
            (daily ? 1 : 0.8) / Math.sqrt(zoom) +
            ')'
          }
        >
          <circle r="11.5" fill="#fff" opacity=".83" />
          <text textAnchor="middle" fontSize="15" y="5.5">
            {feeling}
          </text>
        </g>
      )}
      <g transform={nap ? 'rotate(-67) scale(.92 .94)' : undefined}>
        <g className={dance ? 'hnroom-dance' : undefined} style={{ animationDelay: girl ? '0s' : '-.34s' }}>
          {[-1, 1].map((s) => {
            const kx = lounge ? 10 : sit ? 4 * s : desk ? -11 : 0
            const fx = lounge ? 12 : desk ? -11 : sit ? 6 * s : 0
            const fy = lounge ? 13 : desk ? 8 : sit ? 7 : 17
            return (
              <g key={s} transform={'translate(' + s * 4.8 + ' 0)'}>
                <g
                  className={walk ? 'hnr-step' : dance ? 'hnr-kick' : undefined}
                  style={{ animationDelay: s === side ? '0s' : walk ? '-.46s' : '-.34s' }}
                >
                  <path
                    d={'M0 -2L' + kx + ' ' + (lounge ? 2 : sit ? 5 : desk ? -1 : 7) + 'L' + fx + ' ' + fy}
                    fill="none"
                    stroke={girl ? '#d8b79b' : '#414045'}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="7.7"
                  />
                  <g transform={'translate(' + fx + ' ' + fy + ')'}>
                    <path d="M-3.35-4H3.35V1H-3.35Z" fill={girl ? '#efe6d8' : '#6c6966'} />
                    <rect x="-4.3" y="-1.9" width="9.1" height="5.8" rx="2.35" fill="#e6d7bf" />
                    <path d="M-3.3 2.55H4" stroke="#997359" strokeLinecap="round" strokeWidth="1.5" />
                  </g>
                </g>
              </g>
            )
          })}
          <g className={music ? 'hnr-rock' : walk ? 'hnr-walk' : undefined}>
            <g
              className="hnroom-breathe"
              style={{
                animationDelay: girl ? '-.78s' : '-1.62s',
                animationDuration: girl ? '3.3s' : '3.8s',
              }}
            >
              <path d="M-8-16Q0-20 8-16L11 1Q0 5-11 1Z" fill={shade} />
              {girl ? (
                <g>
                  <path d="M-10-3L-13 4Q0 8 13 4L10-3Z" fill={shade} />
                  <path d="M-10-14L-6-9L0-14L6-9L10-14Q0-21-10-14" fill="#f4e6d3" />
                  <path d="M-7-14L-5-5M7-14L5-5" stroke={cloth} strokeWidth="2.4" />
                  <g transform="translate(-.5 -5) scale(.58)">
                    <Daisy />
                  </g>
                </g>
              ) : (
                <g>
                  <path d="M-8-15Q0-8 8-15M-10-2Q0 1 10-2" stroke="#f1e6d6" fill="none" strokeWidth="1.2" />
                  <path d="M-9-6Q0-3 9-6" fill="none" stroke="#efe6d4" opacity=".5" strokeWidth="1" />
                </g>
              )}
              {[-1, 1].map((i) => {
                const [handX, handY, elbowX, elbowY, animation, delay = 0] = arm(i)
                return (
                  <g key={i} className={animation} style={{ animationDelay: delay + 's' }}>
                    <path
                      d={'M' + i * 7 + '-13L' + elbowX + ' ' + elbowY + 'L' + handX + ' ' + handY}
                      fill="none"
                      stroke={sleeve}
                      strokeWidth="6.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx={handX} cy={handY} r="3.1" fill={skin} />
                  </g>
                )
              })}
              <g transform={'translate(' + headX + ' -30) rotate(' + headAngle + ')'}>
                <g className={work ? 'hnr-think' : music ? 'hnr-beat' : read ? 'hnr-read' : undefined}>
                  <Face
                    lookingDown={work || read}
                    girl={girl}
                    id={id}
                    closed={nap || hug || rest || music}
                    music={music}
                    turn={desk ? -5 : lounge ? 2 : daily ? 0 : -side * 1.7}
                  />
                </g>
              </g>
              {treat}
              {read && <Book />}
              {work && extra && <Laptop />}
              {tea && (
                <g className="hnr-sip" style={{ animationDelay: girl ? '0s' : '-3.5s' }}>
                  <Tea />
                </g>
              )}
              {nap && (
                <g>
                  <path d="M-13-7Q-1-13 14-7L14 13Q1 21-13 12Z" fill="#595250" />
                  <path d="M-13-7Q0-10 14-7" fill="none" stroke="#887868" strokeWidth="4.6" />
                  <path d="M-6-5V13M1-6V15M8-5V13" stroke="#716661" opacity=".58" strokeWidth="1.15" />
                </g>
              )}
            </g>
          </g>
          {desk && (
            <g>
              <path d="M-1 5Q-2-9 1-10L12-14Q15-15 15-11L14 1L7 5Z" fill="#232121" />
              <path d="M-9-3Q-14-10-17-4" fill="none" stroke="#817974" strokeWidth="1.1" />
            </g>
          )}
        </g>
      </g>
    </g>
  )
}

export function FlatCast({
  appearance,
  action,
  daily,
  treat,
  feelings,
  zoom,
}: {
  feelings?: string[]
  zoom: number
  appearance: readonly Look[]
  action?: Action
  daily?: Daily
  treat?: (left: boolean) => ReactNode
}) {
  const order = daily && seat(daily, 0)[1] > seat(daily, 1)[1] ? [1, 0] : [0, 1]
  return (
    <g>
      <style>{`
 @keyframes hnr-blink{0%,44%,49%,100%{transform:scaleY(1)}46%{transform:scaleY(.08)}}
 @keyframes hnr-rock{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
 @keyframes hnr-beat{50%{transform:translateY(1px) rotate(-6deg)}}
 @keyframes hnr-read{0%,100%{transform:rotate(1deg)}33%{transform:translateY(1.4px) rotate(4deg)}82%{transform:rotate(-4deg)}}
 @keyframes hnr-think{0%,50%,100%{transform:translateX(0)}22%{transform:rotate(-3deg)}85%{transform:translateY(-1.2px) rotate(7deg)}}
 @keyframes hnr-type{0%,75%,100%{transform:translateY(0)}30%{transform:translateY(-1.2px)}}
 @keyframes hnr-page{0%,70%,100%{transform:scaleX(1)}85%,98%{transform:scaleX(-1) rotate(-6deg)}}
 @keyframes hnr-sip{0%,49%,86%,100%{transform:translateY(0)}63%,76%{transform:translateY(-8.5px) rotate(7deg)}}
 @keyframes hnr-step{0%,100%{transform:rotate(-12deg)}50%{transform:translateY(-3.5px) rotate(12deg)}}
 @keyframes hnr-kick{50%{transform:rotate(20deg)}}
 @keyframes hnr-swing{50%{transform:translateX(2.3px) rotate(6deg)}}
 @keyframes hnr-walk{50%{transform:rotate(4deg) translateY(-1.2px)}}
 @media(prefers-reduced-motion:no-preference){
 .hnr-blink{animation:hnr-blink 4.6s linear infinite}
 [data-flat-actor="1"] .hnr-blink{animation-duration:3.7s;animation-delay:-1.9s}
 .hnr-step{animation:hnr-step .92s ease-in-out infinite}
 .hnr-walk,.hnr-swing{animation:hnr-walk .92s ease-in-out infinite}
 .hnr-swing{animation-name:hnr-swing}
 .hnr-rock{animation:hnr-rock 1.24s ease-in-out infinite}
 .hnr-arms,.hnr-beat{animation:hnr-beat .62s ease-in-out infinite}
 .hnr-kick{animation:hnr-kick .68s ease-in-out infinite}
 .hnr-read{animation:hnr-read 6s ease infinite}
 .hnr-think{animation:hnr-think 7s ease infinite}
 .hnr-sip{animation:hnr-sip 7.4s ease infinite}
 .hnr-type{animation:hnr-type .56s ease-in-out infinite}
 .hnr-page{animation:hnr-page 5.7s ease-in-out infinite}
 [data-flat-actor="1"] .hnr-page,[data-flat-actor="1"] .hnr-think,[data-flat-actor="1"] .hnr-read,[data-flat-actor="1"] .hnr-rock{animation-delay:-1.88s}
 }`}</style>
      {order.map((i) => (
        <Avatar
          key={i}
          side={i === 0 ? -1 : 1}
          feeling={feelings?.[i]}
          zoom={zoom}
          look={appearance[i]}
          action={action}
          daily={daily}
          treat={!daily && action === 'picnic' ? treat?.(i === 0) : undefined}
        />
      ))}
    </g>
  )
}
