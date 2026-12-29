import * as T from 'three'
import { Clay, group, canvasTexture, ivory, oak, wood, type Shadow } from './models'
import { groundShade, seeded, surface } from './surfaces'

const { PI, sin, cos } = Math
type Vec = [number, number, number]
type Place = 'garden' | 'camp' | 'cafe' | 'concert'
const front: Vec = [PI / 2, 0, 0]
const mint = '#5e8e76',
  rust = '#bc6049',
  honey = '#dfa45a',
  cream = '#ffedc6'
const charcoal = '#433c42'

// The foreground and the promenade behind the figures remain open in each set.
function base(root: T.Group, place: Place) {
  const b = new Clay()
  groundShade(root, false)
  const grass = place === 'garden' || place === 'camp'
  b.box(
    grass ? '#ac825d' : place === 'cafe' ? '#a67c65' : '#4a4261',
    [0, -0.1, 0],
    [6.28, 0.24, 6.28],
    0.04,
  )
  if (grass) {
    const garden = place === 'garden'
    const rng = seeded(garden ? 154 : 734)
    b.box(garden ? '#a4bc78' : '#739574', [0, -0.004, 0], [6.29, 0.08, 6.29], 0.04)
    for (let i = 0; i < 100; i++) {
      const x = rng() * 5.9 - 2.95,
        z = rng() * 5.9 - 2.95
      if (i % 5 === 0 && (x < -0.7 || z < -0.8 || x > 2.66 || z > 2.7)) {
        for (const side of [-1, 0, 1])
          b.ball(side ? '#779353' : '#99ac63', [x + side * 0.065, 0.102, z], 0.038, 0.136, 0.047, [
            0.18,
            0,
            -side * 0.6,
          ])
      } else
        b.ball(
          i % 2 ? (garden ? '#d3dc95' : '#aec485') : garden ? '#92af6b' : '#63846c',
          [x, 0.035, z],
          0.04 + rng() * 0.096,
          0.009,
          0.064,
        )
    }
  } else {
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const light = (i + j) % 2 === 0
        const shade = place === 'cafe' ? (light ? '#deab80' : '#f3d7ae') : light ? '#645f89' : '#595279'
        b.box(shade, [(i - 3.5) * 0.78, 0.024, (j - 3.5) * 0.78], [0.77, 0.024, 0.77])
      }
  }
  b.flush(root)
}

function fence(b: Clay) {
  for (const y of [0.27, 0.65]) b.box('#e0bc94', [0, y, -2.97], [6.14, 0.12, 0.08])
  for (let i = -7; i <= 7; i++) {
    b.box(ivory, [i * 0.408, 0.42, -2.873], [0.27, 0.79, 0.104], 0.035)
    b.pot(ivory, [i * 0.408, 0.868, -2.873], 0.02, 0.148, 0.148)
  }
}

function cherry(b: Clay, x: number, z: number, s: number) {
  const rng = seeded(916)
  b.pot('#774433', [x, 1.12 * s, z], 0.107 * s, 0.23 * s, 2.2 * s)
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4,
      dx = cos(a) * s,
      dz = sin(a) * s
    const height = (2.12 + 0.21 * i) * s
    b.line(
      '#81523f',
      [
        [x, s * 1.15, z],
        [x + dx * 0.25, height * 0.7, z + dz * 0.28],
        [x + dx * 0.82, height, z + dz * 0.73],
      ],
      0.082 * s,
    )
    for (let j = 0; j < 4; j++) {
      const width = (0.43 + rng() * 0.21) * s
      b.ball(
        ['#ffc4c0', '#f29d9e', '#ffd6d1', '#e68790'][(i + j) % 4],
        [
          x + dx * 0.7 + (0.5 - rng()) * s * 0.73,
          height + rng() * 0.53 * s,
          z + dz * 0.66 + (0.5 - rng()) * s * 0.74,
        ],
        width,
        width * 0.73,
        width * 0.84,
      )
    }
  }
  b.ball('#ffdbd6', [x, 3.25 * s, z], 0.8 * s, 0.6 * s, 0.72 * s)
}

