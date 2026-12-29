import * as T from 'three'
import { canvasTexture } from './models'

export function seeded(seed: number) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223
    return (seed >>> 0) / 4294967296
  }
}

// A little paper grain survives downsampling without shimmering during rotation.
function grain(ctx: CanvasRenderingContext2D, random: () => number, contrast: number) {
  const { width, height } = ctx.canvas
  const pixels = ctx.getImageData(0, 0, width, height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (random() - 0.5) * contrast
    for (let j = 0; j < 3; j++) pixels.data[i + j] += n
  }
  ctx.putImageData(pixels, 0, 0)
}

export function surface(
  parent: T.Group,
  map: T.Texture,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  face: 'left' | 'floor' | 'back',
  lit = true,
) {
  const material = lit
    ? new T.MeshStandardMaterial({ map, roughness: 0.93 })
    : new T.MeshBasicMaterial({ map })
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), material)
  plane.position.set(x, y, z)
  if (face === 'floor') plane.rotation.x = -Math.PI / 2
  if (face === 'left') plane.rotation.y = Math.PI / 2
  plane.receiveShadow = lit
  parent.add(plane)
  return plane
}

// Soft diffusion from the two frosted shades. Transparent planes stay behind
// the actual globes so their edges remain readable even when zoomed out.
export function lampHalos(parent: T.Group) {
  const haze = canvasTexture(96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
    g.addColorStop(0, '#fff3de')
    g.addColorStop(0.28, '#ffddb298')
    g.addColorStop(0.5, '#ffc1903a')
    g.addColorStop(1, '#ffc19000')
    c.fillStyle = g
    c.fillRect(0, 0, 96, 96)
  })
  const halos = [
    [0.256, 2.37, 2.728, 1.03],
    [1.75, 2.022, -2.725, 0.69],
  ].map(([x, y, z, w]) => {
    const plane = surface(parent, haze, w, w, x, y, z, 'back', false)
    plane.rotation.set(-0.4, Math.PI / 4, 0, 'YXZ')
    plane.material.transparent = true
    plane.material.depthWrite = false
    return plane
  })
  return (night: boolean) => {
    for (const plane of halos) plane.material.opacity = night ? 0.81 : 0.24
  }
}

export function groundShade(parent: T.Group, walls = true) {
  const map = canvasTexture(640, 640, (c) => {
    // Silhouette of both walls projected behind the plinth.
    c.translate(320, 320)
    c.shadowColor = '#332b2a2b'
    c.shadowBlur = 9
    c.shadowOffsetX = walls ? -65 : -15
    c.shadowOffsetY = walls ? 116 : 19
    c.fillStyle = '#262321'
    c.fillRect(-124, -124, 248, 248)
    c.shadowBlur = 21
    c.shadowColor = '#2e262543'
    c.shadowOffsetX = -5
    c.shadowOffsetY = 6
    c.fillRect(-124, -124, 248, 248)
    c.shadowBlur = 4
    c.shadowOffsetX = -1
    c.shadowOffsetY = 3
    c.fillRect(-124, -124, 248, 248)
  })
  const ground = surface(parent, map, 16, 16, 0, -0.195, 0, 'floor', false)
  ground.material.transparent = true
  ground.material.depthWrite = false
}

// Bake the broad occlusion under furniture into the plaster. Moving figures
// and the window mullions still cast real directional shadows.
export function plaster(side: 'left' | 'back' | 'floor') {
  return canvasTexture(512, 512, (c) => {
    const floor = side === 'floor'
    const r = seeded(side.length)
    c.fillStyle = floor ? '#cbc9c6' : side === 'back' ? '#bebbb5' : '#d7d3cc'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 640; i++) {
      c.fillStyle = i % 2 ? '#847b6906' : '#fffaf516'
      c.fillRect(r() * 512, r() * 512, 3 + r() * 22, 2 + r() * 39)
    }
    const edge = (x: number, y: number, dx: number, dy: number) => {
      const g = c.createLinearGradient(x, y, x + dx, y + dy)
      g.addColorStop(0, '#231a1480')
      g.addColorStop(0.19, '#231a142e')
      g.addColorStop(1, '#231a1400')
      c.fillStyle = g
      c.fillRect(0, 0, 512, 512)
    }
    if (side === 'left') edge(512, 0, -82, 0)
    else edge(0, 0, 70, 0)
    if (floor) edge(0, 0, 0, 80)
    else edge(0, 512, 0, -168)
    if (side === 'left') {
      c.shadowColor = '#38292264'
      c.shadowBlur = 11
      c.fillStyle = '#8e8881'
      c.fillRect(124, 125, 145, 169)
    }
    if (floor) {
      c.translate(256, 256)
      const ao = (x: number, z: number, w: number, d: number, blur: number) => {
        c.shadowColor = '#211913dc'
        c.shadowBlur = blur
        c.fillStyle = '#7f756c'
        c.fillRect((x - w / 2) * 85, (z - d / 2) * 85, w * 85, d * 85)
      }
      ao(-1.65, -1.05, 2.47, 1.81, 38)
      ao(1.78, -2.59, 2.12, 0.67, 34)
      for (const x of [0.812, 2.819]) for (const z of [-2.815, -2.275]) ao(x, z, 0.074, 0.074, 6)
      ao(-2.49, 1.75, 0.69, 1.68, 42)
      ao(-2.47, -2.56, 0.42, 0.42, 11)
    }
    grain(c, r, 21)
    if (side === 'back')
      c.clearRect((512 * 0.64) / 6, (512 * 0.68) / 3.98, (512 * 2.9) / 6, (512 * 2.11) / 3.98)
  })
}

