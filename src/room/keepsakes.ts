import * as T from 'three'
import { Clay, group, ivory, wood, oak, rose, yolk, ink, sage } from './models'
import type { Action } from '../lib/model'
import { spots as displaySpots } from '../lib/life'
import type { RoomProps } from './RoomScene'

const forward: [number, number, number] = [Math.PI / 2, 0, 0]
const berry = '#bc5360'

export function toyCamera(b: Clay) {
  b.box('#fff1ce', [0, 0, 0], [0.799, 0.508, 0.298], 0.081)
  b.box(rose, [0, -0.039, 0.151], [0.776, 0.237, 0.034], 0.021)
  b.box(ink, [0, 0.249, 0], [0.232, 0.133, 0.21], 0.029)
  b.pot(ink, [0, 0, 0.176], 0.172, 0.179, 0.126, forward)
  b.pot('#638094', [0, 0, 0.257], 0.121, 0.121, 0.061, forward)
  b.ball(ivory, [-0.047, 0.055, 0.285], 0.037)
  b.ball(yolk, [0.26, 0.248, 0], 0.071)
}

// The model origin sits on the tabletop. Each object is one draw call.
function keepsake(parent: T.Group, action: Action) {
  const b = new Clay()
  switch (action) {
    case 'picnic': {
      b.pot(ivory, [0, 0.06, 0], 0.5, 0.42, 0.12)
      b.pot(rose, [0, 0.27, 0], 0.404, 0.404, 0.31)
      b.pot('#ffcf83', [0, 0.22, 0], 0.411, 0.411, 0.069)
      b.pot(ivory, [0, 0.437, 0], 0.421, 0.42, 0.102)
      for (let i = 0; i < 11; i++) {
        const a = (2 * Math.PI * i) / 11
        b.ball(
          ivory,
          [0.331 * Math.sin(a), 0.408, 0.331 * Math.cos(a)],
          0.096,
          i % 2 ? 0.127 : 0.086,
          0.101,
        )
      }
      for (const x of [-0.16, 0.16]) {
        b.ball(berry, [x, 0.6, 0.045], 0.147, 0.169, 0.144)
        b.ball(sage, [x, 0.748, 0.033], 0.104, 0.036, 0.105)
        b.ball('#ffa499', [x - 0.04, 0.638, 0.164], 0.025)
      }
      break
    }
    case 'walk':
      b.box(wood, [0, 0.697, 0], [0.383, 0.227, 0.13], 0.05)
      b.box('#da9855', [0, 0.374, 0], [0.9, 0.622, 0.388], 0.098)
      for (const sign of [-1, 1]) {
        b.box('#86442f', [sign * 0.261, 0.374, 0], [0.087, 0.628, 0.407], 0.032)
        b.box('#e9bc79', [sign * 0.261, 0.395, 0.193], [0.12, 0.116, 0.047], 0.016)
        b.ball(ink, [sign * 0.282, 0.078, 0], 0.079)
      }
      b.heart(berry, [0, 0.402, 0.203], 0.262)
      break
    case 'hug':
      b.pot(oak, [0, 0.082, 0], 0.352, 0.402, 0.164)
      b.heart(berry, [0, 0.535, 0], 0.823)
      b.ball('#ffb2ac', [-0.224, 0.776, 0.092], 0.081, 0.04, 0.019, [0, 0, 0.45])
      break
    case 'photo': {
      toyCamera(b)
      const camera = b.flush(parent)
      camera.position.y = 0.311
      camera.scale.setScalar(1.2)
      camera.rotation.x = -0.21
      return camera
    }
    case 'dance':
      b.box(wood, [0, 0.088, 0], [0.805, 0.176, 0.387], 0.056)
      b.pot('#433b37', [0, 0.488, 0], 0.442, 0.442, 0.11, forward)
      b.pot('#77736f', [0, 0.488, 0.056], 0.375, 0.375, 0.012, forward)
      b.pot('#383436', [0, 0.488, 0.066], 0.351, 0.351, 0.016, forward)
      b.pot(rose, [0, 0.488, 0.081], 0.187, 0.187, 0.028, forward)
      b.ball(ivory, [0, 0.488, 0.097], 0.055, 0.055, 0.015)
      b.box('#b9b2a4', [-0.204, 0.692, 0.086], [0.129, 0.043, 0.017], 0.01, [0, 0, 0.85])
      break
    case 'rest': {
      const moon = new T.Shape()
      moon.moveTo(0.14, 0.48)
      moon.bezierCurveTo(-0.69, 0.608, -0.663, -0.667, 0.148, -0.462)
      moon.quadraticCurveTo(0.362, -0.416, 0.459, -0.188)
      moon.bezierCurveTo(-0.015, -0.377, -0.276, 0.261, 0.14, 0.48)
      b.relief(moon, '#ecc26f', [0, 0.545, 0], 0.884)
      b.star('#fff0a4', [0.232, 0.692, 0.037], 0.337)
      for (const x of [-0.23, 0, 0.23])
        b.ball(ivory, [x, 0.097, 0.084], 0.17, x === 0 ? 0.148 : 0.099, 0.147)
      break
    }
  }
  return b.flush(parent)
}