function bloomBox(b: Clay, x: number, z: number) {
  b.box('#d4a17a', [x, 0.19, z], [1.9, 0.32, 0.59], 0.06)
  b.box('#f0c4a4', [x, 0.345, z], [1.98, 0.104, 0.66], 0.03)
  b.box(wood, [x, 0.406, z], [1.84, 0.03, 0.54])
  for (let i = -3; i <= 3; i++) {
    const dx = x + 0.252 * i,
      dz = z + (i % 2 ? 0.09 : -0.12),
      h = i % 2 ? 0.788 : 0.951
    b.pot('#688348', [dx, h / 2 + 0.2, dz], 0.016, 0.016, h - 0.4)
    b.ball('#799657', [dx + 0.063, 0.57, dz], 0.063, 0.148, 0.059, [0, 0, -0.65])
    b.daisy([dx, h, dz], 0.139, i % 2 ? '#ffe6a1' : i % 3 ? '#f0696e' : ivory)
  }
}

function garden(root: T.Group, b: Clay, glimmer: Clay) {
  fence(b)
  cherry(b, -2.09, -1.75, 1)
  cherry(b, 2.26, -2.17, 0.75)
  bloomBox(b, 0.16, -2.37)
  const bed = group(root, -2.57, 0, 1.78)
  bed.rotation.y = PI / 2
  const planter = new Clay()
  bloomBox(planter, 0, 0)
  planter.flush(bed)
  for (let j = 0; j < 4; j++) {
    b.box('#bf8456', [-2.35, 0.45, 0.2 + j * 0.075], [0.52, 0.09, 0.048], 0.009)
    b.box('#cf9264', [-2.58, 0.52 + j * 0.15, 0.18], [0.09, 0.1, 1.48], 0.02)
  }
  for (const z of [-0.39, 0.71]) b.box(wood, [-2.31, 0.232, z], [0.415, 0.4, 0.1], 0.022)
  b.box('#e6ac75', [-2.305, 0.48, 0.168], [0.56, 0.105, 1.49], 0.025)
  for (let i = 0; i < 7; i++) {
    const x = -1.36 + i * 0.31,
      z = 2.87 - i * 0.571
    b.pot('#e6d5ab', [x, 0.047, z], 0.23, 0.24, 0.042, [0, i * 0.57, 0])
  }
  for (const side of [-1, 1]) {
    b.pot(mint, [0.13 + side * 1.14, 1.052, -1.69], 0.054, 0.067, 2.06)
    b.pot('#386450', [0.13 + side * 1.14, 0.13, -1.69], 0.13, 0.17, 0.19)
    b.ball('#ffdb88', [0.13 + side * 1.14, 2.08, -1.69], 0.105)
  }
  b.line(
    mint,
    Array.from({ length: 11 }, (_, i) => [
      0.13 + 1.14 * cos((i * PI) / 10),
      2.046 + 0.947 * sin((i * PI) / 10),
      -1.69,
    ]),
    0.056,
  )
  for (let i = 0; i < 17; i++) {
    const a = (i * PI) / 16,
      x = 0.13 + 1.14 * cos(a),
      y = 2.046 + 0.947 * sin(a)
    b.ball('#598857', [x, y, -1.645], 0.174, 0.11, 0.13, [0, 0, a])
    if (i % 3 === 1) b.daisy([x, y, -1.51], 0.125, '#ffbfb2')
    if (i % 4 === 2) glimmer.ball('#ffedaa', [x, y - 0.15, -1.61], 0.052)
  }
  // A pair of butterflies, moving around the trellis rather than through it.
  const butterflies = [0, 1].map((i) => {
    const wings = new Clay()
    for (const side of [-1, 1]) {
      wings.ball(i ? honey : '#f57876', [side * 0.08, 0.035, 0], 0.089, 0.11, 0.026, [0, 0, -side * 0.49])
      wings.ball(cream, [side * 0.063, -0.033, 0], 0.066, 0.057, 0.029)
    }
    return wings.flush(root)
  })
  return (t: number) => {
    butterflies.forEach((mesh, i) => {
      mesh.position.set(
        0.2 + 1.17 * cos(t * 0.71 + 3 * i),
        1.7 + 0.23 * sin(t * 1.19 + i),
        -1 + 0.31 * cos(t * 0.837 + i),
      )
      mesh.rotation.y = 0.38 + 0.5 * sin(t * 1.5 + i)
      mesh.scale.x = 0.64 + 0.36 * sin(t * 11)
    })
  }
}

