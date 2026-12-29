import * as T from 'three'
import { Clay, canvasTexture, group, ivory, oak, yolk, type Shadow } from './models'
import { groundShade, seeded, surface } from './surfaces'

const { PI, sin, cos } = Math
const coral = '#db6658'
const edge = 3.14
function shoreline(x: number) {
  return -0.75 + 0.18 * sin(1.73 * x) + 0.065 * cos(4 * x)
}

// The tide, foam and wet sand share one strip mesh. Only the last few
// rows ever move; no new geometry or textures are uploaded per frame.
function ocean(root: T.Group) {
  const segments = 56
  const rows = [
    [-3.14, '#2b779b'],
    [-2.76, '#378faa'],
    [-1.89, '#47aec0'],
    [-0.75, '#83ced1'],
    [-0.26, '#b2e5dd'],
    [-0.18, '#e7f6ea'],
    [-0.084, '#fffdf6'],
    [0, '#99d8d6'],
    [0.04, '#ecf3de'],
    [0.08, '#cfb584'],
    [0.17, '#ecd0a0'],
  ] as const
  const geometry = new T.PlaneGeometry(1, 1, segments, rows.length - 1)
  const pos = geometry.getAttribute('position')
  const colors = new Float32Array(pos.count * 3)
  const start = new Float32Array(pos.count)
  const xValues = new Float32Array(segments + 1)
  rows.forEach(([offset, tint], row) => {
    const color = new T.Color(tint)
    for (let i = 0; i <= segments; i++) {
      const x = (xValues[i] = edge * ((2 * i) / segments - 1))
      const n = row * (segments + 1) + i
      const z = offset + (row < 2 ? 0 : row === 2 ? 0.36 : 1) * (shoreline(x) + 0.75)
      start[n] = row < 3 ? z : z - 0.75
      pos.setXYZ(n, x, 0.042 + 0.05 * Math.max(0, 1 - Math.abs(row - 6) * 0.5), start[n])
      color.toArray(colors, n * 3)
    }
  })
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const sea = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }))
  sea.receiveShadow = true
  root.add(sea)
  const b = new Clay()
  b.box('#3e93a8', [0, -0.075, -2.35], [6.28, 0.222, 1.58])
  b.box('#88c4bf', [0, -0.075, -1.28], [6.28, 0.222, 0.56])
  const rng = seeded(249)
  for (let i = 0; i < 54; i++) {
    const x = 5.88 * (rng() - 0.5),
      z = -3.05 + 1.56 * rng()
    b.ball(i % 3 ? '#c4f3ef' : '#85d6e0', [x, 0.044, z], 0.03 + rng() * 0.16, 0.011, 0.012 + rng() * 0.02)
  }
  const glints = b.flush(root)
  glints.castShadow = false
  return (t: number) => {
    for (let i = 0; i <= segments; i++) {
      const x = xValues[i]
      const swell = 0.073 * sin(t * 1.46 + x * 1.91) + 0.034 * cos(t * 2.07 - x * 4.7)
      for (let row = 4; row < rows.length; row++) {
        const n = row * (segments + 1) + i
        pos.setZ(n, start[n] + swell)
      }
    }
    pos.needsUpdate = true
  }
}

function palm(root: T.Group) {
  const b = new Clay()
  const origin = group(root, -2.44, 0, 0.08)
  const trunk = (s: number): [number, number, number] => [-0.52 * s * s, s * 2.53, 0.28 * s]
  b.line('#946344', [trunk(0), trunk(0.63), trunk(1)], 0.104)
  for (let i = 0; i < 13; i++)
    b.pot('#b48050', trunk(0.045 + i * 0.077), 0.15 - i * 0.004, 0.123 - i * 0.003, 0.17, [
      0.11,
      0,
      0.03 * i,
    ])
  const crown = group(origin, ...trunk(1))
  for (let i = 0; i < 3; i++)
    b.ball('#784b30', [-0.4 + 0.13 * sin(i * 2.1), 2.4, 0.31 + 0.13 * cos(i * 2.1)], 0.115, 0.14, 0.12)
  b.flush(origin)
  // Fold and taper each frond around its midrib.
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  for (let i = 0; i < 11; i++) {
    const a = (i * 2 * PI) / 11
    const l = i % 2 ? 1.42 : 1.09
    const color = new T.Color(['#53805c', '#8aa04d', '#397965', '#7b9a5a'][i % 4])
    for (let j = 0; j <= 10; j++) {
      const f = j / 10
      const along = l * f,
        width = (0.22 + 0.026 * (j % 2)) * Math.pow(sin(PI * f), 0.65)
      const y = (i % 2 ? 0.48 : 0.74) * sin(f * PI * 0.9) - (i % 2 ? 0.62 : 0.31) * f
      const n = positions.length / 3
      for (const k of [-1, 0, 1]) {
        positions.push(
          cos(a) * along + sin(a) * k * width,
          y - Math.abs(k) * width * 0.5,
          sin(a) * along - cos(a) * k * width,
        )
        colors.push(color.r, color.g, color.b)
      }
      if (j > 0)
        indices.push(n - 3, n, n + 1, n - 3, n + 1, n - 2, n - 2, n + 1, n + 2, n - 2, n + 2, n - 1)
    }
  }
  const foliage = new T.BufferGeometry()
  foliage.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  foliage.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  foliage.setIndex(indices)
  foliage.computeVertexNormals()
  const leaves = new T.Mesh(foliage, new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true }))
  leaves.castShadow = leaves.receiveShadow = true
  crown.add(leaves)
  return crown
}

