import * as T from 'three'
import { Clay, canvasTexture, group, ink, ivory, oak, rose, wood, yolk, type Shadow } from './models'
import { groundShade, surface } from './surfaces'

const { PI, sin, cos } = Math
const spruce = '#264c46',
  jade = '#54746c',
  brass = '#d4a66c',
  cream = '#f5e9cd',
  terra = '#ad5543'

function sign(parent: T.Group, title: string, width: number, background: string) {
  const letters = canvasTexture(768, 112, (ctx) => {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, 768, 112)
    ctx.strokeStyle = '#ebca90'
    ctx.lineWidth = 2
    ctx.strokeRect(6, 5, 756, 102)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff3dd'
    ctx.font = 'bold 78px Georgia, serif'
    ctx.fillText(title, 384, 61, 720)
  })
  surface(parent, letters, width, 0.64, 0, 3.28, 0.6, 'back', false)
}

function handbag(b: Clay, x: number, y: number, z: number, tint: string, s: number) {
  b.box(tint, [x, y + 0.2 * s, z], [0.55 * s, 0.4 * s, 0.25 * s], 0.047)
  b.box(tint, [x, y + 0.31 * s, z + 0.131 * s], [0.5 * s, 0.16 * s, 0.022 * s], 0.024)
  b.ball(brass, [x, y + 0.24 * s, z + 0.158 * s], 0.041 * s)
  b.line(
    brass,
    [
      [x - 0.133 * s, y + 0.39 * s, z],
      [x - 0.11 * s, y + 0.51 * s, z],
      [x, y + 0.57 * s, z],
      [x + 0.11 * s, y + 0.51 * s, z],
      [x + 0.133 * s, y + 0.39 * s, z],
    ],
    0.021 * s,
  )
}

// Both frontages face local +Z, so the fittings can be arranged on the
// same grid before the atelier is turned onto the adjoining wall.
function atelier(parent: T.Group) {
  const shop = group(parent, -3.02, 0, 0.04)
  shop.rotation.y = PI / 2
  const b = new Clay()
  b.box('#d6c3a5', [0, 1.82, 0], [6.18, 3.64, 0.24])
  b.box(cream, [0, 1.61, 0.115], [5.78, 2.74, 0.064])
  b.box(spruce, [0, 3.284, 0.294], [6.2, 0.72, 0.604], 0.017)
  b.box(brass, [0, 3.64, 0.312], [6.26, 0.074, 0.667])
  b.box(jade, [0, 2.9, 0.325], [6.26, 0.097, 0.676])
  sign(shop, 'A T E L I E R', 5.03, spruce)
  b.box(spruce, [0, 0.194, 0.405], [6.16, 0.32, 0.8])
  b.box('#e8d9bf', [0, 0.378, 0.397], [6.157, 0.08, 0.803])
  b.box(brass, [0, 0.286, 0.811], [6.16, 0.032, 0.023])
  for (const x of [-2.962, -1.51, 0.1, 1.66, 2.92]) {
    b.box(spruce, [x, 1.617, 0.69], [0.111, 2.62, 0.169])
    b.box(brass, [x, 1.623, 0.777], [0.036, 2.499, 0.015])
  }
  // Rail, two dresses with contrasting belts, linen display platforms.
  b.line(
    brass,
    [
      [-1.39, 0.438, 0.398],
      [-1.39, 2.52, 0.398],
    ],
    0.021,
  )
  b.line(
    brass,
    [
      [-1.402, 2.52, 0.405],
      [1.552, 2.52, 0.405],
    ],
    0.029,
  )
  b.line(
    brass,
    [
      [1.55, 0.438, 0.399],
      [1.55, 2.52, 0.399],
    ],
    0.021,
  )
  for (const [index, x] of [-0.683, 0.866].entries()) {
    const color = index ? '#c16b58' : '#71968e'
    b.line(
      oak,
      [
        [x - 0.38, 2.1, 0.44],
        [x, 2.34, 0.44],
        [x + 0.38, 2.1, 0.44],
      ],
      0.029,
    )
    b.line(
      brass,
      [
        [x, 2.32, 0.44],
        [x - 0.03, 2.54, 0.44],
        [x + 0.056, 2.557, 0.44],
        [x + 0.064, 2.5, 0.44],
      ],
      0.013,
    )
    b.pot(color, [x, 1.894, 0.449], 0.292, 0.19, 0.532)
    b.pot(color, [x, 1.233, 0.45], 0.193, 0.413, 0.797)
    for (const k of [-1, 1])
      b.ball(color, [x + 0.286 * k, 2.031, 0.445], 0.146, 0.194, 0.132, [0, 0, 0.633 * k])
    b.pot(cream, [x, 2.146, 0.446], 0.167, 0.107, 0.149)
    b.pot('#644132', [x, 1.633, 0.448], 0.212, 0.205, 0.092)
    b.box(brass, [x, 1.63, 0.661], [0.102, 0.079, 0.026], 0.014)
  }
  for (const x of [-2.221, 2.268]) {
    for (const y of [0.53, 1.32, 2.04]) {
      b.box(oak, [x, y, 0.406], [1.176, 0.065, 0.51])
      b.box(brass, [x, y, 0.66], [1.181, 0.045, 0.018])
    }
    handbag(b, x, 0.564, 0.447, x < 0 ? '#cc8d5d' : rose, 0.91)
    handbag(b, x, 1.354, 0.451, x < 0 ? spruce : '#915534', 0.83)
    b.pot('#e0ad70', [x, 2.105, 0.456], 0.285, 0.285, 0.051)
    b.pot('#f2ca8a', [x, 2.227, 0.456], 0.14, 0.18, 0.22)
    b.pot('#724132', [x, 2.164, 0.456], 0.18, 0.188, 0.061)
  }
  b.flush(shop)
}

