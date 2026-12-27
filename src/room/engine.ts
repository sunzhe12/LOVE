import * as T from 'three'
import { addShadows, canvasTexture, group } from './models'
import { apartment } from './apartment'
import { couple } from './characters'
import { displays } from './keepsakes'
import type { RoomProps } from './RoomScene'

export function createEngine(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true })
  try {
    return makeRoom(renderer)
  } catch (error) {
    renderer.dispose()
    throw error
  }
}

export type Engine = ReturnType<typeof createEngine>

function makeRoom(renderer: T.WebGLRenderer) {
  const touch = matchMedia('(pointer: coarse)').matches
  const compact = touch && (navigator.hardwareConcurrency || 8) <= 4
  const shadowSize = touch ? 512 : 1024
  const scene = new T.Scene(),
    dollhouse = group(scene)
  const shadow = addShadows()
  const { frame, cat, updateClock, setNight, disposeWindow, snacks, radio } = apartment(dollhouse, shadow)
  const collection = displays(dollhouse, snacks, radio)
  const homeView = frame.material.map
  const animate = couple(dollhouse, shadow)
  const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 60)
  const light = new T.HemisphereLight()
  const sun = new T.DirectionalLight()
  sun.position.set(2.69, 4.27, -8.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  Object.assign(sun.shadow.camera, {
    left: -5.25,
    right: 5.25,
    bottom: -5.35,
    top: 5.35,
    near: 0.5,
    far: 18,
  })
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.026
  const fill = new T.DirectionalLight()
  fill.position.set(2.5, 3, 4.25)
  const lamp = new T.PointLight('#ffc380', 0, 6, 1.64)
  lamp.position.set(1.75, 2.022, -2.725)
  const glow = new T.PointLight('#ffbf91', 0, 5, 1.35)
  glow.position.set(0.256, 2.37, 2.728)
  const taskLamp = new T.PointLight('#ffb870', 0, 1.65, 1.7)
  taskLamp.position.set(-2.36, 1.28, 2.103)
  scene.add(light, sun, fill, lamp, glow, taskLamp)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  // Animated limbs need fewer shadow updates than the main camera.
  renderer.shadowMap.autoUpdate = !touch
  let shadowAge = 1
  let lastWidth = 0,
    lastHeight = 0,
    lastRatio = 0
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none'
  const roomCenter = new T.Vector3(0, 1.89, 0)
  const aim = roomCenter.clone(),
    offset = new T.Vector3()
  let target = Math.PI / 4,
    angle = target,
    time = 0.29,
    burst = 2
  return {
    night(enabled: boolean) {
      // Keep the camera, animation phase, photo and WebGL context on toggles.
      light.color.set(enabled ? '#98b9e8' : '#fffdfa')
      light.groundColor.set(enabled ? '#b6a8bd' : '#e0dbd4')
      light.intensity = enabled ? 0.79 : 1.16
      sun.color.set(enabled ? '#acccff' : '#fff5e7')
      sun.intensity = enabled ? 0.5 : 3.17
      fill.color.set(enabled ? '#ffdbc7' : '#f9f8ff')
      fill.intensity = enabled ? 0.64 : 0.67
      lamp.intensity = enabled ? 1.4 : 0.43
      glow.intensity = enabled ? 4.21 : 0.09
      taskLamp.intensity = enabled ? 0.63 : 0
      setNight(enabled)
    },
    resize(w: number, h: number) {
      if (!w || !h) return
      // Bound the backing buffer even on high-DPR phones and landscape tablets.
      const budget = compact ? 270000 : touch ? 460000 : 1200000
      const ratio = Math.min(
        devicePixelRatio || 1,
        compact ? 1.5 : touch ? 1.8 : 2,
        Math.sqrt(budget / (w * h)),
      )
      if (w === lastWidth && h === lastHeight && ratio === lastRatio) return
      lastWidth = w
      lastHeight = h
      lastRatio = ratio
      renderer.setDrawingBufferSize(w, h, ratio)
      const width = Math.max(9.45, (7.86 * w) / h)
      const height = (width * h) / w
      camera.left = -width / 2
      camera.right = width / 2
      camera.top = height / 2
      camera.bottom = -height / 2
      camera.updateProjectionMatrix()
    },
    rotate(delta: number) {
      // Keep the globe clear of faces and all three displays in reach at either end.
      target = T.MathUtils.clamp(target + delta, 0.46, Math.PI / 2 - 0.3)
    },
    callCat() {
      cat.call()
    },
    reset() {
      time = 0.29
      burst = 0
      shadowAge = 1
    },
    updateKeepsakes(next: RoomProps['keepsakes']) {
      collection.set(next)
      shadowAge = 1
    },
    hit(x: number, y: number, bounds: DOMRect) {
      return collection.hit(x, y, bounds, camera)
    },
    render(props: RoomProps, dt: number) {
      time += dt
      // The desk faces the wall. Pan round to a profile view when inspecting the typist.
      const atDesk =
        props.daily &&
        props.focus !== undefined &&
        props.daily[props.focus] === 'work' &&
        (props.focus === 0 || props.daily[0] !== 'work')
      const bearing = atDesk ? Math.max(0.04, target - 0.51) : target
      angle = dt ? T.MathUtils.lerp(angle, bearing, 1 - Math.exp(-dt * 8)) : bearing
      cat.update(dt, props.daily)
      updateClock()
      burst = dt > 0 ? burst + dt : 2
      collection.shine(time)
      const faces = animate(props, dt === 0 && props.gift && !props.daily ? 1 : time, burst)
      const near = props.focus === undefined ? undefined : faces?.[props.focus]
      const mix = dt ? 1 - Math.exp(-dt * 7.7) : 1
      // Move the camera and target together. World-space framing keeps both hands and props visible.
      aim.lerp(near ?? roomCenter, mix)
      const magnification = near ? 2.62 : 1
      const zoom = T.MathUtils.lerp(camera.zoom, magnification, mix)
      const next = Math.abs(zoom - magnification) < 0.001 ? magnification : zoom
      if (camera.zoom !== next) {
        camera.zoom = next
        camera.updateProjectionMatrix()
      }
      offset.set(Math.sin(angle) * 14, 8.04 - roomCenter.y, Math.cos(angle) * 14)
      camera.position.copy(aim).add(offset)
      camera.lookAt(aim)
      shadowAge += dt
      if (touch && (!dt || shadowAge >= (compact ? 0.12 : 0.064))) {
        renderer.shadowMap.needsUpdate = true
        shadowAge = 0
      }
      renderer.render(scene, camera)
    },
    updatePhoto(images: HTMLImageElement[]) {
      if (frame.material.map !== homeView) frame.material.map?.dispose()
      frame.material.map = images.length
        ? canvasTexture(touch ? 256 : 512, touch ? 179 : 358, (ctx) => {
            if (touch) ctx.scale(0.5, 0.5)
            ctx.fillStyle = '#fff5df'
            ctx.fillRect(0, 0, 512, 358)
            const width = images.length > 1 ? 250 : 512
            images.forEach((img, i) => {
              const scale = Math.min(img.naturalWidth / width, img.naturalHeight / 358)
              const w = width * scale,
                h = 358 * scale
              ctx.drawImage(
                img,
                (img.naturalWidth - w) / 2,
                (img.naturalHeight - h) / 2,
                w,
                h,
                i * (width + 12),
                0,
                width,
                358,
              )
            })
          })
        : homeView
    },
    dispose() {
      scene.traverse((node) => {
        if (node instanceof T.Mesh) {
          node.geometry.dispose()
          node.material.map?.dispose()
          node.material.dispose()
        }
      })
      if (frame.material.map !== homeView) homeView?.dispose()
      disposeWindow()
      sun.shadow.dispose()
      renderer.dispose()
      if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
    },
  }
}
