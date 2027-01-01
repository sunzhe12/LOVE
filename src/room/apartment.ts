import * as T from 'three'
import { Clay, canvasTexture, group, ivory, type Shadow } from './models'
import {
  branches,
  groundShade,
  lampHalos,
  landscape,
  plaster,
  seeded,
  surface,
  textile,
  timber,
} from './surfaces'

const pi = Math.PI,
  coal = '#242322',
  walnut = '#724b36',
  steel = '#9b9387',
  bone = '#dfdbd2'
const across: [number, number, number] = [0, 0, pi / 2]

function shell(parent: T.Group, b: Clay) {
  groundShade(parent)
  b.box('#e1dbd1', [0, -0.095, 0], [6.28, 0.19, 6.28], 0.012)
  b.box(bone, [-3.07, 1.99, 0], [0.14, 3.98, 6.28])
  const wall = (x: number, y: number, w: number, h: number) => b.box(bone, [x, y, -3.07], [w, h, 0.14])
  wall(-2.68, 1.99, 0.64, 3.98)
  wall(1.84, 1.99, 2.6, 3.98)
  wall(-0.91, 0.595, 2.9, 1.19)
  wall(-0.91, 3.64, 2.9, 0.68)
  surface(parent, plaster('floor'), 6.14, 6.14, 0.07, 0.003, 0.07, 'floor')
  surface(parent, plaster('left'), 6.14, 3.98, -2.996, 1.99, 0.07, 'left')
  const rear = surface(parent, plaster('back'), 6, 3.98, 0, 1.99, -2.996, 'back')
  rear.material.alphaTest = 0.5

  const halos = lampHalos(parent)
  const day = branches(false),
    night = branches(true)
  const view = surface(parent, day, 2.94, 2.15, -0.91, 2.245, -3.128, 'back', false)
  // The outdoor plate stays behind both panes. Each member's view sits
  // inside the existing mullions and can be cleared independently.
  const panes = [-1.615, -0.205].map((x) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(1.41, 1.95), new T.MeshBasicMaterial())
    mesh.position.set(x, 2.205, -3.072)
    mesh.visible = false
    parent.add(mesh)
    return mesh
  })
  for (const x of [-2.32, -0.91, 0.5]) b.box(coal, [x, 2.245, -3.065], [0.078, 2.11, 0.097])
  for (const y of [1.23, 3.26]) b.box(coal, [-0.91, y, -3.047], [2.9, 0.08, 0.102])
  b.box('#43372f', [-0.91, 3.244, -2.988], [2.93, 0.178, 0.09], 0.008)
  b.box(bone, [-0.91, 1.177, -2.99], [3.05, 0.052, 0.25], 0.007)

  b.box('#352f29', [-2.95, 2.322, 0.78], [0.1, 1.35, 1.83], 0.009)
  b.box(ivory, [-2.897, 2.322, 0.78], [0.013, 1.229, 1.714])
  const frame = surface(parent, landscape(), 1.46, 1.02, -2.887, 2.322, 0.78, 'left')
  return {
    frame,
    windowPlane: view,
    updatePane(index: 0 | 1, image?: HTMLImageElement) {
      const pane = panes[index]
      pane.visible = false
      pane.material.map?.dispose()
      pane.material.map = null
      if (!image?.naturalWidth || !image.naturalHeight) return
      // Only retain a small centre crop in GPU and CPU memory. The source
      // image can be released as soon as the texture has been painted.
      pane.material.map = canvasTexture(256, 354, (ctx) => {
        const w = image.naturalWidth,
          h = image.naturalHeight
        const scale = Math.max(256 / w, 354 / h)
        ctx.drawImage(image, (256 - w * scale) / 2, (354 - h * scale) / 2, w * scale, h * scale)
        const glass = ctx.createLinearGradient(0, 0, 256, 354)
        glass.addColorStop(0, '#fff8e72b')
        glass.addColorStop(0.55, '#fff9ea05')
        glass.addColorStop(1, '#47373626')
        ctx.fillStyle = glass
        ctx.fillRect(0, 0, 256, 354)
      })
      pane.visible = true
    },
    setNight(enabled: boolean) {
      halos(enabled)
      view.material.map = enabled ? night : day
      for (const pane of panes) pane.material.color.set(enabled ? '#aab6cf' : '#fffdf6')
    },
    disposeWindow() {
      ;(view.material.map === day ? night : day).dispose()
    },
  }
}

