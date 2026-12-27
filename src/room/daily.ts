import * as T from 'three'
import { Clay, group, ivory, sage, yolk } from './models'
import type { Avatar } from './avatar'
import type { Activity } from '../lib/routines'

const { sin, cos, PI } = Math
const smooth = T.MathUtils.smoothstep
function envelope(time: number, start: number, peak: number, hold: number, end: number) {
  return smooth(time, start, peak) * (1 - smooth(time, hold, end))
}

function novel(upper: T.Group) {
  const b = new Clay(),
    book = group(upper)
  for (const sign of [-1, 1]) {
    const s = sign * 0.19
    b.box('#b57851', [s, -0.053, 0], [0.401, 0.05, 0.52], 0.019, [0, 0, s])
    b.box('#fff0cc', [s, -0.008, 0], [0.363, 0.067, 0.486], 0.015, [0, 0, s])
    for (let i = 0; i < 5; i++)
      b.box(
        i === 0 ? '#97664b' : '#bea27b',
        [s, 0.033, 0.155 - i * 0.072],
        [i === 0 ? 0.145 : 0.262, 0.008, 0.012],
        0,
        [0, 0, s],
      )
  }
  b.box('#986549', [0, -0.069, 0], [0.061, 0.058, 0.514], 0.019)
  b.box('#9b4339', [0.038, 0.011, -0.242], [0.057, 0.014, 0.164], 0.005)
  b.flush(book)
  const page = group(book, 0, 0.015, 0)
  b.box(ivory, [0.181, 0, 0], [0.359, 0.014, 0.466], 0.006)
  b.flush(page)
  return { book, page }
}
function laptop(upper: T.Group) {
  const b = new Clay(),
    computer = group(upper)
  b.box('#9f9fa1', [0, 0, 0], [0.85, 0.039, 0.593], 0.018)
  b.box('#48454a', [0, 0.021, 0.064], [0.748, 0.011, 0.272])
  b.box('#aba6a2', [0, 0.021, -0.168], [0.276, 0.019, 0.162], 0.011)
  b.box('#c4c3c1', [0, 0.224, 0.343], [0.844, 0.49, 0.041], 0.019, [0.259, 0, 0])
  b.box('#64778a', [0, 0.224, 0.318], [0.799, 0.446, 0.014], 0, [0.259, 0, 0])
  b.star(ivory, [0, 0.232, 0.37], 0.125)
  b.flush(computer)
  return computer
}
function headphones(head: T.Group) {
  const phones = group(head),
    b = new Clay()
  b.line(
    '#3d3934',
    Array.from({ length: 11 }, (_, i): [number, number, number] => [
      0.65 * cos((i * PI) / 10),
      0.73 * sin((i * PI) / 10),
      -0.023,
    ]),
    0.048,
  )
  for (const sign of [-1, 1]) {
    b.pot('#39312e', [sign * 0.601, 0, 0.018], 0.216, 0.216, 0.145, [0, 0, PI / 2])
    b.pot('#c49a65', [sign * 0.68, 0, 0.018], 0.183, 0.183, 0.041, [0, 0, PI / 2])
    b.pot('#4f574e', [sign * 0.707, 0, 0.018], 0.151, 0.151, 0.041, [0, 0, PI / 2])
    b.ball('#ded6be', [sign * 0.738, 0.04, 0.014], 0.014, 0.062, 0.04)
  }
  b.flush(phones)
  return phones
}
function porcelain(upper: T.Group) {
  const b = new Clay(),
    cup = group(upper)
  b.pot(sage, [0, 0, 0], 0.171, 0.123, 0.284)
  b.pot(ivory, [0, 0.126, 0], 0.177, 0.174, 0.044)
  b.pot('#915836', [0, 0.152, 0], 0.145, 0.145, 0.009)
  b.line(
    sage,
    [
      [0.127, 0.107, 0],
      [0.239, 0.067, 0],
      [0.233, -0.08, 0],
      [0.133, -0.088, 0],
    ],
    0.026,
  )
  b.daisy([0, 0, 0.149], 0.071, ivory)
  b.flush(cup)
  b.line(
    '#f4e8d8',
    [
      [0, 0.159, 0],
      [0.031, 0.247, 0],
      [-0.032, 0.319, 0],
      [0.015, 0.383, 0],
    ],
    0.012,
  )
  const vapour = b.flush(cup, false)
  vapour.material.transparent = true
  vapour.material.depthWrite = false
  return { cup, vapour }
}
function score(upper: T.Group) {
  const b = new Clay()
  for (const sign of [-1, 1]) {
    b.ball(yolk, [sign * 0.071, 0.035 * sign, 0], 0.062, 0.045, 0.038, [0, 0, 0.38])
    b.pot(yolk, [sign * 0.071 + 0.047, 0.035 * sign + 0.101, 0], 0.014, 0.014, 0.202)
  }
  b.box(yolk, [0.048, 0.194, 0], [0.177, 0.052, 0.022], 0.009, [0, 0, 0.46])
  return b.flush(upper, false)
}