export function textile() {
  return canvasTexture(384, 352, (c) => {
    const r = seeded(993)
    c.fillStyle = '#403e3d'
    c.fillRect(0, 0, 384, 352)
    for (let x = 0; x < 384; x += 3) {
      c.fillStyle = '#e9dfcb0f'
      c.fillRect(x, 0, 1, 352)
    }
    for (let z = 0; z < 352; z += 3) {
      c.fillStyle = '#130f0b20'
      c.fillRect(0, z, 384, 1)
    }
    c.fillStyle = '#a99f8f'
    c.fillRect(364, 0, 2, 352)
    c.fillRect(371, 0, 1, 352)
    grain(c, r, 20)
  })
}

export function timber() {
  return canvasTexture(384, 128, (c) => {
    const r = seeded(239)
    c.fillStyle = '#845437'
    c.fillRect(0, 0, 384, 128)
    for (let i = 0; i < 380; i++) {
      const y = r() * 128
      c.strokeStyle = i % 2 ? '#371b101c' : '#f4cb9d10'
      c.lineWidth = 0.3 + r() * 1.4
      c.beginPath()
      c.moveTo(0, y)
      c.bezierCurveTo(120, y + r() * 6 - 3, 200, y + r() * 8 - 4, 384, y + 2 * r() - 1)
      c.stroke()
    }
    grain(c, r, 16)
  })
}

export function landscape() {
  return canvasTexture(384, 268, (c) => {
    const r = seeded(53)
    c.fillStyle = '#d8d6cf'
    c.fillRect(0, 0, 384, 268)
    c.fillStyle = '#f7f4e9'
    c.beginPath()
    c.arc(239, 74, 31, 0, 2 * Math.PI)
    c.fill()
    for (const [k, color] of ['#9d9e9a', '#747675', '#474749', '#242321'].entries()) {
      c.fillStyle = color
      let noise = 0
      c.beginPath()
      c.moveTo(0, 268)
      for (let x = 0; x <= 384; x++) {
        noise = noise * 0.95 + 5 * r() - 2.5
        c.lineTo(x, 110 + 32 * k + noise + 32 * Math.sin(x * 0.015 + k * 2) - (k > 1 ? r() * 14 : 0))
      }
      c.lineTo(384, 268)
      c.fill()
    }
    grain(c, r, 36)
  })
}

export function branches(night: boolean) {
  return canvasTexture(512, 384, (c) => {
    const r = seeded(33)
    const sky = c.createLinearGradient(0, 0, 20, 384)
    sky.addColorStop(0, night ? '#323e56' : '#e9e6df')
    sky.addColorStop(1, night ? '#75849a' : '#fffdf6')
    c.fillStyle = sky
    c.fillRect(0, 0, 512, 384)
    if (night) {
      c.fillStyle = '#ffecd6'
      c.beginPath()
      c.arc(336, 86, 24, 0, Math.PI * 2)
      c.fill()
    }
    const branch = (x: number, y: number, len: number, a: number, t: number, depth: number) => {
      c.lineWidth = t
      const nx = x + len * Math.sin(a),
        ny = y - len * Math.cos(a)
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo((x + nx) / 2 + len * (r() - 0.5) * 0.2, (y + ny) / 2, nx, ny)
      c.stroke()
      if (depth === 0) return
      branch(nx, ny, len * (0.7 + r() * 0.21), a + (r() - 0.5) * 0.61, t * 0.74, depth - 1)
      branch(
        nx,
        ny,
        len * (0.54 + r() * 0.4),
        a + (r() > 0.5 ? 1 : -1) * (0.28 + 0.58 * r()),
        t * 0.48,
        depth - 1,
      )
    }
    c.lineCap = 'round'
    c.strokeStyle = night ? '#26283344' : '#827d6d4d'
    branch(322, 434, 112, 0.03, 9, 8)
    branch(-32, 324, 154, 0.5, 9, 7)
    c.strokeStyle = night ? '#1c222dac' : '#474336a0'
    branch(61, 404, 109, 0.03, 19, 8)
    branch(66, 281, 134, 1.2, 4, 6)
    branch(582, 298, 172, -1.3, 8, 7)
    branch(458, -76, 126, -2.2, 3, 7)
    grain(c, r, 8)
  })
}