function clock(parent: T.Group, b: Clay) {
  const hub = group(parent, -2.91, 3.002, -2.012)
  b.pot('#a09a8e', [-2.96, 3.002, -2.012], 0.329, 0.329, 0.075, across)
  b.pot('#dad6cc', [-2.915, 3.002, -2.012], 0.308, 0.308, 0.02, across)
  const hand = (l: number, d: number) => {
    const g = group(hub, d)
    const part = new Clay()
    part.box('#484238', [0, l * 0.45, 0], [0.009, l, 0.017])
    part.flush(g)
    return g
  }
  const hour = hand(0.15, 0.012),
    minute = hand(0.23, 0.025)
  let last = -1
  return () => {
    const now = Math.floor(Date.now() / 60000)
    if (now === last) return
    last = now
    const t = new Date()
    hour.rotation.x = (-(t.getHours() + t.getMinutes() / 60) * pi) / 6
    minute.rotation.x = (-t.getMinutes() * pi) / 30
  }
}

function desk(parent: T.Group, b: Clay, shadow: Shadow) {
  b.box(walnut, [-2.535, 0.821, 1.756], [0.873, 0.104, 2.118], 0.017)
  b.box(walnut, [-2.535, 0.656, 2.529], [0.857, 0.273, 0.54], 0.008)
  b.box(coal, [-2.514, 0.88, 1.524], [0.84, 0.017, 1.488], 0.01)
  for (const z of [0.795, 2.719]) {
    for (const x of [-2.858, -2.186]) b.pot(coal, [x, 0.397, z], 0.016, 0.016, 0.786)
    b.box(coal, [-2.52, 0.19, z], [0.69, 0.025, 0.025])
  }
  b.pot(coal, [-2.568, 0.91, 2.501], 0.154, 0.165, 0.041)
  b.pot(coal, [-2.568, 1.219, 2.501], 0.012, 0.012, 0.6)
  b.line(
    coal,
    [
      [-2.568, 1.49, 2.501],
      [-2.555, 1.587, 2.464],
      [-2.526, 1.629, 2.338],
    ],
    0.016,
  )
  b.pot(coal, [-2.479, 1.567, 2.294], 0.044, 0.131, 0.26, [0.81, 0, 0.41])
  const laptop = new Clay()
  laptop.box('#a39e98', [0, 0.91, 0], [0.42, 0.037, 0.59], 0.014)
  laptop.box(steel, [-0.233, 1.089, 0], [0.029, 0.374, 0.59], 0.014, [0, 0, 0.174])
  laptop.box('#37383a', [-0.216, 1.089, 0], [0.005, 0.341, 0.55], 0, [0, 0, 0.174])
  laptop.box('#4c4a49', [-0.078, 0.933, 0], [0.184, 0.007, 0.528])
  const computer = laptop.flush(parent)
  computer.rotation.y = -0.233
  computer.position.set(-2.482, 0, 1.401)
  b.pot(bone, [-2.388, 0.98, 0.998], 0.084, 0.074, 0.18)
  b.pot('#3c2b23', [-2.388, 1.066, 0.998], 0.075, 0.075, 0.017)
  shadow(parent, [-1.812, 0.01, 1.521], 1.07, 0.95, 0.45)
  b.pot(steel, [-1.812, 0.277, 1.521], 0.046, 0.046, 0.435)
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * pi) / 5
    b.box(
      steel,
      [-1.812 + 0.179 * Math.sin(a), 0.089, 1.521 + 0.179 * Math.cos(a)],
      [0.036, 0.031, 0.37],
      0,
      [0, a, 0],
    )
    b.ball(coal, [-1.812 + 0.341 * Math.sin(a), 0.051, 1.521 + 0.341 * Math.cos(a)], 0.049)
  }
  b.box(coal, [-1.812, 0.497, 1.521], [0.65, 0.132, 0.682], 0.06)
  b.box(coal, [-1.491, 0.817, 1.521], [0.134, 0.697, 0.68], 0.064, [0, 0, -0.136])
  for (const z of [1.164, 1.878])
    b.line(
      steel,
      [
        [-1.49, 0.49, z],
        [-1.504, 0.708, z],
        [-1.895, 0.734, z],
        [-2.018, 0.509, z],
      ],
      0.017,
    )
}