function pine(b: Clay, x: number, z: number, s: number) {
  b.pot('#775037', [x, 0.51, z], 0.136, 0.173, 1.0)
  for (let i = 0; i < 3; i++) {
    const w = (0.74 - i * 0.112) * s
    b.pot(['#235740', '#377254', '#589266'][i], [x, (0.942 + 0.62 * i) * s, z], 0.018, w, 1.43 * s)
  }
}
function camp(root: T.Group, b: Clay, glimmer: Clay) {
  pine(b, -2.52, 1.83, 0.92)
  pine(b, -2.56, 0.427, 1.25)
  pine(b, 1.22, -2.54, 1.16)
  pine(b, 2.45, -2.53, 0.86)
  const tent = group(root, -1.1, 0.036, -1.61)
  tent.rotation.y = 0.46
  const cabin = new Clay()
  cabin.box('#ae6536', [0, 0.075, 0], [2.9, 0.14, 1.89], 0.034)
  for (const side of [-1, 1]) {
    cabin.box(side === 1 ? '#e2a055' : '#f4c881', [side * 0.695, 1, 0], [0.09, 2.46, 2.11], 0.039, [
      0,
      0,
      0.638 * side,
    ])
    for (const z of [-1.015, 1.015])
      cabin.box(wood, [side * 0.591, 1.223, z], [0.065, 3.1, 0.074], 0.015, [0, 0, 0.638 * side])
    cabin.box(side === 1 ? rust : '#efca81', [side * 0.464, 0.256, 0.348], [0.74, 0.26, 0.78], 0.119, [
      0,
      0.11 * side,
      0,
    ])
  }
  cabin.box('#c7854f', [0, 1.987, 0], [0.127, 0.138, 2.217], 0.047)
  cabin.pot(cream, [0, 1.561, 0.865], 0.102, 0.178, 0.222)
  cabin.pot(charcoal, [0, 1.791, 0.865], 0.019, 0.018, 0.298)
  cabin.flush(tent)
  for (let i = 0; i < 10; i++) {
    const a = i * 0.2 * PI
    b.ball(
      i % 2 ? '#8e7f73' : '#adb0a7',
      [1.849 + 0.543 * cos(a), 0.117, -1.42 + 0.5 * sin(a)],
      0.209,
      0.131,
      0.145,
      [0, -a, 0],
    )
  }
  for (const sign of [-1, 1])
    b.pot(wood, [1.846, 0.22, -1.418], 0.101, 0.107, 0.866, [PI / 2, 0, sign * 0.684])
  const heat = new Clay()
  heat.ball('#ed6735', [0, 0.33, 0], 0.313, 0.39, 0.29)
  for (let i = -1; i <= 1; i++)
    heat.pot(i ? '#ff923c' : '#ffba42', [i * 0.167, 0.56, 0.056], 0.013, 0.154, i ? 0.674 : 1.08, [
      0,
      0,
      -0.19 * i,
    ])
  heat.ball('#ffe599', [0.073, 0.277, 0.178], 0.183, 0.27, 0.129)
  const flame = heat.flush(root, false)
  flame.position.set(1.85, 0.194, -1.42)
  // Sagging strings of warm lamps.
  const cord: Vec[] = []
  for (let i = 0; i < 15; i++) {
    const x = -2.65 + 0.359 * i,
      y = 2.984 - 0.412 * sin((PI * i) / 14),
      z = -0.047 - 0.134 * i
    cord.push([x, y, z])
    glimmer.ball('#ffde78', [x, y - 0.11, z], 0.067)
    b.pot(charcoal, [x, y - 0.035, z], 0.021, 0.021, 0.082)
  }
  b.line(charcoal, cord, 0.013)
  for (const i of [0, 14]) b.pot(wood, [cord[i][0], 1.54, cord[i][2]], 0.043, 0.054, 3.08)
  const box = group(root, -1.375, 0, 2.09)
  box.rotation.y = 1.26
  const cooler = new Clay()
  cooler.box('#bd5d41', [0, 0.32, 0], [1.012, 0.53, 0.69], 0.09)
  cooler.box(cream, [0, 0.593, 0], [1.046, 0.128, 0.743], 0.045)
  cooler.box('#704031', [0, 0.395, 0.345], [0.21, 0.138, 0.053], 0.014)
  cooler.pot(cream, [0.18, 0.794, 0.18], 0.127, 0.097, 0.284)
  cooler.pot(wood, [0.18, 0.935, 0.18], 0.103, 0.105, 0.013)
  cooler.flush(box)
  return (t: number) => {
    flame.scale.y = 0.99 + 0.12 * sin(9 * t) + 0.08 * cos(17 * t)
    flame.rotation.z = 0.09 * sin(5 * t)
    flame.rotation.y = 0.7 * sin(2.6 * t)
  }
}