function coffee(parent: T.Group) {
  const shop = group(parent, 0.418, 0, -3.021),
    b = new Clay()
  b.box('#dbc8b1', [0, 1.811, 0], [5.444, 3.608, 0.235])
  b.box('#f5dbb7', [0, 1.69, 0.116], [5.343, 2.61, 0.073])
  b.box(terra, [0, 3.284, 0.296], [5.446, 0.718, 0.601], 0.018)
  b.box(wood, [0, 3.64, 0.311], [5.529, 0.074, 0.67])
  sign(shop, 'C A F É', 4.19, terra)
  for (let i = 0; i < 15; i++) {
    const color = i % 2 ? cream : terra
    const x = (i - 7) * 0.356
    b.box(color, [x, 2.726, 0.698], [0.355, 0.097, 1.15], 0, [0.456, 0, 0])
    b.box(color, [x, 2.406, 1.198], [0.355, 0.178, 0.093])
    b.ball(color, [x, 2.324, 1.191], 0.178, 0.119, 0.053)
  }
  for (const x of [-2.61, 2.61]) {
    b.box(wood, [x, 1.53, 0.235], [0.155, 2.805, 0.315])
    b.box(oak, [x, 0.21, 0.28], [0.259, 0.32, 0.428])
  }
  // Chalkboard with a short drinks list, stacks of cups, coffee grinder.
  b.box(wood, [-1.21, 1.714, 0.224], [1.641, 1.11, 0.109], 0.037)
  b.box('#2f443e', [-1.21, 1.707, 0.275], [1.52, 0.986, 0.061])
  for (let i = 0; i < 5; i++) {
    b.box(cream, [-1.483, 1.413 + i * 0.143, 0.31], [0.514 + (i % 3) * 0.125, 0.027, 0.012])
    b.box(cream, [-0.719, 1.413 + i * 0.143, 0.31], [0.157, 0.028, 0.012])
  }
  b.box(wood, [0.942, 1.646, 0.352], [1.833, 0.051, 0.4])
  for (let i = 0; i < 4; i++) {
    const x = 0.338 + 0.398 * i
    b.pot(i % 2 ? cream : terra, [x, 1.853, 0.408], 0.141, 0.121, 0.36)
    b.pot(wood, [x, 2.034, 0.403], 0.148, 0.145, 0.043)
  }
  b.box(wood, [0, 0.508, 0.793], [4.937, 0.948, 0.951], 0.03)
  for (let i = -19; i <= 19; i++)
    b.box(i % 2 ? '#b8815b' : oak, [i * 0.125, 0.482, 1.289], [0.107, 0.872, 0.061])
  b.box('#ebe0c8', [0, 1.005, 0.82], [5.074, 0.125, 1.197], 0.037)
  b.box(brass, [0, 0.13, 1.313], [4.918, 0.066, 0.04])
  b.box('#485954', [1.681, 1.349, 0.663], [0.856, 0.555, 0.606], 0.063)
  b.box('#a99f8c', [1.68, 1.527, 0.956], [0.808, 0.179, 0.092], 0.024)
  for (let i = 0; i < 2; i++) b.pot(ivory, [1.51 + i * 0.344, 1.198, 1.03], 0.113, 0.089, 0.237)
  for (let j = 0; j < 2; j++) {
    const x = 0.402 + j * 0.369
    for (let i = 0; i <= j + 1; i++) b.pot(ivory, [x, 1.163 + i * 0.083, 0.974], 0.139, 0.093, 0.16)
  }
  for (let i = 0; i < 3; i++) {
    const x = -1.873 + 0.609 * i
    b.pot(ivory, [x, 1.094, 1.037], 0.29, 0.244, 0.054)
    b.pot('#c47a48', [x, 1.193, 1.036], 0.213, 0.223, 0.176)
    b.pot(i === 1 ? '#965645' : ivory, [x, 1.286, 1.036], 0.218, 0.216, 0.071)
    for (const sign of [-1, 1]) b.ball(rose, [x + 0.073 * sign, 1.369, 1.026], 0.061, 0.083, 0.067)
  }
  b.flush(shop)
}