export function displays(parent: T.Group, snacks: T.Mesh, radio: T.Mesh) {
  const b = new Clay()
  const anchors = {
    table: group(parent, 2.3, 0.486, 0.53),
    shelf: group(parent, 1.28, 0.846, -2.55),
    wall: group(parent, -2.77, 2.2, 2.515),
  }
  anchors.table.rotation.y = 0.483
  anchors.shelf.rotation.y = 0.386
  anchors.wall.rotation.y = 1.04
  b.box(oak, [0, -0.035, 0], [0.51, 0.07, 0.826], 0.011)
  for (const z of [-0.32, 0.32]) b.box(wood, [-0.19, -0.101, z], [0.085, 0.12, 0.055], 0.006)
  const ledge = b.flush(parent)
  ledge.position.copy(anchors.wall.position)

  const spots = displaySpots.map((key) => {
    const root = anchors[key]
    const center = root.position.clone()
    root.scale.setScalar(0.68)
    center.y += 0.32
    // Two ivory and gold glints indicate that a real memory is attached.
    for (const [x, y, r, color] of [
      [0.375, 0, 0.142, '#fffdf2'],
      [0.505, -0.208, 0.081, '#ffd065'],
    ] as const) {
      b.ball(color, [x, y, 0], r * 0.296, r, r * 0.28)
      b.ball(color, [x, y, 0], r * 0.865, r * 0.265, r * 0.28)
    }
    const glints = b.flush(root, false)
    glints.position.set(0, 0.972, 0.08)
    let model: ReturnType<typeof keepsake> | undefined
    let kind: Action | undefined
    return {
      key,
      memory: undefined as string | undefined,
      center,
      glints,
      change(action?: Action) {
        root.visible = !!action
        if (kind === action) return
        if (model) {
          model.removeFromParent()
          model.geometry.dispose()
          model.material.dispose()
        }
        kind = action
        model = action ? keepsake(root, action) : undefined
      },
    }
  })
  const ray = new T.Raycaster()
  const cursor = new T.Vector2()
  return {
    set(next: RoomProps['keepsakes']) {
      radio.visible = !next?.shelf
      snacks.visible = !next?.table
      ledge.visible = !!next?.wall
      for (const spot of spots) {
        const item = next?.[spot.key]
        // Retain only the target id, never a previously displayed photo.
        spot.memory = item?.id
        spot.change(item?.action)
      }
    },
    shine(time: number) {
      for (const [i, spot] of spots.entries()) {
        if (spot.memory) spot.glints.scale.setScalar(0.905 + 0.209 * Math.sin(time * 3.8 + i * 2))
      }
    },
    hit(x: number, y: number, bounds: DOMRect, camera: T.OrthographicCamera) {
      if (!bounds.width || !bounds.height) return
      cursor.set(((x - bounds.left) * 2) / bounds.width - 1, 1 - ((y - bounds.top) * 2) / bounds.height)
      ray.setFromCamera(cursor, camera)
      // An orthographic ray gives a stable thumb-sized hit area even for the thin edges.
      let closest = Math.max(0.75, (24 * (camera.right - camera.left)) / bounds.width) ** 2
      let id: string | undefined
      for (const spot of spots) {
        if (!spot.memory) continue
        const distance = ray.ray.distanceSqToPoint(spot.center)
        if (distance < closest) {
          closest = distance
          id = spot.memory
        }
      }
      return id
    },
  }
}
