import * as T from 'three'
import { Clay, group, ivory, rose, yolk, wood, ink, type Shadow } from './models'
import type { Action } from '../lib/model'
import type { RoomProps } from './RoomScene'
import { defaultLooks } from '../lib/life'
import { avatar, type Avatar } from './avatar'
import { dailyPose, deskDisplay } from './daily'

import { giftExchange, type GiftPose } from './gifts'

const { PI, sin, cos } = Math

function toyCamera(b: Clay) {
  const forward: [number, number, number] = [PI / 2, 0, 0]
  b.box('#fff1ce', [0, 0, 0], [0.799, 0.508, 0.298], 0.081)
  b.box(rose, [0, -0.039, 0.151], [0.776, 0.237, 0.034], 0.021)
  b.box(ink, [0, 0.249, 0], [0.232, 0.133, 0.21], 0.029)
  b.pot(ink, [0, 0, 0.176], 0.172, 0.179, 0.126, forward)
  b.pot('#638094', [0, 0, 0.257], 0.121, 0.121, 0.061, forward)
  b.ball(ivory, [-0.047, 0.055, 0.285], 0.037)
  b.ball(yolk, [0.26, 0.248, 0], 0.071)
}

function sharedPose(stage: T.Group, a: Avatar) {
  const { root, hips, upper, head, limbs, contact, side, glance } = a
  const girl = side < 0,
    b = new Clay()
  const treat = group(limbs[0].hand, 0, 0.017, 0.079)
  if (girl) {
    b.pot('#d18a51', [0, 0.104, 0], 0.114, 0.013, 0.296)
    b.ball('#ffa9a1', [0, 0.304, 0], 0.135)
    b.ball(ivory, [0, 0.386, 0], 0.108)
    b.ball(rose, [0, 0.475, 0], 0.047)
  } else {
    b.pot('#f7d297', [0, 0.08, 0], 0.138, 0.107, 0.313)
    b.pot(wood, [0, 0.092, 0], 0.135, 0.12, 0.101)
    b.pot(ivory, [0, 0.247, 0], 0.15, 0.151, 0.051)
    b.line(
      rose,
      [
        [0, 0.27, 0],
        [0, 0.363, 0],
        [0.085, 0.388, 0],
      ],
      0.019,
    )
  }
  b.flush(treat)

  const target = new T.Vector3()
  return (action: Action | undefined, t: number, gift?: GiftPose) => {
    if (!action) {
      treat.visible = false
      return
    }
    if (root.parent !== stage) stage.add(root)
    root.scale.setScalar(1)
    hips.rotation.set(0, 0, 0)
    const beat = sin(t * 4.12)
    const breath = sin(t * 1.96 + side * 0.81)
    const dance = !gift && action === 'dance',
      walk = !gift && action === 'walk',
      picnic = !gift && action === 'picnic',
      hug = !gift && action === 'hug'
    const rest = !gift && action === 'rest',
      photo = !gift && action === 'photo',
      sit = picnic || rest
    const gait = t * 5.08 + side * 0.22
    const step = walk ? sin(gait) : 0
    const bounce = dance ? Math.max(0, -side * beat) : 0
    const close = T.MathUtils.smoothstep(cos(t * 1.38), -0.94, 0.46)
    const gives = gift?.sender === side
    const accept = gift ? gift.strength * (gives ? 1 - gift.pass : gift.pass) : 0
    const space = gift
      ? 0.796
      : hug
        ? 0.81 - 0.344 * close
        : rest
          ? 0.55
          : photo
            ? 0.619
            : dance
              ? 0.921
              : 0.792
    root.position.set(
      side * space + (walk ? 0.403 * sin(t * 1.024) : dance ? 0.12 * beat : 0),
      0,
      hug ? side * 0.069 : walk ? 0.123 * sin(t * 2.048) : 0,
    )
    root.rotation.y = gift
      ? -side * 0.427
      : hug
        ? -side * (0.362 + 0.52 * close)
        : walk
          ? 0.61 * cos(t * 1.024)
          : dance
            ? 0.46 * beat
            : side * (rest ? 0.047 : -0.164)
    hips.position.set(
      0,
      (sit ? 0.204 : 0.805) + bounce * 0.188 + (walk ? 0.064 * Math.abs(cos(gait)) - 0.049 : 0),
      0,
    )
    upper.rotation.z = hug
      ? -side * 0.269 * close
      : rest
        ? -side * 0.071
        : dance
          ? 0.147 * beat
          : walk
            ? 0.068 * step
            : 0.016 * breath
    upper.rotation.x = gift
      ? 0.055 + 0.036 * breath
      : sit
        ? -0.121
        : walk
          ? 0.095 + 0.029 * step
          : 0.017 * breath
    upper.rotation.y = dance ? 0.183 * sin(4.12 * t + 0.31) : walk ? -0.135 * step : 0
    upper.scale.y = 1 + 0.011 * breath
    const bite = picnic ? Math.pow(0.5 + 0.5 * sin(t * 1.49 - side), 2) : 0
    const nod = gift
      ? 0.083 * accept
      : rest
        ? 0.045 * breath
        : picnic
          ? 0.133 * bite
          : dance
            ? 0.104 * cos(t * 4.12)
            : walk
              ? 0.046 * cos(gait)
              : 0.018 * breath
    head.rotation.set(
      (gift ? -0.142 : sit ? -0.166 : -0.207) + nod,
      -side * (hug ? -0.274 * close : picnic ? 0.16 : gift ? 0.162 : 0.03) + 0.083 * sin(t * 0.992 + side),
      side * (hug ? 0.457 * close : rest ? 0.219 : 0.069) + 0.041 * breath,
    )
    glance(t, (!!gift && !gives && accept > 0.93) || rest || (hug && close > 0.924) || bite > 0.895)
    for (const joint of limbs) {
      const { sign, reach, step: stride, swing } = joint
      const outer = side === sign
      if (sit) stride(-1.476, 0.143, sign * 0.174, -1.17)
      else if (walk) {
        const back = Math.max(0, sign * cos(gait))
        const knee = 0.129 + 0.583 * back
        stride(0.471 * step * sign - knee * 0.47, knee, sign * 0.063, 0.43 * back)
      } else if (dance)
        stride(-0.335 * bounce * (1 + sign), bounce * 0.574, sign * (0.096 + 0.235 * bounce), bounce * 0.21)
      else stride(-0.037, 0.079, sign * 0.086, 0)
      if (hug || (gift && !outer)) {
        // Both rigs use the same prop position before converting the target to shoulder space.
        if (gift)
          target.set(
            side * (0.188 + 0.87 * Math.abs(gift.x)),
            gift.y - 0.191 - (1 - accept) * Math.abs(gift.x) * 0.34,
            0.581 + 0.07 * accept,
          )
        else
          target.set(
            side * (outer ? 0.96 - 0.812 * close : 0.24 - 0.49 * close),
            (outer ? 1.033 : 1.152) + 0.031 * breath,
            outer ? 0.522 + 0.02 * close : -0.326 * close,
          )
        upper.worldToLocal(stage.localToWorld(target))
        reach(target.x, target.y, target.z)
      } else if (gift) {
        const wave = gives ? 0 : accept
        swing(-0.66 + 0.514 * wave, sign * (0.39 + wave * (1.711 + 0.25 * sin(t * 7))), -0.365)
      } else if (dance)
        swing(
          -0.471 + 0.125 * beat,
          sign * (1.37 + sign * beat * 0.804),
          -0.365 - 0.134 * sin(t * 4.12 + sign),
        )
      else if (walk) swing(-0.474 * step * sign, sign * 0.266, -0.297 - 0.113 * step * sign)
      else if (photo)
        swing(outer ? -0.61 : -1.319, outer ? sign * (2.365 + 0.321 * sin(t * 7)) : sign * 0.287, -0.179)
      else if (picnic && sign < 0) reach(-0.284 + 0.119 * bite, 0.274 + 0.326 * bite, 0.528 + 0.045 * bite)
      else if (picnic) reach(0.293, 0.066, 0.382)
      else reach(0.233 * sign, 0.119, 0.374)
    }
    treat.visible = picnic
    if (picnic) {
      limbs[0].hand.getWorldQuaternion(treat.quaternion).invert()
      treat.rotateX(-bite * 0.16)
    }
    contact.position.y = 0.005
    contact.scale.set(1.85, 1.379, 1)
    contact.material.opacity = (sit ? 0.81 : 0.79) - bounce * 0.184
  }
}

