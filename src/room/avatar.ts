import * as T from 'three'
import { Clay, group, ink, ivory, yolk, type Shadow } from './models'
import type { Look } from '../lib/life'
import { hairColor, outfitColor } from './palette'

const dye = '#ffffff'
const blush = '#e8a28e'
const skin = '#f7d9c1'
const trousers = '#4b4445'
const { sin, cos, PI } = Math

function portrait(upper: T.Group, girl: boolean) {
  const head = group(upper, 0, 1.202, 0)
  const b = new Clay(),
    hair = new Clay()
  b.ball(skin, [0, 0, 0], 0.543, 0.52, 0.518)
  b.ball(skin, [0, -0.106, 0.018], 0.505, 0.414, 0.493)
  b.ball('#f1c5ab', [0, -0.107, 0.51], 0.036, 0.03, 0.028)
  b.line(
    '#854839',
    [
      [-0.072, -0.191, 0.499],
      [0, -0.222, 0.496],
      [0.072, -0.191, 0.499],
    ],
    0.014,
  )
  // Hair follows the temples, with a visible part and a different silhouette at the back.
  hair.ball('#ded6d3', [0, 0.105, -0.085], 0.603, 0.566, 0.576)
  if (girl) {
    hair.ball('#e5d8d4', [0, -0.074, -0.21], 0.602, 0.53, 0.435)
    hair.ball(dye, [-0.061, 0.606, -0.258], 0.29, 0.248, 0.275)
    hair.ball('#e4dcdb', [0.035, 0.632, -0.326], 0.227, 0.212, 0.228)
    b.pot('#b16e5f', [-0.034, 0.555, -0.209], 0.253, 0.247, 0.089, [0, 0, 0.075])
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.07
      hair.ball('#fdfafa', [x - 0.061, 0.713, -0.166], 0.066, 0.14, 0.129, [0.65, 0.17, -0.54])
    }
  } else {
    for (let i = -2; i <= 2; i++) {
      const scale = 1 - 0.12 * Math.abs(i)
      hair.ball(
        i % 2 === 0 ? dye : '#ebe8e8',
        [0.189 * i, 0.454 * scale, 0.206 - 0.043 * i * i],
        0.191,
        0.229,
        0.288,
        [-0.24, 0.165 * i, -0.558],
      )
    }
    for (const sign of [-1, 1])
      hair.ball('#efebea', [sign * 0.078, 0.61, -0.043], 0.064, 0.173, 0.051, [0.24, 0, -sign * 0.806])
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const angle = sign * (0.43 + i * 0.55)
      const wave = (s: number, y: number, offset: number): [number, number, number] => [
        s * sin(angle + offset),
        y,
        -s * cos(angle + offset) - 0.085,
      ]
      hair.line(
        i === 1 ? '#ede5db' : '#c0b5af',
        [
          wave(0.206, 0.635, -0.173 * sign),
          wave(0.442, 0.491, -0.125 * sign),
          wave(0.574, 0.28, -0.018 * sign),
          wave(0.586, 0.077, 0),
          wave(0.54, -0.142, 0.064 * sign),
        ],
        0.013,
      )
    }
  }
  // Alternating lock lengths break up the fringe without introducing hair cards.
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.143,
      edge = Math.abs(i - 3)
    const angle = girl ? (i < 3 ? -0.75 : 0.69) : i < 4 ? -0.56 : 0.38
    const length = [0.211, 0.23, 0.202, 0.18, 0.224, 0.217, 0.242][i]
    hair.ball(
      i % 3 ? dye : '#ede7e5',
      [x, 0.402 - 0.014 * edge * edge, 0.401 - 0.023 * edge * edge],
      0.109,
      length,
      0.114,
      [0.39, 0.155 * (i - 3), angle],
    )
  }
  for (const sign of [-1, 1]) {
    const x = 0.206 * sign
    b.ball(skin, [0.522 * sign, -0.075, 0.015], 0.084, 0.108, 0.073)
    b.ball(blush, [0.544 * sign, -0.074, 0.061], 0.039, 0.055, 0.031)
    b.ball(blush, [0.326 * sign, -0.148, 0.384], 0.093, 0.044, 0.024, [0.28, sign * 0.693, 0])
    if (girl) b.ball(yolk, [0.555 * sign, -0.148, 0.064], 0.03)
    hair.ball('#eee6e2', [sign * 0.492, 0.112, 0.156], 0.1, girl ? 0.303 : 0.206, 0.136, [
      0.009,
      0,
      sign * 0.154,
    ])
    if (girl)
      hair.ball('#f8f4f3', [sign * 0.52, -0.114, 0.167], 0.046, 0.228, 0.062, [-0.213, 0, -0.054 * sign])
    hair.line(
      dye,
      [
        [x - 0.074, 0.115, 0.463 + 0.03 * sign],
        [x, 0.129, 0.466],
        [x + 0.068, 0.115, 0.464 - 0.03 * sign],
      ],
      0.013,
    )
  }
  if (girl) b.daisy([-0.411, 0.318, 0.376], 0.124, '#fff4d6')
  b.flush(head)
  const strands = hair.flush(head)
  const eyes = group(head, 0, -0.048, 0),
    closed = group(head)
  for (const sign of [-1, 1]) {
    const x = 0.203 * sign
    b.ball('#332725', [x, 0, 0.481], 0.058, 0.079, 0.036, [0, sign * 0.33, 0])
    b.ball('#674934', [x, -0.028, 0.5], 0.034, 0.032, 0.016, [0, sign * 0.33, 0])
    b.ball('#fffdf6', [x - 0.011, 0.025, 0.518], 0.016)
    if (girl)
      b.line(
        ink,
        [
          [x + 0.068 * sign, 0.049, 0.446],
          [x + 0.025 * sign, 0.031, 0.471],
        ],
        0.011,
      )
  }
  b.flush(eyes)
  for (const sign of [-1, 1]) {
    const x = 0.203 * sign
    b.line(
      ink,
      [
        [x - 0.071, -0.051, 0.475 + sign * 0.029],
        [x, -0.077, 0.477],
        [x + 0.071, -0.051, 0.475 - sign * 0.029],
      ],
      0.017,
    )
  }
  b.flush(closed)
  return { head, eyes, closed, strands }
}

