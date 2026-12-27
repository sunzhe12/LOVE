import * as T from 'three'
import { Clay, group, ivory, rose, sage, yolk } from './models'
import type { Gift } from '../lib/model'
import { giftKeys } from '../lib/life'

export type GiftPose = {
  sender: number
  x: number
  y: number
  pass: number
  strength: number
  time: number
}

function tea(parent: T.Group) {
  const root = group(parent)
  const b = new Clay()
  b.line(
    rose,
    [
      [0.175, 0.133, 0],
      [0.388, 0.093, 0],
      [0.346, -0.071, 0],
      [0.154, -0.112, 0],
    ],
    0.052,
  )
  b.pot(rose, [0, 0, 0], 0.273, 0.207, 0.4)
  b.pot(ivory, [0, 0.191, 0], 0.282, 0.283, 0.068)
  b.pot('#975932', [0, 0.229, 0], 0.231, 0.231, 0.019)
  b.heart(ivory, [0, -0.008, 0.25], 0.214)
  b.flush(root)
  for (const x of [-0.061, 0.061]) {
    b.line(
      '#fff7e9',
      [
        [x, 0, 0],
        [x - 0.023, 0.103, 0],
        [x + 0.032, 0.174, 0],
        [x, 0.254, 0],
      ],
      0.024,
    )
  }
  const steam = b.flush(root, false)
  return { root, steam }
}

function flowers(parent: T.Group) {
  const root = group(parent)
  const b = new Clay()
  for (const sign of [-1, 1]) {
    b.ball(sage, [sign * 0.23, 0.059, 0], 0.081, 0.205, 0.078, [0, 0, -sign * 0.97])
  }
  b.pot('#ffe2b0', [0, -0.081, 0], 0.226, 0.046, 0.462)
  b.daisy([-0.179, 0.265, 0.09], 0.193, ivory)
  b.daisy([0.147, 0.286, 0.059], 0.222, '#d17680')
  b.daisy([0.011, 0.102, 0.172], 0.178, '#e4b4a2')
  for (const sign of [-1, 1])
    b.ball(rose, [sign * 0.083, -0.117, 0.151], 0.103, 0.047, 0.035, [0, 0, sign * 0.389])
  b.flush(root)
  return root
}

function luckyStar(parent: T.Group) {
  const root = group(parent)
  const b = new Clay()
  b.star(yolk, [0, 0, 0], 0.718)
  b.star('#ffdc82', [0, 0, 0.081], 0.532)
  b.star(ivory, [0.358, 0.28, 0], 0.126)
  b.star(ivory, [-0.315, 0.217, 0], 0.094)
  b.flush(root, false)
  return root
}

// Share a single stage position between the gift and both avatars' hands.
export function giftExchange(stage: T.Group) {
  const tray = group(stage)
  const cup = tea(tray)
  const models = { tea: cup.root, flower: flowers(tray), star: luckyStar(tray) }
  const pose: GiftPose = { sender: -1, x: 0, y: 0, pass: 0, strength: 0, time: 0 }
  return (kind: Gift | undefined, from = 0, t: number): GiftPose | undefined => {
    tray.visible = !!kind
    if (!kind) return
    for (const key of giftKeys) models[key].visible = key === kind
    const time = t % 5.6
    const pass = T.MathUtils.smoothstep(time, 1, 3.56)
    const sender = from === 1 ? 1 : -1
    const arc = Math.sin(Math.PI * pass)
    pose.sender = sender
    pose.pass = pass
    pose.time = time
    pose.strength = T.MathUtils.smoothstep(time, 0, 0.51) * (1 - T.MathUtils.smoothstep(time, 4.82, 5.6))
    pose.x = sender * (0.482 - pass * 0.964)
    pose.y = 1.052 + 0.208 * arc + 0.045 * Math.sin(time * 4)
    tray.position.set(pose.x, pose.y, 0.717)
    tray.rotation.set(-0.269, 0.203 * Math.cos(time * 2), sender * (0.147 - 0.314 * pass))
    tray.scale.setScalar(pose.strength)
    cup.steam.position.y = 0.297 + 0.043 * Math.sin(time * 4)
    cup.steam.scale.y = 1 + 0.164 * Math.cos(time * 4)
    return pose
  }
}