function duvet(root: T.Group, side: number) {
  const b = new Clay(),
    quilt = group(root)
  const linen = side < 0 ? '#a97664' : '#718172'
  b.box(linen, [0, 0.257, 0.377], [1.23, 0.691, 1.747], 0.241)
  for (let i = -1; i <= 1; i++) b.box(linen, [0.368 * i, 0.477, 0.391], [0.431, 0.287, 1.455], 0.141)
  b.box(side < 0 ? '#ddbb9d' : '#b7b199', [0, 0.347, -0.327], [1.19, 0.64, 0.331], 0.15)
  b.box('#f1e1cf', [0, 0.645, -0.278], [1.042, 0.047, 0.049], 0.021)
  b.flush(quilt)
  return quilt
}

// The desk laptop is furniture. Place an unlit display over it only while in use.
export function deskDisplay(parent: T.Group) {
  const laptop = group(parent, -2.482, 0, 1.401),
    b = new Clay()
  laptop.rotation.y = -0.233
  const screen = group(laptop, -0.211, 1.089, 0)
  screen.rotation.z = 0.174
  b.box('#909ba1', [0, 0, 0], [0.006, 0.335, 0.544])
  b.box('#f2e4d0', [0.004, 0.016, -0.029], [0.005, 0.227, 0.372])
  b.box('#c6bbad', [0.008, 0.016, -0.166], [0.004, 0.227, 0.094])
  for (let i = 0; i < 5; i++)
    b.box(
      i === 0 ? '#856653' : '#a69786',
      [0.008, 0.089 - 0.031 * i, -0.057 + (i % 2) * 0.018],
      [0.004, 0.012, i % 2 ? 0.204 : 0.177],
    )
  b.flush(screen, false)
  b.box('#272b29', [0.013, -0.035, 0.052], [0.007, 0.023, 0.007])
  const caret = b.flush(screen, false)
  return (active: boolean, t: number) => {
    laptop.visible = active
    caret.visible = t % 1 < 0.63
  }
}