export function avatar(stage: T.Group, girl: boolean, shade: Shadow) {
  const root = group(stage),
    hips = group(root),
    upper = group(hips)
  const { head, eyes, closed, strands } = portrait(upper, girl)
  const b = new Clay()
  b.pot(dye, [0, 0.309, 0], 0.262, 0.318, 0.546)
  b.ball(dye, [0, 0.56, 0], 0.283, 0.124, 0.27)
  if (girl) {
    b.pot(dye, [0, 0.033, 0], 0.29, 0.398, 0.425)
    b.pot('#d3c1ae', [0, -0.128, 0], 0.389, 0.393, 0.018)
    for (const sign of [-1, 1])
      b.box('#ebe3de', [sign * 0.158, 0.436, 0.244], [0.077, 0.315, 0.048], 0.017, [0.187, 0, -0.12 * sign])
  } else {
    b.pot('#f6f1e9', [0, 0.252, 0], 0.304, 0.31, 0.017)
    b.pot('#f6f1e9', [0, 0.209, 0], 0.309, 0.315, 0.017)
    b.pot('#e6e0d8', [0, 0.064, 0], 0.33, 0.319, 0.095)
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.22
      b.pot(dye, [0.323 * sin(a), 0.065, 0.323 * cos(a)], 0.009, 0.009, 0.085)
    }
    b.box('#ede9e1', [0.116, 0.364, 0.255], [0.15, 0.143, 0.04], 0.019, [0.11, 0.4, 0])
  }
  const outfit = [b.flush(upper)]
  b.pot(skin, [0, 0.672, 0], 0.132, 0.133, 0.167)
  b.pot(girl ? ivory : '#e6dacb', [0, 0.636, 0], 0.19, 0.212, 0.059)
  if (girl) {
    for (const sign of [-1, 1]) {
      b.ball(ivory, [0.077 * sign, 0.561, 0.251], 0.095, 0.082, 0.049, [0.446, 0, 0.41 * sign])
      b.ball(yolk, [0.141 * sign, 0.312, 0.287], 0.025)
    }
    b.box('#f7e1ce', [0, 0.182, 0.314], [0.187, 0.123, 0.03], 0.018, [-0.188, 0, 0])
    b.heart('#c97d68', [0, 0.182, 0.341], 0.077)
  } else {
    b.box('#d5a865', [0.124, 0.397, 0.28], [0.044, 0.032, 0.017], 0.006, [0, 0.44, 0])
  }
  b.ball(girl ? '#735858' : trousers, [0, 0.012, 0], 0.305, 0.125, 0.251)
  b.flush(upper)
  const limbs = [-1, 1].map((sign) => {
    const shoulder = group(upper, sign * 0.268, 0.554, 0)
    const sleeve = girl ? ivory : dye
    b.ball(sleeve, [0, -0.153, 0], 0.128, 0.247, 0.126)
    const top = b.flush(shoulder)
    const elbow = group(shoulder, 0, -0.335, 0)
    b.ball(sleeve, [0, -0.088, 0], 0.118, 0.209, 0.116)
    b.pot(girl ? '#eddfcb' : '#e4dfda', [0, -0.227, 0], 0.115, 0.106, 0.101)
    b.pot(girl ? '#c29b79' : '#bfb3a8', [0, -0.252, 0], 0.11, 0.109, 0.019)
    const bottom = b.flush(elbow)
    if (!girl) outfit.push(top, bottom)
    const hand = group(elbow, 0, -0.353, 0)
    b.ball(skin, [0, 0, 0], 0.099, 0.124, 0.102)
    b.ball(skin, [-0.073 * sign, 0.002, 0.048], 0.052, 0.069, 0.058)
    b.flush(hand)
    const thigh = group(hips, sign * 0.159, 0, 0)
    b.ball(girl ? skin : trousers, [0, -0.148, 0], 0.139, 0.273, 0.137)
    b.flush(thigh)
    const knee = group(thigh, 0, -0.357, 0)
    b.pot(girl ? skin : trousers, [0, -0.139, 0], 0.123, 0.101, 0.313)
    b.ball(girl ? skin : trousers, [0, 0, 0], 0.122)
    if (!girl) b.pot('#5f5550', [0, -0.183, 0], 0.124, 0.122, 0.075)
    b.pot(ivory, [0, -0.241, 0], 0.116, 0.109, girl ? 0.194 : 0.109)
    b.pot('#c9aa93', [0, -0.187, 0], 0.119, 0.119, 0.022)
    b.flush(knee)
    const ankle = group(knee, 0, -0.319, 0)
    b.box(girl ? '#aa7358' : '#9b8d7b', [0, -0.026, 0.056], [0.258, 0.162, 0.354], 0.081)
    b.box('#fdf5e6', [0, -0.099, 0.059], [0.264, 0.064, 0.369], 0.031)
    b.ball('#efdebf', [0, -0.037, 0.157], 0.124, 0.071, 0.095)
    for (const z of [0.087, 0.133]) b.pot('#f7f1df', [0, 0.031, z], 0.014, 0.014, 0.171, [0, 0, PI / 2])
    b.flush(ankle)
    // Two-link arm solve. A pole along the side of the body lets the hands
    // stay on the keyboard/book while the head and spine can move freely.
    const target = new T.Vector3(),
      mid = new T.Vector3(),
      pole = new T.Vector3(),
      down = new T.Vector3(0, -1, 0),
      inv = new T.Quaternion()
    function reach(x: number, y: number, z: number) {
      target.set(x, y, z).sub(shoulder.position)
      const distance = Math.max(0.04, target.length())
      const stretch = T.MathUtils.clamp(distance / 0.682, 1, 1.16)
      const d = Math.min(distance / stretch, 0.687)
      const along = (d * d + 0.335 ** 2 - 0.353 ** 2) / (2 * d)
      target.normalize()
      pole.set(sign * 0.58, -1, -0.28)
      pole.addScaledVector(target, -target.dot(pole)).normalize()
      mid
        .copy(target)
        .multiplyScalar(along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, 0.335 ** 2 - along ** 2)))
      target.multiplyScalar(d).sub(mid)
      shoulder.scale.setScalar(stretch)
      shoulder.quaternion.setFromUnitVectors(down, mid.normalize())
      elbow.quaternion
        .copy(inv.copy(shoulder.quaternion).invert())
        .multiply(inv.setFromUnitVectors(down, target.normalize()))
    }
    function swing(lift: number, spread: number, bend: number) {
      shoulder.scale.setScalar(1)
      shoulder.rotation.set(lift, 0, spread, 'ZXY')
      elbow.rotation.set(bend, 0, 0)
    }
    function step(flex: number, bend: number, spread: number, sole: number) {
      thigh.rotation.set(flex, 0, spread, 'ZXY')
      knee.rotation.x = bend
      ankle.rotation.x = sole - flex - bend
    }
    return { sign, hand, shoulder, elbow, thigh, knee, ankle, reach, swing, step }
  })
  const contact = shade(root, [0, 0.005, 0], 1.68, 1.21, 0.62)
  let lastHair = '',
    lastOutfit = ''
  const side = girl ? -1 : 1
  function dress(look: Look) {
    if (lastHair !== look.hair) {
      strands.material.color.set(hairColor[look.hair])
      lastHair = look.hair
    }
    if (lastOutfit !== look.outfit) {
      for (const mesh of outfit) mesh.material.color.set(outfitColor[look.outfit])
      lastOutfit = look.outfit
    }
  }
  function glance(t: number, shut: boolean, aim = 0) {
    const cycle = girl ? 4.7 : 5.9
    const at = (t + (girl ? 0.83 : 2.76)) % cycle
    const focus = aim + 0.011 * sin(2.1 * t + side) * sin(0.67 * t)
    closed.visible = shut
    eyes.visible = !shut
    eyes.rotation.y = focus
    eyes.scale.y = 0.06 + 0.94 * T.MathUtils.smoothstep(Math.abs(at - 0.33), 0.009, 0.104)
  }
  return { root, hips, upper, head, limbs, contact, dress, glance, side }
}
export type Avatar = ReturnType<typeof avatar>