export function couple(parent: T.Group, shade: Shadow, heads: T.Object3D[]) {
  const stage = group(parent, 0.68, 0.037, 0.68)
  stage.rotation.y = PI / 4
  const actors = [avatar(stage, true, shade), avatar(stage, false, shade)] as const
  heads.push(actors[0].head, actors[1].head)
  const shared = actors.map((a) => sharedPose(stage, a))
  const dailyActors = actors.map((a) => dailyPose(parent, a))
  const lightScreen = deskDisplay(parent)
  const targets: [T.Vector3, T.Vector3] = [new T.Vector3(), new T.Vector3()]
  const b = new Clay()
  const camera = group(stage, 0, 1.16, 0.746)
  toyCamera(b)
  const exchange = giftExchange(stage)
  b.flush(camera)
  const flash = new Clay()
  flash.ball('#fff7cf', [0, 0, 0], 0.196, 0.196, 0.047)
  const flashMesh = flash.flush(camera, false)
  flashMesh.position.z = 0.303
  const hearts = [-1, 0, 1].map((i) => {
    b.heart(i === 0 ? rose : '#da9987', [0, 0, 0], i === 0 ? 0.43 : 0.235)
    return b.flush(stage)
  })
  const sparks = Array.from({ length: 8 }, (_, i) => {
    b.heart([rose, yolk, '#ffc1c2'][i % 3], [0, 0, 0], 0.219)
    const spark = b.flush(stage, false)
    spark.visible = false
    return spark
  })
  return (
    { action, gift: kind, giftFrom, appearance, place, daily, feelings }: RoomProps,
    t: number,
    burst: number,
  ): readonly [T.Vector3, T.Vector3] | undefined => {
    stage.visible = !daily
    // Leave a strip behind the walking pair for the cat's seaside route.
    const outing = !!place && place !== 'home'
    stage.scale.setScalar(outing ? 0.78 : 0.63)
    stage.position.x = stage.position.z = outing ? 0.831 : 0.68
    lightScreen(!!daily?.includes('work'), t)
    const gift = exchange(daily ? undefined : kind, giftFrom, t)
    for (let i = 0; i < 2; i++) {
      actors[i].dress(appearance?.[i] ?? defaultLooks[i])
      if (daily) {
        shared[i](undefined, t)
        targets[i] = dailyActors[i].pose(daily[i], i === 1 && daily[0] === daily[1], t)
      } else {
        dailyActors[i].hide()
        shared[i](action, t, gift)
      }
    }
    if (daily) {
      dailyActors[0].lookToward(targets[1], t)
      dailyActors[1].lookToward(targets[0], t)
      return targets
    }
    for (let i = 0; i < sparks.length; i++) {
      const spark = sparks[i],
        age = burst - (i % 4) * 0.06
      spark.visible = age > 0 && age < 1
      if (!spark.visible) continue
      const side = i % 2 === 0 ? 1 : -1
      spark.position.set(
        side * (0.95 + age * (0.5 + i * 0.09)),
        1.27 + (1.72 + i * 0.169) * age,
        0.256 + 0.19 * cos(i * 4),
      )
      spark.rotation.set(-0.26, 0.328 * sin(i), side * age * 0.512)
      spark.scale.setScalar(sin(age * PI))
    }
    camera.visible = !gift && action === 'photo'
    flashMesh.visible = t % 2.5 < 0.154
    for (let i = 0; i < 3; i++) {
      const phase = t * 2.2 + i * 0.71
      const h = hearts[i]
      h.visible =
        !feelings?.some(Boolean) && (i === 1 || (!gift && (action === 'hug' || action === 'dance')))
      h.scale.setScalar((i === 1 ? 1.08 : 0.84) + 0.144 * sin(phase * 2))
      h.position.set(
        (i - 1) * 0.514 + 0.099 * sin(phase) + (gift ? 0.85 * gift.x * gift.strength : 0),
        (!gift && (action === 'rest' || action === 'picnic') ? 2.62 : 3.08) +
          0.127 * cos(phase) -
          0.185 * Math.abs(i - 1),
        0.216,
      )
      h.rotation.set(-0.311, 0.314 * sin(phase), -0.125 * cos(phase))
    }
  }
}
