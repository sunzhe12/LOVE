import { matchPhoto, type PhotoMatch } from '../vision/index.ts'
import type { UploadDraft } from './uploadDraft'

export const maxSelection = 9

export function dateWarning(date: string, today: string) {
  return !date
    ? '请选择拍摄日期'
    : date.length !== 10 || date < '1900-01-01' || date > today
      ? '拍摄日期应在 1900 年 1 月 1 日至今天之间'
      : ''
}

// Preserve the previous intent on a retry, even when local recognition is
// unavailable now. Never perform multiple full image decodes concurrently.
export async function preparePhoto(
  photo: UploadDraft,
  room: boolean,
  marker: string,
  preview?: PhotoMatch,
) {
  if (photo.attempt) return { ...photo, attempt: { ...photo.attempt, room, marker } }
  const choice = photo.manual
    ? { action: photo.manual, label: '手动选择' }
    : (preview ?? (await matchPhoto(photo.image, photo.text)))
  const label = 'source' in choice ? choice.source + ' · ' + choice.label : choice.label
  return { ...photo, attempt: { action: choice.action, label, room, marker } }
}

export type Prepared = Awaited<ReturnType<typeof preparePhoto>>

// Every request retains its own create-only ID. Limit the in-flight base64
// payloads; a slow or failed upload should not block the rest of a selection.
export async function saveSelection(
  photos: Prepared[],
  send: (photo: Prepared) => Promise<void>,
  active: () => boolean,
  progress: (done: number, failed: number) => void,
) {
  const saved = new Set<string>()
  let firstError: unknown
  let cursor = 0,
    failed = 0
  async function worker() {
    while (cursor < photos.length && active()) {
      const photo = photos[cursor++]
      try {
        await send(photo)
        saved.add(photo.id)
      } catch (error) {
        firstError ??= error
        failed++
      }
      if (active()) progress(saved.size, failed)
    }
  }
  await Promise.all([worker(), worker()])
  return { saved, firstError, remaining: photos.filter((p) => !saved.has(p.id)) }
}