function bed(b: Clay) {
  b.box('#4d3024', [-1.65, 0.124, -1.048], [2.443, 0.236, 1.751], 0.019)
  b.box(walnut, [-1.647, 0.238, -1.048], [2.646, 0.074, 1.96], 0.014)
  b.box(walnut, [-2.893, 0.584, -1.048], [0.095, 0.762, 1.91], 0.014, [0, 0, 0.124])
  b.box('#393636', [-1.65, 0.39, -1.048], [2.5, 0.249, 1.867], 0.099)
  for (const z of [-1.502, -0.596]) {
    b.box('#89827b', [-2.549, 0.59, z], [0.477, 0.247, 0.815], 0.12, [0, 0, -0.316])
    b.box('#484645', [-2.369, 0.626, z], [0.45, 0.23, 0.781], 0.114, [0, 0.026, -0.346])
  }
  b.box('#353334', [-1.307, 0.548, -1.048], [1.94, 0.28, 1.953], 0.137)
  const r = seeded(87)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 5; j++) {
      const x = -2.016 + i * 0.464,
        z = -1.823 + j * 0.388
      b.box(
        i === 0 ? '#524f4e' : '#454446',
        [x, 0.568 + 0.02 * r() + (i === 0 ? 0.065 : 0), z],
        [0.503, 0.317, 0.421],
        0.158,
        [r() * 0.098, r() * 0.035, r() * 0.11],
      )
    }
}

function flowers(b: Clay) {
  b.pot('#b2a89c', [-2.513, 0.269, -2.516], 0.258, 0.212, 0.526)
  b.pot('#49372a', [-2.513, 0.524, -2.516], 0.237, 0.242, 0.027)
  const r = seeded(71)
  for (let i = 0; i < 7; i++) {
    const a = i * 2.39,
      x = -2.502 + Math.sin(a) * 0.358,
      z = -2.53 + Math.cos(a) * 0.306,
      h = 1.34 + r() * 0.992
    b.line(
      '#4f4936',
      [
        [-2.524, 0.505, -2.508],
        [-2.508 + 0.11 * Math.sin(a), 0.994, -2.531 + 0.11 * Math.cos(a)],
        [x, h, z],
      ],
      0.011,
    )
    for (let j = 0; j < 5; j++) {
      const p = r() * 6.28,
        y = h - j * 0.084,
        dx = 0.212 * Math.sin(p),
        dz = 0.211 * Math.cos(p)
      const along = (y - 0.994) / (h - 0.994)
      const bx = x - (1 - along) * 0.248 * Math.sin(a),
        bz = z - (1 - along) * 0.196 * Math.cos(a)
      b.line(
        '#565237',
        [
          [bx, y, bz],
          [bx + dx, y + 0.171, bz + dz],
        ],
        0.006,
      )
      for (let k = 1; k <= 3; k++)
        b.ball(
          ['#676d4f', '#858965', '#555d40'][k - 1],
          [bx + (dx * k) / 3, y + 0.057 * k, bz + (dz * k) / 3],
          0.033,
          0.094,
          0.023,
          [p, p * 0.5, k],
        )
    }
  }
  b.pot('#453830', [2.62, 1.057, -2.556], 0.062, 0.121, 0.419)
  for (let i = 0; i < 5; i++) {
    const x = 2.42 + i * 0.102,
      h = 1.536 + r() * 0.56,
      z = -2.592 + r() * 0.134
    b.line(
      '#46442f',
      [
        [2.62, 1.238, -2.556],
        [x, 1.433, z],
        [x + 0.066, h, z],
      ],
      0.007,
    )
    b.ball(ivory, [x + 0.066, h, z], 0.065, 0.048, 0.068)
    b.ball('#d0cbbf', [x - 0.008, h - 0.053, z], 0.046)
  }
}

function cabinet(parent: T.Group, b: Clay) {
  for (const x of [0.812, 2.819])
    for (const z of [-2.815, -2.275]) b.pot(coal, [x, 0.134, z], 0.027, 0.018, 0.268)
  b.box(walnut, [1.806, 0.537, -2.55], [2.29, 0.607, 0.771], 0.016)
  const grain = timber()
  surface(parent, grain, 2.244, 0.573, 1.806, 0.537, -2.161, 'back')
  surface(parent, grain, 2.251, 0.734, 1.806, 0.843, -2.55, 'floor')
  for (const x of [1.407, 2.201]) b.box('#41291d', [x, 0.537, -2.155], [0.014, 0.571, 0.008])
  b.pot(steel, [2.136, 0.896, -2.575], 0.06, 0.06, 0.109)
  for (const i of [-1, 0, 1])
    b.pot('#403126', [2.136 + 0.04 * i, 1.012, -2.575], 0.005, 0.005, 0.236, [0, 0, -0.4 * i])
  b.box('#463b32', [1.28, 0.895, -2.55], [0.77, 0.09, 0.57], 0.015)
  b.pot('#99968d', [1.188, 0.955, -2.51], 0.213, 0.214, 0.041)
  b.pot('#242428', [1.188, 0.979, -2.51], 0.223, 0.223, 0.013)
  b.pot('#af7747', [1.188, 0.989, -2.51], 0.061, 0.061, 0.012)
  b.pot(coal, [1.54, 0.995, -2.74], 0.057, 0.059, 0.113)
  b.line(
    steel,
    [
      [1.54, 1.041, -2.74],
      [1.481, 1.042, -2.5],
      [1.348, 1.01, -2.394],
    ],
    0.013,
  )
}

