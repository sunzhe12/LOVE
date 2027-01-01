import { iso, time, type Data, type Entry, type Member } from './model.ts'
import { scenery } from './windowScenery.ts'

export type WindowView = Data['windowView']
export type Sky = WindowView['sky']
export const skyNames = {
  sun: '晴天',
  cloud: '多云',
  rain: '下雨',
  snow: '下雪',
  sunset: '晚霞',
  moon: '月夜',
} as const

// Slot order comes from the space, never from which phone is looking at it.
export function pairedWindows(rows: Entry[], members: Member[]) {
  return [0, 1].map((i) => {
    const id = members[i]?.id
    return id
      ? rows.find(
          (r): r is Entry<'windowView'> =>
            r.kind === 'windowView' && !r.deleted && r.memberId === id && r.id === 'windowView_' + id,
        )
      : undefined
  })
}

export function daylight(hour: number): Sky {
  return hour < 6 || hour >= 20 ? 'moon' : hour >= 17 ? 'sunset' : 'sun'
}
export function windowTime(now = new Date()) {
  return iso(now) + 'T' + time(now.getTime())
}
export function windowSource(view: WindowView, i: number) {
  return view.image || scenery(view.sky, i)
}

// Match object-fit: cover. Send only the visible portrait to the other phone,
// never the discarded edges of a landscape photo.
export function paneCrop(width: number, height: number, percent: number) {
  const scale = Math.min(width / 720, height / 1040)
  const w = 720 * scale,
    h = 1040 * scale
  const fraction = Math.max(0, Math.min(100, percent)) / 100
  return { x: (width - w) * fraction, y: (height - h) * fraction, w, h }
}
export function framePhoto(image: HTMLImageElement | null, percent: number) {
  if (!image?.complete || !image.naturalWidth || !image.naturalHeight)
    throw Error('照片还没有准备好，请稍后重试')
  const { x, y, w, h } = paneCrop(image.naturalWidth, image.naturalHeight, percent)
  const canvas = document.createElement('canvas')
  try {
    canvas.width = 720
    canvas.height = 1040
    const context = canvas.getContext('2d')
    if (!context) throw Error('无法裁切照片，请重试')
    context.drawImage(image, x, y, w, h, 0, 0, 720, 1040)
    const result = canvas.toDataURL('image/jpeg', 0.89)
    if (!result.startsWith('data:image/jpeg;base64,')) throw Error('无法保存窗景，请重试')
    return result
  } finally {
    canvas.width = canvas.height = 0
  }
}