function parasol(root: T.Group) {
  const b = new Clay()
  const base = group(root, -1.88, 0, 2.03)
  b.pot(oak, [0, 0.93, 0], 0.031, 0.04, 1.85)
  b.pot('#bc9264', [0, 0.08, 0], 0.11, 0.2, 0.1)
  b.ball(ivory, [0, 2.025, 0], 0.067)
  const panels = 12
  for (let i = 0; i < panels; i++) {
    const a = ((i + 0.5) * 2 * PI) / panels
    b.ball(i % 2 ? ivory : coral, [0.904 * sin(a), 1.575, 0.904 * cos(a)], 0.252, 0.119, 0.077, [0, a, 0])
  }
  b.flush(base)
  // A canvas stripe follows the same meridians as the scalloped hem.
  const canopy = new T.SphereGeometry(1, panels * 4, 7, 0, 2 * PI, 0, PI / 2).toNonIndexed()
  canopy.scale(0.955, 0.43, 0.955)
  const pos = canopy.getAttribute('position')
  const red = new T.Color(coral),
    cream = new T.Color(ivory)
  const rgb = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 3) {
    let x = 0,
      z = 0
    for (let j = 0; j < 3; j++) {
      x += pos.getX(i + j)
      z += pos.getZ(i + j)
    }
    const tint = Math.floor((Math.atan2(x, z) * panels) / (2 * PI)) % 2 ? cream : red
    for (let j = 0; j < 3; j++) tint.toArray(rgb, (i + j) * 3)
  }
  canopy.setAttribute('color', new T.BufferAttribute(rgb, 3))
  const shade = new T.Mesh(canopy, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }))
  shade.position.y = 1.59
  shade.castShadow = shade.receiveShadow = true
  base.add(shade)
}

function sailboat(root: T.Group) {
  const b = new Clay()
  const boat = group(root, 0.856, 0, -2.304)
  b.box('#32516a', [0, 0.111, 0], [1.33, 0.206, 0.5], 0.098)
  b.box(ivory, [0, 0.22, 0], [1.385, 0.103, 0.524], 0.042)
  b.pot(oak, [0, 0.91, 0], 0.017, 0.028, 1.42)
  const main = new T.Shape()
  main.moveTo(-0.055, 1.45)
  main.quadraticCurveTo(-0.53, 0.79, -0.69, 0.38)
  main.lineTo(-0.055, 0.38)
  main.closePath()
  const jib = new T.Shape()
  jib.moveTo(0.055, 1.26)
  jib.lineTo(0.055, 0.38)
  jib.lineTo(0.56, 0.43)
  jib.closePath()
  b.relief(main, ivory, [0, 0.152, 0], 0.92)
  b.relief(jib, '#ffce85', [0, 0.178, 0.026], 0.83)
  b.box(coral, [-0.15, 1.567, 0], [0.303, 0.126, 0.03], 0.011)
  for (let i = -1; i <= 1; i++) b.ball(yolk, [i * 0.32, 0.13, 0.247], 0.038)
  b.flush(boat)
  return boat
}

function sky(root: T.Group) {
  const b = new Clay()
  const sun = group(root, -1.73, 2.5, -2.16)
  sun.rotation.y = PI * 0.25
  b.ball('#ffce80', [0, 0.12, 0], 0.45)
  for (let i = 0; i < 4; i++) {
    const size = [0.164, 0.27, 0.21, 0.12][i]
    b.ball('#f5ead9', [-0.1 + i * 0.24, size * 0.46 - 0.26, 0.35], size + 0.058, size, size)
  }
  b.flush(sun, false)
  const moon = group(root, -1.73, 2.6, -2.16)
  moon.rotation.y = PI * 0.25
  const crescent = new T.Shape()
  crescent.absarc(0, 0, 0.47, 1.64, 6.08, false)
  crescent.bezierCurveTo(-0.057, -0.162, -0.271, 0.24, -0.032, 0.47)
  b.relief(crescent, '#fff1ce', [0, 0, 0], 1)
  b.star('#fff2bf', [0.48, 0.39, 0], 0.15)
  b.star('#fff2bf', [-0.72, 0.04, 0], 0.11)
  b.flush(moon, false)
  const flock = group(root, 0.06, 2.67, -2.57)
  flock.rotation.y = PI / 4
  for (let i = 0; i < 3; i++) {
    const x = i * 0.43,
      y = i === 1 ? 0.17 : i === 2 ? -0.1 : 0
    b.line(
      '#455860',
      [
        [x - 0.167, y + 0.063, 0],
        [x - 0.076, y + 0.07, 0],
        [x, y, 0],
        [x + 0.083, y + 0.07, 0],
        [x + 0.167, y + 0.063, 0],
      ],
      0.021,
    )
  }
  b.flush(flock)
  return { sun, moon, flock }
}

