import * as T from 'three'
import type { Daily } from '../lib/routines'
import { Clay, group, ivory, ink, type Shadow } from './models'

const tau = Math.PI * 2
const { sin, cos } = Math
const { smoothstep, clamp, lerp } = T.MathUtils
const coat = '#e2a359',
  bib = '#fff0d6',
  stripe = '#ad5f33',
  peach = '#db8880'
type Pose = 'listen' | 'wash' | 'sleep' | 'stretch' | 'greet'

// The cat takes the outside edge of the rug around the coffee table,
// passing behind the photo stage on its way to the window. Distances
// along the curve, not elapsed time, drive the four footfalls.
const trail = new T.CatmullRomCurve3(
  [
    [1.73, 2.41],
    [2.07, 2.24],
    [2.55, 1.87],
    [2.82, 1.35],
    [2.958, 0.93],
    [2.962, 0.53],
    [2.941, 0.17],
    [2.763, -0.279],
    [2.386, -0.568],
    [1.67, -0.64],
    [0.85, -0.685],
    [0.19, -0.667],
    [0.098, -1.38],
    [0.19, -1.794],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
)
// A second path keeps the cat on the dry sand and clear of the shop windows.
// It shares pose stops with the home trail, but uses its own length for the gait.
const promenade = new T.CatmullRomCurve3(
  [
    [0.51, 2.65],
    [1.52, 2.51],
    [2.46, 2.03],
    [2.68, 1.29],
    [2.52, 0.56],
    [1.91, -0.21],
    [1.22, -0.254],
    [0.43, -0.25],
    [-0.37, -0.17],
    [-1.05, 0.41],
    [-1.13, 0.92],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
)
const segments = 24
trail.arcLengthDivisions = (trail.points.length - 1) * segments
const stations = trail.getLengths()
const length = trail.getLength()
const promenadeScale = promenade.getLength() / length
const rug = stations[segments],
  corner = stations[2 * segments],
  edge = stations[3 * segments],
  passage = stations[8 * segments]

function floorHeight(x: number, z: number) {
  return 0.005 + 0.029 * smoothstep(2.867 - x, -0.042, 0.042) * smoothstep(z + 0.565, -0.042, 0.042)
}

function catFace(root: T.Group, b: Clay) {
  const head = group(root)
  b.ball(coat, [0, 0, 0], 0.178, 0.154, 0.16)
  b.ball(bib, [0, -0.052, 0.042], 0.174, 0.107, 0.138)
  b.ball(bib, [0, -0.002, 0.134], 0.048, 0.071, 0.033)
  b.ball('#a9554b', [0, -0.039, 0.186], 0.022, 0.014, 0.013)
  for (const side of [-1, 1]) {
    b.ball(ivory, [0.036 * side, -0.062, 0.159], 0.051, 0.041, 0.033)
    b.line(
      stripe,
      [
        [side * 0.137, 0.032, 0.087],
        [side * 0.157, 0.031, 0.069],
        [side * 0.173, 0.049, 0.011],
      ],
      0.009,
    )
    b.line(
      ink,
      [
        [0, -0.049, 0.186],
        [side * 0.016, -0.061, 0.192],
        [side * 0.034, -0.057, 0.193],
      ],
      0.005,
    )
    for (const n of [-1, 1]) {
      b.line(
        '#fff7e6',
        [
          [side * 0.072, -0.058 + n * 0.008, 0.174],
          [side * 0.142, -0.06 + n * 0.016, 0.164],
          [side * 0.229, -0.058 + n * 0.034, 0.143],
        ],
        0.0033,
      )
    }
  }
  for (const i of [-1, 0, 1]) {
    const x = i * 0.046
    b.line(
      stripe,
      [
        [x * 1.25, 0.129, -0.073],
        [x, 0.152 - Math.abs(x) * 0.13, 0.019],
        [x, 0.126 - Math.abs(x) * 0.17, 0.094],
        [x, 0.099 - Math.abs(x) * 0.13, 0.119],
      ],
      0.011,
    )
  }
  b.flush(head)
  const ears = [-1, 1].map((side) => {
    const ear = group(head, side * 0.108, 0.096, -0.018)
    b.pot(stripe, [0, 0.034, 0], 0.009, 0.079, 0.146)
    b.pot(peach, [0, 0.033, 0.025], 0.004, 0.061, 0.119)
    b.flush(ear)
    return ear
  })
  const eyes = group(head, 0, 0.006, 0)
  for (const side of [-1, 1]) {
    b.ball('#352516', [side * 0.077, 0, 0.145], 0.029, 0.036, 0.021)
    b.ball('#fff7e6', [side * 0.077 - 0.006, 0.013, 0.162], 0.008)
  }
  b.flush(eyes)
  return { head, ears, eyes }
}

function kitten(parent: T.Group, shade: Shadow) {
  const root = group(parent)
  root.name = 'house-cat'
  const contact = shade(root, [0, 0.005, 0], 0.56, 0.97, 0.6)
  const body = group(root),
    b = new Clay()
  b.ball(coat, [0, 0, 0], 0.138, 0.142, 0.299)
  b.ball(bib, [0, -0.057, 0.048], 0.119, 0.105, 0.23)
  b.ball(bib, [0, 0.048, 0.169], 0.125, 0.17, 0.129, [0.26, 0, 0])
  for (const z of [-0.139, -0.043, 0.053]) {
    const r = Math.sqrt(1 - (z / 0.299) ** 2)
    b.line(
      stripe,
      [
        [-r * 0.127, 0.051 * r, z + 0.015],
        [-r * 0.09, r * 0.108, z],
        [0, 0.142 * r, z - 0.019],
        [r * 0.09, r * 0.108, z],
        [r * 0.127, 0.051 * r, z + 0.015],
      ],
      0.015,
    )
  }
  b.pot('#9d4036', [0, 0.099, 0.185], 0.127, 0.133, 0.044, [0.49, 0, 0])
  b.ball('#f3bc56', [0, 0.021, 0.294], 0.029, 0.031, 0.027)
  b.flush(body)
  const neck = group(root)
  b.ball(bib, [0, 0.108, 0], 0.108, 0.184, 0.101)
  b.flush(neck)
  const face = catFace(root, b)
  const tail = group(root)
  b.line(
    coat,
    [
      [0, 0, 0],
      [0, 0.048, -0.082],
      [0, 0.151, -0.122],
      [0, 0.226, -0.125],
    ],
    0.043,
  )
  b.ball(coat, [0, 0.226, -0.125], 0.043)
  b.flush(tail)
  const tip = group(tail, 0, 0.226, -0.125)
  b.line(
    stripe,
    [
      [0, 0, 0],
      [0, 0.022, -0.001],
      [0, 0.041, 0.002],
    ],
    0.043,
  )
  b.line(
    coat,
    [
      [0, 0.04, 0.002],
      [0, 0.112, 0.01],
      [0, 0.169, 0.036],
    ],
    0.042,
  )
  b.line(
    stripe,
    [
      [0, 0.169, 0.036],
      [0, 0.19, 0.045],
      [0, 0.208, 0.057],
    ],
    0.042,
  )
  b.line(
    bib,
    [
      [0, 0.208, 0.057],
      [0, 0.228, 0.076],
      [0, 0.243, 0.103],
    ],
    0.041,
  )
  b.ball(bib, [0, 0.243, 0.103], 0.041)
  b.flush(tip)
  const legs = [-1, 1].flatMap((side) =>
    [-1, 1].map((end) => {
      const fore = end > 0,
        l = fore ? 0.149 : 0.163
      const thigh = group(root, side * 0.079, 0, end * 0.162),
        knee = group(thigh, 0, -l, 0),
        foot = group(root)
      b.ball(coat, [0, -0.048, 0], fore ? 0.055 : 0.071, fore ? 0.114 : 0.125, fore ? 0.069 : 0.094)
      b.flush(thigh)
      b.ball(coat, [0, -0.043, 0], 0.041, 0.093, 0.042)
      b.ball(bib, [0, -l + 0.027, 0], 0.04, 0.066, 0.041)
      b.flush(knee)
      b.ball(ivory, [0, 0, 0.011], 0.047, 0.039, 0.065)
      b.flush(foot)
      // A walking cat lands its hind paw close to the print of its forepaw.
      return { end, side, thigh, knee, foot, l, phase: (fore ? 0.24 : 0) + (side === 1 ? 0.5 : 0) }
    }),
  )
  const heart = group(root)
  b.heart('#d47164', [0, 0, 0], 0.14)
  b.flush(heart, false)
  heart.visible = false
  return { root, body, face, legs, tail, tip, contact, heart, neck }
}

type Cat = ReturnType<typeof kitten>
function poseCat(
  cat: Cat,
  t: number,
  pose: Pose,
  envelope: number,
  step: number,
  moving: number,
  looking: number,
  alert: number,
  flatGround: boolean,
) {
  const {
    root,
    body,
    legs,
    face: { head, ears, eyes },
    tail,
    tip,
    contact,
    heart,
  } = cat
  const sleep = pose === 'sleep' ? envelope : 0
  const wash = pose === 'wash' ? envelope : 0
  const stretch = pose === 'stretch' ? envelope : 0
  // Lift the head to sniff the edge of the low coffee table, keeping
  // the cat's chin above the top while the paws pass beneath it.
  const sniff =
    smoothstep(root.position.x, 2.52, 2.83) *
    smoothstep(1.58 - root.position.z, 0, 0.42) *
    smoothstep(root.position.z + 0.54, 0, 0.38)
  const sit = pose === 'wash' || pose === 'listen' || pose === 'greet' ? envelope : 0
  const breathe = sin(t * 2.9)
  const roll = sin(tau * step) * moving
  const bob = 0.009 * cos(tau * step * 2) * moving + 0.005 * breathe
  const chest = 0.014 * sniff + 0.286 + bob + 0.026 * sit - 0.126 * sleep - 0.102 * stretch
  const hips = 0.285 - bob * 0.5 - 0.14 * sit - 0.12 * sleep + 0.038 * stretch
  body.position.y = (chest + hips) / 2
  body.rotation.set(Math.atan2(hips - chest, 0.335), 0.077 * roll, 0.046 * roll)
  body.scale.set(1 + 0.025 * sleep, 1 + breathe * 0.012, 1 + 0.147 * stretch - 0.095 * sleep)
  contact.material.opacity = 0.45 + 0.28 * sleep + 0.13 * sit
  cat.neck.visible = sniff > 0.01
  cat.neck.position.set(0, chest + 0.03, 0.161)
  cat.neck.scale.y = sniff
  const twitch = sin(t * 3.14)
  const lick = wash * (0.5 + 0.5 * sin(7 * t))
  const sway = sin(t * 1.95)
  head.position.set(
    0.016 * roll + 0.042 * wash,
    chest +
      0.145 +
      0.006 * sway -
      0.108 * sleep -
      0.058 * stretch +
      0.04 * alert -
      0.051 * lick +
      0.222 * sniff,
    0.234 + 0.071 * stretch - 0.088 * sleep - 0.029 * sit - 0.06 * sniff,
  )
  head.rotation.set(
    0.045 - 0.22 * sniff - 0.199 * sit + 0.21 * sleep + 0.21 * lick - 0.255 * alert + 0.038 * twitch,
    looking + 0.225 * sway * (1 - moving) - 0.88 * sleep + 0.14 * wash,
    0.087 * sin(t * 1.38) + 0.17 * wash + 0.16 * alert,
  )
  eyes.scale.y = lerp(Math.min(1, 0.08 + Math.abs(sin(t * 1.18 + 0.8)) * 15), 0.117, Math.max(sleep, lick))
  for (const [i, ear] of ears.entries()) {
    const sign = i === 0 ? -1 : 1
    ear.rotation.set(
      -0.12 + sin(i + t * 5) * 0.12 * alert,
      0,
      -sign *
        (0.268 + 0.193 * sleep + 0.035 * breathe + 0.33 * Math.max(0, sin(t * 3.31 + i * 3) - 0.84) * 6),
    )
  }

  const c = cos(root.rotation.y),
    s = sin(root.rotation.y)
  for (const { end, side, thigh, knee, foot, l, phase } of legs) {
    const fore = end > 0
    const f = (phase + step) % 1,
      swing = clamp((f - 0.57) / 0.43, 0, 1)
    const lift = sin(Math.PI * swing)
    const reach = f < 0.57 ? 0.5 - f / 0.57 : -0.5 + smoothstep(swing, 0, 1)
    const grooming = fore && side === 1 ? wash : 0
    const y = fore ? chest : hips
    const z = end * (0.162 + 0.018 * stretch)
    thigh.position.set(side * 0.079, y, z)
    const raise = 0.052 * moving * lift + grooming * (0.18 + 0.072 * lick)
    const stride =
      0.228 * moving * reach +
      (fore ? 0.219 : -0.072) * stretch +
      (fore ? 0.064 : 0.025) * sit +
      grooming * 0.083 +
      0.036 * sleep
    const x = side * 0.079
    const floor = flatGround
      ? 0
      : floorHeight(
          root.position.x + c * x + s * (z + stride),
          root.position.z - s * x + c * (z + stride),
        ) - root.position.y
    foot.position.set(x, 0.04 + raise + floor, z + stride)
    foot.rotation.x = -0.24 * moving * lift - grooming * 0.825
    // Solve equal-length thigh and shin against the planted paw. Front and rear
    // elbows fold in opposite directions when the cat crouches.
    const drop = y - foot.position.y
    const bend = Math.acos(Math.min(1, Math.hypot(stride, drop) / (2 * l)))
    thigh.rotation.x = -Math.atan2(stride, drop) + end * bend
    knee.rotation.x = -end * 2 * bend
  }
  tail.position.set(0, hips + 0.008, -0.224)
  const lower = Math.max(sleep, sit * 0.87)
  tail.rotation.set(
    -0.12 - 0.73 * lower,
    0.3 * sway * (1 - sniff) + 1.33 * lower,
    0.25 * sin(t * 1.65) * (1 - sniff) - 0.1 * roll,
    'YXZ',
  )
  tip.rotation.set(
    0.213 + 0.21 * twitch - 0.547 * lower,
    0.2 * roll,
    0.27 * sin(t * 2.11 + 1) - 0.72 * lower,
  )
  heart.visible = alert > 0.01
  heart.position.set(0, head.position.y + 0.38, 0.175)
  heart.rotation.set(-0.395, 0.785, 0, 'YXZ')
  heart.scale.setScalar(alert)
  heart.rotation.y -= root.rotation.y
}

// The stops are outside all furniture and the partners' stations. A request to
// come over while in the narrow gap beyond the table waits for turning space.
const stops = [corner, passage, length, passage, 0, rug, passage, corner, 0]
const dwell: Record<Pose, number> = { greet: 3.1, wash: 3.6, listen: 2.2, sleep: 5.7, stretch: 2.1 }
export function houseCat(parent: T.Group, shade: Shadow) {
  const cat = kitten(parent, shade)
  const { root } = cat
  const tangent = new T.Vector3()
  let t = 0,
    d = rug,
    target = rug,
    yaw = 0.81,
    progress = 0
  let speed = 0,
    step = 0,
    next = 0
  let pose: Pose = 'listen',
    idle = 0.65,
    poseMix = 1
  let summoned = false,
    attention = 0
  const turn = (a: number, b: number) => Math.atan2(sin(b - a), cos(b - a))
  function update(dt: number, daily?: Daily, outing = false) {
    const route = outing ? promenade : trail
    const gaitScale = outing ? promenadeScale : 1
    t += dt
    attention = Math.max(0, attention - dt)
    const narrow = !outing && d > edge && d < passage
    if (summoned && !dt) {
      // Reduced-motion mode only draws on change. Give a deliberate, still
      // greeting rather than requiring another animation frame to arrive.
      target = d = rug
      yaw = 0.81
      speed = 0
      poseMix = 1
    } else if (summoned && (!narrow || target < d)) {
      target = rug
    }
    if (Math.abs(target - d) < 0.001) {
      if (summoned) {
        idle = 0
        attention = 1.45
        pose = 'greet'
        summoned = false
        next = 0
      }
      idle += dt
      if (idle >= dwell[pose]) {
        const busy = daily?.every((a) => a === 'music')
        // Skip the window when both partners are by the record player.
        do {
          target = stops[next++ % stops.length]
        } while (target === d || (busy && target === length))
        idle = 0
      }
    }
    const delta = target - d
    const resting = Math.abs(delta) < 0.001
    const direction = delta < 0 ? -1 : 1
    const aim = route.getPointAt(clamp((d + direction * 0.018) / length, 0, 1), tangent)
    route.getPointAt(d / length, root.position)
    const look = resting
      ? d === length
        ? -1.86
        : 0.79
      : Math.atan2(aim.x - root.position.x, aim.z - root.position.z)
    const rotation = turn(yaw, look)
    const adjusting = clamp(rotation, -5.7 * dt, 5.7 * dt)
    yaw += adjusting
    root.rotation.y = yaw
    const stride = Math.min(Math.abs(delta), speed * dt)
    const desired = resting ? 0 : Math.min(summoned ? 1.74 : 0.79, Math.sqrt(5 * Math.abs(delta)) + 0.08)
    speed = T.MathUtils.damp(speed, desired * Math.max(0, cos(rotation)), 8, dt)
    d += direction * stride
    if (!resting && Math.abs(target - d) < 0.001) {
      d = target
      idle = 0
      if (!summoned) {
        pose =
          target === 0
            ? 'sleep'
            : target === corner
              ? 'wash'
              : target === length
                ? 'listen'
                : target === rug
                  ? 'stretch'
                  : 'listen'
      }
    }
    const planted = resting && Math.abs(rotation) < 0.5
    poseMix = clamp(poseMix + dt * (planted ? 2.15 : -3.8), 0, 1)
    progress = T.MathUtils.damp(progress, Math.min(1, speed / 0.63 + Math.abs(rotation) * 0.46), 10, dt)
    step = (step + (stride * gaitScale) / 0.4 + Math.abs(adjusting) * 0.39) % 1
    const { x, z } = root.position
    root.position.y = outing ? 0.037 : floorHeight(x, z)
    const watching = turn(yaw, 0.79)
    const alert = attention > 0 ? Math.min(1, attention * 2) : 0
    const gaze = clamp(watching, -0.67, 0.67) * (alert || 0.33)
    poseCat(cat, t, pose, smoothstep(poseMix, 0, 1), step, progress, gaze, alert, outing)
  }
  update(0)
  return {
    root,
    update,
    call() {
      attention = 1
      summoned = true
    },
  }
}