function sign(
  root: T.Group,
  name: string,
  sub: string,
  base: string,
  text: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
) {
  const texture = canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 512, 256)
    ctx.fillStyle = text
    ctx.textAlign = 'center'
    ctx.font = 'bold 102px Georgia,serif'
    ctx.fillText(name, 256, 137, 492)
    ctx.font = 'bold 37px system-ui,sans-serif'
    ctx.fillText(sub, 256, 208, 488)
  })
  surface(root, texture, w, h, x, y, z, 'back', false)
}
function cafe(root: T.Group, b: Clay, glimmer: Clay) {
  const teal = '#285f57'
  b.box('#e2cba4', [0, 1.85, -3.049], [6.27, 3.7, 0.17], 0.04)
  b.box('#f2e2c9', [-3.049, 1.68, 0.018], [0.17, 3.36, 6.21], 0.029)
  for (let j = 0; j < 11; j++) {
    const color = j % 2 ? teal : cream,
      x = (j - 5) * 0.563
    b.box(color, [x, 3.06, -2.56], [0.568, 0.111, 1.128], 0.014, [0.38, 0, 0])
    b.ball(color, [x, 2.803, -2.055], 0.285, 0.218, 0.039)
  }
  sign(root, 'CAFÉ', 'M A I S O N', teal, cream, 2.43, 1.14, -1.18, 2.435, -1.917)
  b.box(teal, [1.59, 1.809, -2.888], [2.182, 1.28, 0.14], 0.036)
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++)
      b.box('#b8d9d4', [1.07 + 1.046 * i, 1.507 + 0.604 * j, -2.803], [0.94, 0.509, 0.065])
  b.box(teal, [0.02, 0.543, -1.88], [5.35, 1.029, 0.904], 0.05)
  for (let i = -12; i <= 12; i++) b.box('#467f6d', [0.203 * i, 0.52, -1.416], [0.099, 0.901, 0.042], 0.018)
  b.box(wood, [0, 1.105, -1.886], [5.55, 0.154, 1.071], 0.046)
  // Espresso machine, cups, two pastry stands.
  b.box('#af5843', [-0.588, 1.513, -1.82], [1.186, 0.667, 0.798], 0.089)
  b.box('#e4d9c9', [-0.59, 1.556, -1.421], [1.112, 0.527, 0.118], 0.027)
  for (let i = 0; i < 3; i++) {
    const x = -0.936 + i * 0.345
    b.pot(charcoal, [x, 1.635, -1.33], 0.104, 0.104, 0.08, front)
    b.pot(ivory, [x, 1.961, -1.89], 0.139, 0.105, 0.218)
  }
  for (const i of [0, 1]) {
    const x = 0.682 + 1.09 * i,
      y = 1.367 + i * 0.1
    b.pot(honey, [x, 1.22, -1.821], 0.094, 0.168, 0.25)
    b.pot(cream, [x, y, -1.821], 0.465, 0.465, 0.075)
    b.pot(i ? '#a65b36' : '#ffc2b1', [x, y + 0.145, -1.821], 0.355, 0.372, 0.25)
    b.pot(cream, [x, y + 0.294, -1.821], 0.37, 0.37, 0.067)
    for (let j = 0; j < 5; j++)
      b.ball(
        rust,
        [x + 0.226 * cos(j * 1.257), y + 0.363, -1.821 + 0.226 * sin(j * 1.257)],
        0.072,
        0.104,
        0.069,
      )
  }
  b.box(oak, [-2.916, 1.742, 0.676], [0.149, 2.4, 3.864], 0.018)
  for (let i = 0; i < 3; i++) b.box('#b3d0cc', [-2.833, 1.743, -0.573 + i * 1.251], [0.057, 2.212, 1.129])
  for (const z of [-0.39, 1.824]) {
    b.pot(charcoal, [-1.919, 0.483, z], 0.056, 0.095, 0.917)
    b.pot(teal, [-1.919, 0.09, z], 0.37, 0.42, 0.116)
    b.pot(oak, [-1.919, 0.959, z], 0.615, 0.623, 0.098)
    b.pot(ivory, [-1.919, 1.161, z], 0.176, 0.144, 0.308)
    b.pot(wood, [-1.919, 1.315, z], 0.154, 0.148, 0.018)
    b.pot(charcoal, [-1.919, 2.866, z], 0.018, 0.018, 0.94)
    b.pot(teal, [-1.919, 2.324, z], 0.124, 0.368, 0.33)
    glimmer.ball(cream, [-1.919, 2.132, z], 0.113)
  }
  const steam = new Clay()
  for (let i = 0; i < 3; i++)
    steam.ball('#fff7e6', [0.038 * sin(i * 2), i * 0.153, 0.025], 0.028 + i * 0.023, 0.082, 0.042)
  const puff = steam.flush(root, false)
  puff.material.transparent = true
  puff.material.depthWrite = false
  puff.position.set(-1.91, 1.4, 1.82)
  return (t: number) => {
    puff.position.y = 1.43 + 0.143 * sin(t * 1.75)
    puff.material.opacity = 0.43 + 0.22 * cos(2 * t)
    puff.rotation.z = 0.118 * sin(t * 1.442)
  }
}

