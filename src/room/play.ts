import type { Venue } from '../lib/memory'
export const playHint: Record<Venue, string> = {
  home: '点一下，送爱心',
  beach: '点一下，吹泡泡',
  mall: '点一下，放气球',
  garden: '点一下，落花雨',
  camp: '点一下，放飞萤火虫',
  cafe: '点一下，画拉花',
  concert: '点一下，撒彩带',
}
const hues: Record<Venue, string[]> = {
  home: ['#ed8a82', '#ee738c', '#f6ac83'],
  beach: ['#92cbed', '#77dcd8', '#fec5ca'],
  mall: ['#e89680', '#84b59d', '#f3b749'],
  garden: ['#ffb2c3', '#fa879c', '#f8d3ce'],
  camp: ['#fff297', '#fcff9b', '#d7ff90'],
  cafe: ['#fff2dc', '#ecbf90', '#ffead1'],
  concert: ['#f3be49', '#ff7297', '#8cd8e4', '#95afec'],
}

// Lightweight, bounded, local-only fingertip effects in both WebGL and SVG.
// They use the tap point and disappear on their own, leaving the sets tidy.
export function sprinkle(host: HTMLElement, venue: Venue, clientX?: number, clientY?: number) {
  const layer = host.querySelector('.play-effects')
  if (!layer) return
  const bounds = host.getBoundingClientRect()
  const burst = document.createElement('div')
  burst.className = 'sprinkle ' + venue
  burst.style.left = (clientX === undefined ? bounds.width / 2 : clientX - bounds.x) + 'px'
  burst.style.top = (clientY === undefined ? bounds.height * 0.5 : clientY - bounds.y) + 'px'
  while (layer.childElementCount >= 4) layer.firstElementChild?.remove()
  layer.appendChild(burst)
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
  const colors = hues[venue]
  const rain = venue === 'garden' || venue === 'concert'
  const count = reduced ? 4 : rain || venue === 'camp' ? 17 : 8
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('i')
    dot.style.color = colors[i % colors.length]
    burst.appendChild(dot)
    const a = (Math.PI * 2 * i) / count
    const dx = Math.sin(a) * (31 + Math.random() * 50)
    const dy = Math.cos(a) * (24 + Math.random() * 21)
    const transform = (x: number, y: number, s: number, r = 0) =>
      'translate(' + x + 'px,' + y + 'px) scale(' + s + ') rotate(' + r + 'deg)'
    const target = transform(dx, dy + (rain ? 65 : -88), 0.58, rain ? 176 : 0)
    const shape = transform(dx * 0.72, dy - 28, 0.6 + Math.random() * 0.64, rain ? 70 : 0)
    dot.animate(
      reduced
        ? [
            { opacity: 0.87, transform: transform(20 * Math.sin(a), 20 * Math.cos(a), 1) },
            { opacity: 0, transform: transform(20 * Math.sin(a), 20 * Math.cos(a), 1) },
          ]
        : [
            { opacity: 0, transform: transform(0, 0, 0.15) },
            { opacity: 0.97, transform: shape, offset: 0.3 },
            { opacity: 0, transform: target },
          ],
      {
        duration: reduced ? 450 : 1060 + Math.random() * 570,
        delay: reduced ? 0 : Math.random() * 110,
        fill: 'both',
        easing: 'ease-out',
      },
    )
  }
  window.setTimeout(() => burst.remove(), reduced ? 480 : 1800)
}
