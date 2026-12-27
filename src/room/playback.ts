import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import type { Engine } from './engine'
import type { RoomProps } from './RoomScene'

// The SVG and WebGL rooms observe the same foreground, viewport and modal state.
export function playback(
  host: HTMLElement,
  engine: Engine | null,
  read: () => RoomProps,
  fallback: () => void,
) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0,
    timer = 0,
    last = 0,
    activeUntil = 0
  let inView = false,
    pageVisible = true,
    foreground = true,
    paused = true,
    disposed = false
  let sizeDirty = true

  function stop() {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    frame = timer = last = 0
  }
  function request() {
    if (!engine || paused || disposed || frame) return
    clearTimeout(timer)
    frame = requestAnimationFrame(draw)
  }
  function wake() {
    activeUntil = performance.now() + 8000
    request()
  }
  function later(ms: number) {
    // Let the next display refresh cover the last few milliseconds.
    if (ms > 8) timer = window.setTimeout(request, ms - 8)
    else request()
  }
  function draw(now: number) {
    frame = 0
    if (!engine || paused || disposed) return
    const period = now < activeUntil ? 1000 / 30 : 1000 / 12
    // RAF timestamps refer to the display refresh, which may predate the callback.
    // Check that timestamp as well as the timer to avoid doubling the frame rate.
    const remaining = period - (now - last)
    if (!reduce.matches && last && remaining > 1) {
      later(remaining)
      return
    }
    const started = performance.now()
    const dt = reduce.matches ? 0 : last ? Math.min((now - last) * 0.001, 0.125) : 1 / 30
    last = now
    try {
      if (sizeDirty) {
        engine.resize(host.clientWidth, host.clientHeight)
        sizeDirty = false
      }
      engine.render(read(), dt)
    } catch {
      fallback()
      return
    }
    // Reduced motion draws only on actual changes, including a direct (non-eased) rotation.
    if (reduce.matches) return
    // Once the first action cycle completes, keep the room alive at a lower cadence.
    // A timer avoids waking up at every refresh on 90/120 Hz screens.
    later(period - (performance.now() - started))
  }
  function visibility() {
    const inactive = !inView || document.hidden || !pageVisible || !foreground || !!host.closest('[inert]')
    if (disposed) return
    host.toggleAttribute('data-room-paused', inactive)
    if (inactive === paused) return
    paused = inactive
    if (paused) stop()
    else wake()
  }
  function pageHide() {
    pageVisible = false
    visibility()
  }
  function pageShow() {
    pageVisible = true
    visibility()
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio > 0
      visibility()
    },
    { threshold: [0, 0.001] },
  )
  const sizes = new ResizeObserver(() => {
    sizeDirty = true
    request()
  })
  const blocker = new MutationObserver(visibility)
  // The app sets inert on its shell while sheets are open. IntersectionObserver
  // still sees the obscured canvas, so observe this attribute separately.
  for (let node: HTMLElement | null = host; node; node = node.parentElement)
    blocker.observe(node, { attributes: true, attributeFilter: ['inert'] })
  observer.observe(host)
  sizes.observe(host)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', pageHide)
  window.addEventListener('pageshow', pageShow)
  reduce.addEventListener('change', wake)
  const native = Capacitor.isNativePlatform()
    ? App.addListener('appStateChange', (state) => {
        foreground = state.isActive
        visibility()
      }).catch(() => undefined)
    : undefined
  visibility()
  return {
    wake,
    dispose() {
      disposed = true
      stop()
      observer.disconnect()
      sizes.disconnect()
      blocker.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', pageHide)
      window.removeEventListener('pageshow', pageShow)
      reduce.removeEventListener('change', wake)
      void native?.then((listener) => listener?.remove()).catch(() => undefined)
    },
  }
}