function sofa(parent: T.Group, shadow: Shadow) {
  const b = new Clay()
  const node = group(parent, 1.712, 0, 1.537)
  node.rotation.y = -Math.PI / 2
  shadow(node, [0.464, 0.035, 2.222], 2.78, 1.535, 0.79)
  for (const z of [1.857, 2.581]) {
    b.box(steel, [0.45, 0.156, z], [1.914, 0.027, 0.029])
    for (const x of [-0.414, 1.317]) b.pot(steel, [x, 0.135, z], 0.021, 0.021, 0.213)
  }
  b.box('#191819', [0.451, 0.269, 2.216], [1.876, 0.19, 0.794], 0.059)
  b.box('#232123', [0.451, 0.629, 2.535], [1.911, 0.611, 0.206], 0.081, [0.102, 0, 0])
  for (const x of [-0.437, 1.34]) b.box('#272627', [x, 0.449, 2.216], [0.161, 0.46, 0.803], 0.045)
  for (const x of [0.051, 0.859]) {
    b.box('#343334', [x, 0.409, 2.158], [0.797, 0.123, 0.597], 0.058)
    b.box('#2f2d2e', [x, 0.655, 2.391], [0.794, 0.505, 0.184], 0.09, [0.17, 0, 0])
  }
  b.box('#998d80', [1.036, 0.677, 2.222], [0.345, 0.353, 0.17], 0.085, [0.282, 0.164, 0.29])
  b.flush(node)
}

function lounge(parent: T.Group, b: Clay, shadow: Shadow) {
  b.box('#41403e', [0.925, 0.018, 1.194], [3.89, 0.027, 3.521], 0.011)
  surface(parent, textile(), 3.882, 3.517, 0.925, 0.033, 1.194, 'floor')
  sofa(parent, shadow)
  shadow(parent, [2.3, 0.035, 0.53], 1.424, 1.328, 0.86)
  b.pot('#1d1c1e', [2.3, 0.081, 0.53], 0.278, 0.322, 0.096)
  b.pot('#171719', [2.3, 0.281, 0.53], 0.056, 0.161, 0.382)
  b.pot('#505054', [2.3, 0.452, 0.53], 0.522, 0.507, 0.067)
  b.box('#c9c2b6', [2.303, 0.509, 0.565], [0.352, 0.046, 0.464], 0.005, [0, -0.28, 0])
  b.box('#eeeadf', [2.297, 0.551, 0.557], [0.322, 0.047, 0.432], 0.005, [0, 0.083, 0])
  b.box('#524f48', [2.29, 0.58, 0.578], [0.264, 0.017, 0.216], 0, [0, 0.083, 0])
}

export function apartment(parent: T.Group, shadow: Shadow) {
  const b = new Clay()
  const room = shell(parent, b)
  const updateClock = clock(parent, b)
  bed(b)
  desk(parent, b, shadow)
  cabinet(parent, b)
  flowers(b)
  lounge(parent, b, shadow)
  b.pot(coal, [0.256, 0.072, 2.728], 0.184, 0.197, 0.071)
  b.pot(coal, [0.256, 1.217, 2.728], 0.014, 0.014, 2.321)
  b.pot(coal, [1.75, 2.406, -2.95], 0.093, 0.093, 0.068, [pi / 2, 0, 0])
  b.line(
    coal,
    [
      [1.75, 2.406, -2.935],
      [1.75, 2.403, -2.751],
      [1.75, 2.308, -2.725],
      [1.75, 2.125, -2.725],
    ],
    0.015,
  )
  b.pot(coal, [1.75, 2.152, -2.725], 0.043, 0.054, 0.123)
  b.flush(parent)
  b.ball('#fff4e6', [0.256, 2.37, 2.728], 0.189)
  b.ball('#fff2d7', [1.75, 2.022, -2.725], 0.103)
  b.flush(parent, false)
  return { ...room, updateClock }
}