// Coordinates in the room, independent of the stage used for shared memories.
// The second instance of an activity gets a different seat or floor position.
export function dailyPose(parent: T.Group, a: Avatar) {
  const { root, hips, upper, head, limbs, contact, glance, side } = a
  const { book, page } = novel(upper),
    computer = laptop(upper),
    phones = headphones(head)
  const { cup, vapour } = porcelain(upper),
    note = score(upper)
  const quilt = duvet(root, side)
  const cameraTarget = new T.Vector3(),
    point = new T.Vector3()
  let canTurn = 0
  function lookToward(partner: T.Vector3, t: number) {
    const weight = canTurn * envelope((t + (side < 0 ? 0.54 : 0)) % 15.51, 6.57, 7.83, 8.98, 10.18)
    if (weight <= 0) return
    const direction = upper.worldToLocal(point.copy(partner))
    const target = T.MathUtils.clamp(Math.atan2(direction.x, direction.z), -0.85, 0.85)
    head.rotation.y = T.MathUtils.lerp(head.rotation.y, target, weight)
    head.rotation.x += weight * (-0.082 - head.rotation.x)
  }
  function hide() {
    book.visible =
      page.visible =
      computer.visible =
      phones.visible =
      cup.visible =
      note.visible =
      quilt.visible =
        false
  }
  function pose(activity: Activity, second: boolean, time: number) {
    const seated = activity === 'read' || activity === 'work'
    const typing = activity === 'work',
      reading = activity === 'read',
      nap = activity === 'nap',
      listening = activity === 'music',
      tea = activity === 'tea'
    const desk = typing && !second
    const t = time * (side < 0 ? 0.969 : 1.042) + (side < 0 ? 0.35 : 1.47)
    const breath = sin(t * 1.64 + 0.15 * sin(0.38 * t))
    const phase = (t + 4.3) % 12.7
    const pause = envelope(phase, 7.75, 8.9, 10.1, 11.48)
    const sip = tea ? envelope(t % 8.29, 1.66, 2.94, 4.19, 5.63) : 0
    const beat = sin(t * 4.85),
      sway = sin(t * 2.425)
    if (root.parent !== parent) parent.add(root)
    root.scale.setScalar(typing ? 0.681 : nap ? 0.641 : 0.685)
    root.rotation.set(0, 0, 0)
    hips.rotation.set(0, 0, 0)
    hips.position.set(0, 0.807, 0)
    upper.rotation.set(0.016 * breath, 0.012 * cos(t), 0.014 * breath)
    upper.scale.y = 1 + 0.014 * breath
    head.rotation.set(-0.153 + 0.031 * breath, 0.125 * sin(0.642 * t), 0.039 * sin(1.254 * t))
    contact.material.opacity = 0.49
    contact.scale.set(1.412, 1.074, 1)
    contact.position.y = 0.006
    book.visible = page.visible = reading
    computer.visible = typing && second
    phones.visible = note.visible = listening
    cup.visible = tea
    quilt.visible = nap
    canTurn = nap ? 0 : listening ? 0.64 : 1 - sip
    if (seated) {
      const y = desk ? 0.563 : 0.469
      root.position.set(desk ? -1.957 : second ? -0.466 : -0.354, y, desk ? 1.451 : second ? 2.473 : 1.561)
      root.rotation.y = desk ? -1.372 : 1.32 + (second ? 0.129 : -0.124)
      hips.position.y = 0.131
      const lean = desk ? 0.225 - 0.169 * pause : reading ? -0.083 + 0.047 * breath : 0.072
      upper.rotation.x = lean
      upper.rotation.y = desk ? -0.052 + 0.334 * pause : -0.084 * pause
      head.rotation.set(
        (desk ? 0.034 : 0.204) + 0.031 * breath - 0.225 * pause,
        (desk ? 0.401 : -0.119) + (desk ? 0.515 : -0.516) * pause + 0.058 * sin(t),
        0.044 * sin(0.798 * t),
      )
      glance(t, false, 0.021 * sin(t * 1.44))
      for (const joint of limbs) {
        const sign = joint.sign
        const rock = 0.095 * sin(t * 1.81 + sign) * (1 - 0.79 * pause)
        joint.step(-1.472, 1.402 + rock, sign * 0.103, rock - 0.043)
      }
      if (reading) {
        const turn = smooth((t + 1.09) % 7.26, 3.81, 5.02)
        const flipping = sin(PI * turn)
        book.position.set(0, 0.291 + 0.017 * breath - 0.073 * pause, 0.582 + 0.053 * pause)
        book.rotation.x = -0.439 + 0.133 * pause + 0.023 * sin(t)
        book.rotation.z = 0.054 * sin(t * 0.733)
        page.rotation.z = 0.18 + (PI - 0.36) * turn
        for (const { sign, reach } of limbs) {
          const fold = sign > 0 ? flipping : 0
          reach(sign * (0.361 - 0.262 * fold), book.position.y + 0.018 + 0.201 * fold, 0.545 - 0.073 * fold)
        }
      } else {
        computer.position.set(0, 0.131, 0.516)
        computer.rotation.x = -0.077
        for (const { sign, reach } of limbs) {
          const tap = (0.5 + 0.5 * sin(t * 13.76 + sign * 1.4)) * (1 - pause)
          const lateral = sign * (0.169 + 0.037 * cos(t * 3.53 + sign))
          if (desk) {
            // Keys on the fixed desk stay put during a glance, unlike the lap computer.
            point.set(
              -2.47 + 0.028 * sin(4.41 * t + sign) + 0.059 * pause,
              0.983 + 0.024 * tap + 0.021 * pause,
              1.408 + 0.685 * lateral,
            )
            upper.worldToLocal(point)
            reach(point.x, point.y, point.z)
          } else
            reach(
              lateral,
              0.224 + 0.04 * tap + 0.067 * pause,
              0.557 + 0.051 * sin(4.41 * t + sign) - 0.144 * pause,
            )
        }
      }
    } else if (nap) {
      root.position.set(-1.496, 0.745, second ? -0.59 : -1.5)
      root.rotation.y = PI / 2
      hips.position.y = 0.291
      hips.rotation.x = -PI / 2 + 0.099
      upper.rotation.x = 0.075 - 0.017 * breath
      upper.rotation.z = -0.021
      quilt.scale.y = 1 + 0.012 * breath
      head.rotation.set(0.079 + 0.029 * breath, -0.475 + 0.045 * sin(t * 0.48), 0.112)
      glance(t, true)
      contact.position.y = 0.037
      contact.scale.set(1.35, 3.15, 1)
      for (const { sign, step, reach } of limbs) {
        step(sign > 0 ? -0.32 : -0.174, sign > 0 ? 0.558 : 0.187, 0.093 * sign, 0.343)
        reach(sign * 0.26, 0.413, 0.412)
      }
    } else if (tea) {
      root.position.set(second ? 0.74 : 1.44, 0.037, second ? 2.22 : 0.806)
      root.rotation.y = second ? 1.332 : 0.472
      upper.rotation.z = 0.034 * sin(0.827 * t)
      head.rotation.x = -0.107 + 0.167 * sip - 0.132 * pause + 0.036 * breath
      head.rotation.y = 0.19 * sin(0.71 * t) * (1 - sip) + 0.37 * pause
      cup.position.set(0, 0.401 + 0.491 * sip + 0.015 * breath, 0.567 + 0.059 * sip)
      cup.rotation.x = -0.374 * sip
      vapour.material.opacity = (1 - sip) * (0.4 + 0.2 * breath)
      vapour.scale.y = 0.78 + 0.18 * breath
      glance(t, sip > 0.867)
      for (const { sign, step, reach } of limbs) {
        step(-0.083, 0.156, 0.095 * sign, 0)
        reach(0.19 * sign, cup.position.y - 0.037, cup.position.z - 0.078)
      }
    } else {
      root.position.set(second ? 0.46 : 1.68, 0.005, second ? -1.16 : -1.27)
      root.rotation.y = second ? 1.217 : 0.29
      hips.position.x = 0.044 * sway
      hips.position.y = 0.789 + 0.02 * beat
      upper.rotation.z = 0.105 * sway
      upper.rotation.y = 0.11 * cos(t * 2.425)
      head.rotation.set(-0.132 + 0.093 * beat, -0.243 * sway, 0.088 * sin(t * 2.425 - 0.28))
      glance(t, sin(0.942 * t) > 0.74)
      const pulse = (t * 0.52) % 1
      note.position.set(0.65 + 0.12 * sin(pulse * PI), 1.716 + 0.503 * pulse, 0)
      note.scale.setScalar(sin(PI * pulse))
      note.rotation.set(-0.328, 0.346, -0.18 + 0.55 * pulse)
      for (const { sign, step, reach, swing } of limbs) {
        step(-0.136 + 0.032 * beat, 0.227 - 0.065 * beat, sign * 0.175 + 0.052 * sway, 0)
        if (sign === 1) reach(0.574, 0.992 + 0.08 * beat, 0.107)
        else swing(-0.32 - 0.4 * sin(t * 2.425), sign * (0.381 + 0.108 * beat), -0.49 - 0.069 * beat)
      }
    }
    return upper.localToWorld(cameraTarget.set(0, 0.841, 0))
  }
  return { pose, hide, lookToward }
}