function planters(b: Clay, x: number, z: number) {
  b.pot('#ccb18c', [x, 0.352, z], 0.365, 0.272, 0.63)
  b.pot(cream, [x, 0.621, z], 0.389, 0.376, 0.145)
  b.pot(wood, [x, 0.693, z], 0.349, 0.34, 0.023)
  for (let i = 0; i < 12; i++) {
    const a = (i * 2 * PI) / 12,
      d = i % 2 ? 0.17 : 0.28
    b.ball(
      i % 2 ? '#70875a' : '#476d51',
      [x + sin(a) * d, 0.993 + (i % 2) * 0.257, z + cos(a) * d],
      0.109,
      0.482,
      0.065,
      [(i % 2 ? 0.351 : 0.84) * cos(a), a * 0.25, -(i % 2 ? 0.351 : 0.84) * sin(a)],
    )
  }
}

function shoppingBags(parent: T.Group, x: number, z: number) {
  const bags = group(parent, x, 0, z)
  bags.rotation.y = 0.31
  const b = new Clay()
  for (let i = 0; i < 2; i++) {
    const left = 0.408 * i,
      y = 0.058 + 0.179 * i,
      d = 0.301 - i * 0.342
    const color = i ? '#456d64' : '#ce846b'
    b.box(color, [left, 0.282 + y * 0.5, d], [0.549, 0.476 + y, 0.29], 0.012)
    b.box('#594037', [left, 0.519 + y, d], [0.509, 0.024, 0.251])
    b.box(cream, [left, 0.561 + y, d], [0.394, 0.135, 0.202], 0.018, [0, 0, 0.21])
    for (const dz of [-0.117, 0.117]) {
      b.line(
        brass,
        [
          [left - 0.124, 0.49 + y, d + dz],
          [left - 0.087, 0.769 + y, d + dz],
          [left + 0.085, 0.769 + y, d + dz],
          [left + 0.124, 0.49 + y, d + dz],
        ],
        0.016,
      )
    }
    b.heart('#ffe0ad', [left, 0.292 + y * 0.453, d + 0.144], 0.132)
  }
  b.flush(bags)
}

export function mall(parent: T.Group, shadow: Shadow) {
  const root = group(parent),
    b = new Clay()
  groundShade(root)
  b.box('#c6b8a6', [0, -0.083, 0], [6.28, 0.207, 6.28], 0.028)
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const x = (row - 3.5) * 0.783,
        z = (col - 3.5) * 0.783
      b.box((row + col) % 2 ? '#dbcbb6' : '#e8decd', [x, 0.018, z], [0.771, 0.028, 0.771])
    }
  atelier(root)
  coffee(root)
  planters(b, -1.774, 2.509)
  planters(b, 2.518, -1.138)
  shadow(root, [-1.774, 0.036, 2.509], 1.323, 1.289, 0.43)
  shadow(root, [2.518, 0.036, -1.138], 1.323, 1.289, 0.43)
  shoppingBags(root, -1.102, 2.348)
  shadow(root, [-0.899, 0.036, 2.388], 1.94, 1.45, 0.42)
  const lights = new Clay()
  for (const [x, z] of [
    [-2.149, 1.54],
    [-2.149, -1.503],
    [2.646, -1.916],
    [-1.726, -1.916],
  ]) {
    b.line(
      ink,
      [
        [x < -2 ? -2.42 : x, x < -2 ? 2.88 : 2.43, z],
        [x, x < -2 ? 2.79 : 2.37, z],
        [x, 2.139, z],
      ],
      0.016,
    )
    b.pot(brass, [x, 2.229, z], 0.047, 0.087, 0.092)
    lights.ball('#fff6c7', [x, 2.084, z], 0.149)
  }
  b.flush(root)
  const glow = lights.flush(root, false)
  let evening = false
  return {
    root,
    night(enabled: boolean) {
      evening = enabled
    },
    update(t: number) {
      glow.material.color.set(evening ? '#ffebc3' : '#fffcef').multiplyScalar(1 + 0.045 * sin(t * 1.33))
    },
  }
}
