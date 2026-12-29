import type { Entry, Gift, Souvenir } from './model.ts'
import { souvenirFor } from './memory.ts'
export const gifts: Record<Gift, string> = { tea: '递杯茶', flower: '送朵花', star: '送星星' }
export const giftKeys = Object.keys(gifts) as Gift[]
export type Photo = Entry<'photo'>
export type Look = {
  hair: 'brown' | 'black' | 'honey'
  outfit: 'rose' | 'mint' | 'sky' | 'lilac' | 'orange'
}
export const defaultLooks: Look[] = [
  { hair: 'brown', outfit: 'rose' },
  { hair: 'black', outfit: 'mint' },
]

// The wall and album share the exact same photo records. No copies of image bytes.
export function projectLife(rows: Entry[]) {
  const photos = rows
    .filter((r): r is Photo => r.kind === 'photo' && !r.deleted)
    .sort(
      (a, b) =>
        b.data.date.localeCompare(a.data.date) ||
        (b.data.createdAt ?? b.updatedAt) - (a.data.createdAt ?? a.updatedAt) ||
        a.id.localeCompare(b.id),
    )
  const images = new Map(photos.map((p) => [p.id, p]))
  const echoes = new Map<string, Entry<'echo'>>()
  const wall = new Map<Souvenir, Photo[]>()
  for (const photo of photos) {
    const key = souvenirFor(photo.data)
    const group = wall.get(key)
    if (group) group.push(photo)
    else wall.set(key, [photo])
  }
  for (const row of rows) {
    if (row.deleted || row.kind !== 'echo') continue
    const target = images.get(row.data.photoId)
    if (target && target.memberId !== row.memberId) echoes.set(target.id, row)
  }
  function companion(reply?: Entry<'echo'>) {
    if (!reply) return
    const p = images.get(reply.data.companionId)
    return p?.memberId === reply.memberId ? p : undefined
  }
  const at = (x: Photo) => Math.max(x.data.createdAt ?? x.updatedAt, echoes.get(x.id)?.updatedAt ?? 0)
  const latest = photos.reduce<Photo | undefined>(
    (chosen, p) => (!chosen || at(p) > at(chosen) ? p : chosen),
    undefined,
  )
  return { photos, images, echoes, companion, wall, latest }
}

// Use one IndexedDB transaction for direct and indirect changes, just as the shared API does.
export function localChanges(rows: Entry[], updates: Entry[]) {
  const removed = new Set(updates.filter((r) => r.deleted && r.kind === 'photo').map((r) => r.id))
  const changes = new Map(updates.map((r) => [r.id, r]))
  const photo = (id: string) =>
    rows.find((p) => p.kind === 'photo' && !p.deleted && p.id === id && !removed.has(id))
  for (const r of updates) {
    if (r.deleted) continue
    if (r.kind === 'echo') {
      const target = photo(r.data.photoId)
      if (!target || target.memberId === r.memberId) throw Error('只能回应另一半的照片')
      if (r.data.companionId && photo(r.data.companionId)?.memberId !== r.memberId)
        throw Error('请重新选择自己的照片')
      if (
        rows.some(
          (x) =>
            x.kind === 'echo' &&
            (x.id === r.id
              ? x.memberId !== r.memberId || x.data.photoId !== r.data.photoId
              : x.data.photoId === r.data.photoId),
        )
      )
        throw Error('回应已更新，请刷新后重试')
    }
  }
  if (removed.size)
    for (const r of rows) {
      if (changes.has(r.id)) continue
      if (r.kind === 'echo' && removed.has(r.data.photoId)) changes.set(r.id, { ...r, deleted: true })
      else if (r.kind === 'echo' && removed.has(r.data.companionId))
        changes.set(r.id, { ...r, data: { ...r.data, companionId: '' } })
    }
  return [...changes.values()]
}