function concert(root: T.Group, b: Clay, glimmer: Clay) {
  const deep = '#29253f',
    violet = '#7767ab',
    gold = '#f6c069'
  for (const x of [-2.687, 2.687]) {
    b.box(deep, [x, 1.756, -2.311], [0.222, 3.48, 0.25], 0.034)
    b.box(deep, [x, 1.115, -1.752], [0.823, 2.17, 0.814], 0.037)
    for (const y of [0.648, 1.592]) {
      b.pot(violet, [x, y, -1.337], 0.35, 0.35, 0.075, front)
      b.pot(deep, [x, y, -1.274], 0.274, 0.274, 0.06, front)
      b.ball('#413753', [x, y, -1.242], 0.174, 0.174, 0.084)
    }
  }
  b.box(deep, [0, 3.468, -2.311], [5.592, 0.243, 0.239], 0.037)
  b.box(violet, [0, 1.81, -2.714], [4.919, 3.315, 0.217], 0.042)
  b.box(deep, [0, 1.818, -2.566], [4.728, 3.052, 0.131], 0.028)
  sign(root, 'Twilight', 'L I V E  •  2', deep, '#ffd185', 3.29, 1.25, 0, 2.082, -2.49)
  const bars = Array.from({ length: 15 }, (_, i) => {
    const light = new Clay()
    light.box(['#ea8fa4', gold, '#86d8dc', '#c2a8fc'][i % 4], [0, 0.5, 0], [0.144, 1, 0.049], 0.023)
    const mesh = light.flush(root, false)
    mesh.position.set((i - 7) * 0.256, 0.576, -2.442)
    return mesh
  })
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.672
    b.pot(charcoal, [x, 3.245, -2.134], 0.172, 0.196, 0.295, [0.955, 0, 0])
    glimmer.ball(i % 2 ? '#ffe3a6' : '#f99ac0', [x, 3.111, -1.946], 0.143, 0.109, 0.073)
  }
  for (let i = 0; i < 3; i++) {
    glimmer.box(i === 1 ? '#f2b882' : '#e492b0', [0, -0.06 + i * 0.028, 3.144], [6.027, 0.012, 0.018])
    glimmer.box(i === 1 ? '#f2b882' : '#e492b0', [3.144, -0.06 + i * 0.028, 0], [0.018, 0.012, 6.027])
  }
  const kit = group(root, -2.197, 0, 0.814)
  kit.rotation.y = 1.154
  const drum = new Clay()
  drum.pot('#994657', [0, 0.607, 0], 0.582, 0.582, 0.698, front)
  drum.pot(cream, [0, 0.607, 0.354], 0.538, 0.538, 0.04, front)
  drum.star(gold, [0, 0.64, 0.41], 0.534)
  for (const side of [-1, 1]) {
    drum.pot('#cd687d', [side * 0.33, 1.162, 0], 0.292, 0.292, 0.417)
    drum.pot(cream, [side * 0.33, 1.37, 0], 0.289, 0.289, 0.049)
    drum.pot(charcoal, [side * 0.81, 0.899, 0], 0.034, 0.048, 1.786)
    drum.pot(gold, [side * 0.81, 1.809, 0], 0.08, 0.409, 0.069, [0, 0, -side * 0.132])
  }
  drum.flush(kit)
  return (t: number) =>
    bars.forEach(
      (mesh, i) =>
        (mesh.scale.y = 0.218 + 0.745 * Math.abs(sin(i * 0.853 + t * 3.117) * cos(0.24 * i + t * 0.931))),
    )
}

export function getaway(parent: T.Group, shadow: Shadow, place: Place) {
  const root = group(parent)
  base(root, place)
  const b = new Clay(),
    bulbs = new Clay()
  const update = { garden, camp, cafe, concert }[place](root, b, bulbs)
  b.flush(root)
  const glow = bulbs.flush(root, false)
  glow.material.transparent = true
  for (const [x, z] of [
    [-2, 1],
    [-2, -1.9],
    [1.977, -1.844],
  ])
    shadow(root, [x, 0.046, z], 2.17, 1.77, 0.35)
  return {
    root,
    update,
    night(enabled: boolean) {
      glow.material.opacity = enabled ? 1 : 0.87
    },
  }
}
