import type * as T from 'three'
import { type Decor, colors } from './decor'
import { Clay, group, ivory, ink, oak, yolk } from './models'

// Each owner has one plinth, clear of the walking cat, actors and furniture.
// Swap only the changed mesh so editing a keepsake never rebuilds the room.
function stand(parent: T.Group, x: number, z: number) {
  const node = group(parent, x, 0.007, z)
  node.rotation.y = Math.PI / 4
  let key = ''
  let mesh: ReturnType<Clay['flush']> | undefined
  return (decor?: Decor) => {
    const next = decor && decor.item !== 'none' ? decor.item + decor.color : ''
    if (next === key) return
    key = next
    if (mesh) {
      node.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh = undefined
    }
    if (!next || !decor) return
    const tone = colors[decor.color][1],
      b = new Clay()
    b.pot(oak, [0, 0.138, 0], 0.295, 0.357, 0.263)
    b.pot('#e5c69f', [0, 0.286, 0], 0.378, 0.38, 0.09)
    switch (decor.item) {
      case 'bunny':
        b.ball(ivory, [0, 0.561, 0], 0.21, 0.241, 0.184)
        b.ball(ivory, [0, 0.854, 0], 0.307, 0.261, 0.258)
        for (const side of [-1, 1]) {
          b.ball(ivory, [side * 0.136, 1.177, 0], 0.079, 0.236, 0.077, [0, 0, -side * 0.12])
          b.ball(tone, [side * 0.143, 1.19, 0.043], 0.051, 0.182, 0.051, [0, 0, -side * 0.12])
          b.ball(ink, [side * 0.117, 0.864, 0.242], 0.026)
          b.ball('#e8b2a4', [side * 0.175, 0.804, 0.208], 0.048, 0.028, 0.023)
          b.ball(ivory, [side * 0.172, 0.533, 0.129], 0.077, 0.071, 0.072)
        }
        b.ball('#905952', [0, 0.826, 0.262], 0.029, 0.024, 0.019)
        b.heart(tone, [0, 0.54, 0.172], 0.312)
        break
      case 'star':
        b.pot(tone, [0, 0.389, 0], 0.214, 0.296, 0.113)
        b.pot(yolk, [0, 0.602, 0], 0.034, 0.034, 0.396)
        b.star(tone, [0, 1, 0], 0.77)
        b.star('#fff0bb', [0, 1, 0.146], 0.43)
        break
      case 'cactus':
        b.pot(tone, [0, 0.483, 0], 0.264, 0.189, 0.294)
        b.pot('#795342', [0, 0.633, 0], 0.24, 0.24, 0.033)
        b.ball('#559a68', [0, 0.886, 0], 0.131, 0.366, 0.134)
        for (const side of [-1, 1]) {
          b.line(
            '#64ad7c',
            [
              [side * 0.04, 0.764, 0],
              [side * 0.216, 0.852, 0],
              [side * 0.242, 1.03 + side * 0.083, 0],
            ],
            0.069,
          )
          b.ball('#64ad7c', [side * 0.242, 1.03 + side * 0.083, 0], 0.068)
        }
        b.daisy([0.011, 1.244, 0.028], 0.116, tone)
        break
      case 'balloons':
        b.ball(tone, [0, 0.398, 0], 0.114, 0.083, 0.113)
        for (const j of [-1, 0, 1]) {
          const height = j ? 1.15 + j * 0.056 : 1.47
          b.line(
            '#a38162',
            [
              [0, 0.362, 0],
              [j * 0.105, 0.68, -0.038],
              [j * 0.206, height, 0],
            ],
            0.012,
          )
          b.ball(j === 1 ? ivory : tone, [j * 0.211, height, 0], 0.188, 0.242, 0.179)
          b.ball(ivory, [j * 0.211 - 0.075, height + 0.082, 0.149], 0.033, 0.064, 0.024)
        }
    }
    mesh = b.flush(node)
  }
}
export function displayStands(home: T.Group) {
  const update = [stand(home, -1.245, 2.766), stand(home, 2.674, -1.524)]
  return (decor?: (Decor | undefined)[]) => update.forEach((draw, i) => draw(decor?.[i]))
}