export function beach(parent: T.Group, shadow: Shadow) {
  const root = group(parent),
    b = new Clay()
  groundShade(root, false)
  b.box('#d5b98d', [0, -0.078, 1.07], [6.28, 0.216, 4.14], 0.018)
  const random = seeded(125)
  const sand = canvasTexture(512, 384, (ctx) => {
    ctx.fillStyle = '#ecd0a0'
    ctx.fillRect(0, 0, 512, 384)
    for (let i = 0; i < 3900; i++) {
      ctx.fillStyle = i % 2 ? '#fff9de6a' : '#91603733'
      ctx.fillRect(random() * 512, random() * 384, 0.8 + random() * 1.5, 0.8 + random() * 1.4)
    }
  })
  surface(root, sand, 6.27, 4.137, 0, 0.032, 1.07, 'floor')
  shadow(root, [-2.41, 0.036, 0.23], 1.54, 1.21, 0.38)
  shadow(root, [-1.91, 0.036, 2.03], 2.1, 1.99, 0.27)
  const tide = ocean(root)
  const leaves = palm(root)
  const boat = sailboat(root)
  shadow(root, [0.856, 0.062, -2.304], 2.04, 0.99, 0.35).rotation.set(-PI / 2, 0.48, 0, 'YXZ')
  parasol(root)
  const { sun, moon, flock } = sky(root)
  // Rocks against the surf and a splash of dune grass.
  for (const [x, z, r] of [
    [2.47, -2.68, 0.42],
    [2.79, -2.31, 0.26],
    [2.12, -2.59, 0.17],
    [-2.75, 0.37, 0.22],
    [-2.16, 0.23, 0.19],
    [-2.5, 0.52, 0.15],
  ]) {
    b.ball('#948c7d', [x, 0.036, z], r, r * 0.88, r * 0.82)
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * 2 * PI) / 8
    b.ball(
      i % 2 ? '#749050' : '#849f5e',
      [-2.5 + 0.17 * sin(a), 0.22, 0.43 + 0.17 * cos(a)],
      0.052,
      0.27,
      0.084,
      [0.8 * cos(a), 0, -0.8 * sin(a)],
    )
  }
  const towel = group(root, -1.03, 0.052, 2.38)
  towel.rotation.y = 0.14
  const textiles = new Clay()
  textiles.box(ivory, [0, 0, 0], [1.72, 0.025, 0.78], 0.018)
  for (const x of [-0.696, -0.62, 0.62, 0.696]) textiles.box('#68a5a4', [x, 0.016, 0], [0.045, 0.01, 0.764])
  textiles.pot('#d1a361', [0.38, 0.04, 0.02], 0.305, 0.305, 0.036)
  textiles.pot('#deb471', [0.38, 0.126, 0.02], 0.161, 0.201, 0.16)
  textiles.pot('#9b5342', [0.38, 0.106, 0.02], 0.19, 0.196, 0.058)
  textiles.flush(towel)
  const starfish = group(root, 2.37, 0.071, 2.7)
  starfish.rotation.x = -PI / 2
  const star = new Clay()
  star.star(coral, [0, 0, 0], 0.38)
  star.flush(starfish)
  for (const [x, z] of [
    [1.7, 2.8],
    [2.72, -0.44],
    [2.73, 2.46],
    [0.08, 2.69],
  ]) {
    for (let i = -2; i <= 2; i++)
      b.ball(i % 2 ? '#e09e76' : ivory, [x + 0.04 * i, 0.057, z], 0.033, 0.032, 0.102, [0, -0.22 * i, 0])
  }
  b.flush(root)
  return {
    root,
    night(enabled: boolean) {
      sun.visible = flock.visible = !enabled
      moon.visible = enabled
    },
    update(t: number) {
      tide(t)
      leaves.rotation.z = 0.04 * sin(0.93 * t)
      boat.rotation.z = 0.045 * sin(t * 1.57)
      boat.rotation.y = 0.48 + 0.055 * cos(t * 0.65)
      boat.position.y = 0.02 + 0.032 * sin(2 * t)
      flock.position.x = 0.18 * sin(0.49 * t)
      flock.position.y = 2.67 + 0.08 * cos(0.96 * t)
    },
  }
}
