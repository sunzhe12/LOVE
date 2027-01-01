import * as T from 'three'
import { addShadows, canvasTexture, group } from './models'
import { apartment } from './apartment'
import { couple } from './characters'
import { houseCat } from './cat'
import { beach } from './beach'
import { mall } from './mall'
import { getaway } from './getaways'
import { displayStands } from './dressing'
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
  const home = group(dollhouse)
  const { frame, windowPlane, updatePane, updateClock, setNight, disposeWindow } = apartment(home, shadow)
  const cat = houseCat(dollhouse, shadow)
  const homeView = frame.material.map
  const heads: T.Object3D[] = []
  const animate = couple(dollhouse, shadow, heads)
  const display = displayStands(home)
  const anchor = new T.Vector3(),
    scale = new T.Vector3()
  const tags = [new T.Vector2(), new T.Vector2()]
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
    sceneryTime = 0,
    burst = 2
  // Share the renderer, characters and cat across all scenes. Each outing
  // is built on its first visit and kept until this room unmounts.
  type Place = NonNullable<RoomProps['place']>
  const sets: Partial<Record<Exclude<Place, 'home'>, ReturnType<typeof beach> | ReturnType<typeof mall>>> =
    {}
  let location: Place = 'home',
    dark = false
  function illuminate(enabled: boolean) {
    dark = enabled
    const sea = location === 'beach' || location === 'camp' || location === 'garden',
      shops = location !== 'home' && !sea
    light.color.set(enabled ? '#98b9e8' : '#fffdfa')
    light.groundColor.set(enabled ? '#b6a8bd' : '#e0dbd4')
    light.intensity = enabled ? (location === 'home' ? 0.79 : 0.91) : sea ? 1.32 : 1.16
    sun.color.set(enabled ? '#acccff' : '#fff5e7')
    if (sea) sun.position.set(-3.2, 6, 4.6)
    else if (shops) sun.position.set(3.4, 7, 4.6)
    else sun.position.set(2.69, 4.27, -8.5)
    sun.intensity = enabled ? 0.5 : shops ? 2.22 : 3.17
    fill.color.set(enabled ? '#ffdbc7' : '#f9f8ff')
    fill.intensity = enabled ? 0.64 : 0.67
    if (location === 'home') {
      lamp.position.set(1.75, 2.022, -2.725)
      glow.position.set(0.256, 2.37, 2.728)
      taskLamp.position.set(-2.36, 1.28, 2.103)
      lamp.intensity = enabled ? 1.4 : 0.43
      glow.intensity = enabled ? 4.21 : 0.09
      taskLamp.intensity = enabled ? 0.63 : 0
      setNight(enabled)
    } else {
      lamp.position.set(shops ? 0.18 : -1.86, shops ? 2.02 : 1.64, shops ? -1.382 : 1.78)
      glow.position.set(shops ? -1.9 : 1.956, shops ? 2.26 : 2.017, shops ? 0.87 : 2.337)
      taskLamp.position.set(1.33, 1.74, 1.527)
      if (location === 'camp') {
        lamp.position.set(1.85, 1.1, -1.42)
        glow.position.set(-1.1, 1.42, -1.01)
      }
      lamp.intensity =
        location === 'camp' ? (enabled ? 4.5 : 1.15) : shops ? (enabled ? 3.8 : 0.68) : enabled ? 2.21 : 0
      glow.intensity = location === 'concert' ? 3.5 : shops ? (enabled ? 4.0 : 1.33) : enabled ? 2.785 : 0
      taskLamp.intensity = shops && enabled ? 0.47 : 0
      sets[location]?.night(enabled)
    }
    shadowAge = 1
  }
  function changePlace(next: Place) {
    if (location !== 'home') sets[location]!.root.visible = false
    location = next
    home.visible = next === 'home'
    if (next !== 'home') {
      const place = (sets[next] ??=
        next === 'beach'
          ? beach(dollhouse, shadow)
          : next === 'mall'
            ? mall(dollhouse, shadow)
            : getaway(dollhouse, shadow, next))
      place.root.visible = true
    }
    angle = target = Math.PI / 4
    roomCenter.y = next === 'beach' ? 1.34 : 1.89
    aim.copy(roomCenter)
    camera.zoom = 1
    camera.updateProjectionMatrix()
    illuminate(dark)
  }
  return {
    night: illuminate,
    updatePane,
    hitWindow(clientX: number, clientY: number) {
      if (location !== 'home') return false
      const bounds = renderer.domElement.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return false
      const ray = new T.Raycaster()
      ray.setFromCamera(
        new T.Vector2(
          ((clientX - bounds.left) * 2) / bounds.width - 1,
          1 - ((clientY - bounds.top) * 2) / bounds.height,
        ),
        camera,
      )
      return ray.intersectObject(windowPlane, false).length > 0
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
      // Leave faces unobstructed at either end of the drag.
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
    render(props: RoomProps, dt: number) {
      const place = props.place ?? 'home'
      if (place !== location) changePlace(place)
      time += dt
      // The desk faces the wall. Pan round to a profile view when inspecting the typist.
      const atDesk =
        props.daily &&
        props.focus !== undefined &&
        props.daily[props.focus] === 'work' &&
        (props.focus === 0 || props.daily[0] !== 'work')
      const bearing = atDesk ? Math.max(0.04, target - 0.51) : target
      angle = dt ? T.MathUtils.lerp(angle, bearing, 1 - Math.exp(-dt * 8)) : bearing
      cat.update(dt, props.daily, place !== 'home')
      if (place === 'home') {
        updateClock()
        display(props.decor)
      } else {
        // Replaying a gesture should not restart the tide or sway of the leaves.
        sceneryTime += dt
        sets[place]?.update(sceneryTime)
      }
      burst = dt > 0 ? burst + dt : 2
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
      // Use actual head positions after skeletal animation and camera projection.
      // Keep emoji size in CSS pixels even on close-up and high-density displays.
      if (props.feelings?.some(Boolean)) {
        const icons = renderer.domElement.parentElement?.querySelectorAll<HTMLElement>('.actor-feeling')
        if (!icons?.length) return
        for (const [i, head] of heads.entries()) {
          scale.setFromMatrixScale(head.matrixWorld)
          anchor.setFromMatrixPosition(head.matrixWorld)
          anchor.y += scale.y * (i === 0 ? 0.925 : 0.852)
          anchor.project(camera)
          tags[i].set(((anchor.x + 1) * lastWidth) / 2, ((1 - anchor.y) * lastHeight) / 2 - 14)
        }
        const separation = tags[1].x - tags[0].x
        if (
          Math.abs(tags[0].y - tags[1].y) < 27 &&
          Math.abs(separation) < 27 &&
          props.feelings.every(Boolean)
        ) {
          const delta = (27 - Math.abs(separation)) * 0.5 * (separation < 0 ? -1 : 1)
          tags[0].x -= delta
          tags[1].x += delta
        }
        icons.forEach((icon, i) => {
          const { x, y } = tags[i]
          icon.hidden =
            !props.feelings?.[i] ||
            x < 0 ||
            x > lastWidth ||
            y > lastHeight ||
            y < -10 ||
            (props.focus !== undefined && props.focus !== i)
          icon.style.transform =
            'translate3d(' + Math.round(x - 12) + 'px,' + Math.round(Math.max(0, y - 12)) + 'px,0)'
        })
      }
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
