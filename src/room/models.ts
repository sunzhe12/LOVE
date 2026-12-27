import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type XYZ = [number, number, number]
const PI = Math.PI
export const ivory = '#f9f4ea',
  wood = '#845336',
  oak = '#aa7655'
export const rose = '#c96c5d',
  yolk = '#ce9e5e',
  sage = '#7b8870',
  ink = '#352e29'

export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

// Bake each rigid part into one vertex-coloured mesh. Furniture and decorations
// can share a single draw call while every joint of the characters stays movable.
export class Clay {
  private parts: T.BufferGeometry[] = []

  private add(shape: T.BufferGeometry, tint: string, [x, y, z]: XYZ, turn?: XYZ) {
    if (turn) shape.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...turn)))
    shape.translate(x, y, z)
    const count = shape.getAttribute('position').count
    const color = new T.Color(tint),
      rgb = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) color.toArray(rgb, i * 3)
    shape.setAttribute('color', new T.BufferAttribute(rgb, 3))
    shape.deleteAttribute('uv')
    if (!shape.index) shape.setIndex(Array.from({ length: count }, (_, i) => i))
    this.parts.push(shape)
  }
  ball(color: string, pos: XYZ, rx: number, ry = rx, rz = rx, turn?: XYZ) {
    const size = Math.max(rx, ry, rz)
    const seg = size < 0.08 ? 8 : size < 0.3 ? 12 : 20
    this.add(new T.SphereGeometry(1, seg, Math.ceil(seg * 0.7)).scale(rx, ry, rz), color, pos, turn)
  }
  box(color: string, pos: XYZ, dim: XYZ, radius = 0, turn?: XYZ) {
    this.add(
      radius ? new RoundedBoxGeometry(...dim, radius > 0.12 ? 2 : 1, radius) : new T.BoxGeometry(...dim),
      color,
      pos,
      turn,
    )
  }
  pot(color: string, pos: XYZ, top: number, base: number, height: number, turn?: XYZ) {
    this.add(
      new T.CylinderGeometry(top, base, height, Math.max(top, base) > 0.4 ? 32 : 16),
      color,
      pos,
      turn,
    )
  }
  line(color: string, points: XYZ[], thickness: number) {
    this.add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        points.length * 3,
        thickness,
        6,
      ),
      color,
      [0, 0, 0],
    )
  }
  star(color: string, pos: XYZ, size: number) {
    const star = new T.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (i * PI) / 5,
        r = i % 2 ? 0.25 : 0.5
      if (i === 0) star.moveTo(0, r)
      else star.lineTo(Math.sin(a) * r, Math.cos(a) * r)
    }
    star.closePath()
    this.relief(star, color, pos, size)
  }
  heart(color: string, pos: XYZ, size: number) {
    const shape = new T.Shape()
    shape.moveTo(0, -0.5)
    shape.bezierCurveTo(-0.86, 0.12, -0.37, 0.74, 0, 0.33)
    shape.bezierCurveTo(0.37, 0.74, 0.86, 0.12, 0, -0.5)
    this.relief(shape, color, pos, size)
  }
  relief(shape: T.Shape, color: string, [x, y, z]: XYZ, size: number) {
    this.add(
      new T.ExtrudeGeometry(shape, {
        depth: 0.1,
        bevelSize: 0.06,
        bevelThickness: 0.065,
        bevelSegments: 2,
        curveSegments: 8,
      }).scale(size, size, size),
      color,
      [x, y, z],
    )
  }
  daisy([x, y, z]: XYZ, r: number, color = ivory) {
    for (let i = 0; i < 7; i++) {
      const a = (i * 2 * PI) / 7
      this.ball(
        color,
        [x + Math.sin(a) * r * 0.62, y + Math.cos(a) * r * 0.62, z],
        r * 0.29,
        r * 0.45,
        r * 0.26,
        [0, 0, -a],
      )
    }
    this.ball(yolk, [x, y, z + r * 0.14], r * 0.42, r * 0.42, r * 0.23)
  }
  flush(parent: T.Object3D, lit = true) {
    const geometry = mergeGeometries(this.parts)
    this.parts = []
    const material = lit
      ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.89 })
      : new T.MeshBasicMaterial({ vertexColors: true })
    const item = new T.Mesh(geometry, material)
    item.castShadow = lit
    item.receiveShadow = lit
    parent.add(item)
    return item
  }
}

export function canvasTexture(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

export function addShadows() {
  const texture = canvasTexture(96, 96, (ctx) => {
    const grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    grad.addColorStop(0, '#090807')
    grad.addColorStop(0.43, '#100f0db5')
    grad.addColorStop(1, '#2f292400')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 96, 96)
  })
  const plane = new T.PlaneGeometry(1, 1)
  return (parent: T.Object3D, pos: XYZ, w: number, d: number, opacity = 0.35) => {
    const s = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity }),
    )
    s.position.set(...pos)
    s.rotation.x = -PI / 2
    s.scale.set(w, d, 1)
    parent.add(s)
    return s
  }
}
export type Shadow = ReturnType<typeof addShadows>
