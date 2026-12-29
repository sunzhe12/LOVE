import { openDB, type DBSchema } from 'idb'
import type { Action, Data, PhotoPlace, Souvenir } from './model.ts'

// Scope both local roles separately. Two self-hosted servers can reuse the same room and member IDs.
export type DraftScope = [room: string, server: string, member: string, editId: string]
export type UploadDraft = {
  id: string
  createdAt: number
  ifSeq?: number
  image: string
  text: string
  date: string
  manual: Action | ''
  souvenir?: Souvenir
  place?: PhotoPlace
  // Retain the exact inferred label, even if the device uses a different model on retry.
  attempt?: { action: Action; label: string; room: boolean; marker?: string }
}

export function scopeFor(
  session: { roomId: string; base: string; memberId: string } | null,
  role: string,
  editId = '',
): DraftScope {
  return session ? [session.roomId, session.base, session.memberId, editId] : ['local', '', role, editId]
}

export function coordinateName({ latitude, longitude }: PhotoPlace) {
  const lat = Math.abs(latitude).toFixed(3) + (latitude < 0 ? '°S' : '°N')
  const lon = Math.abs(longitude).toFixed(3) + (longitude < 0 ? '°W' : '°E')
  return lat + ' · ' + lon
}

// Keep the one selected point only. A temporary live location may carry a
// timestamp, an expiry and an unedited address that do not belong in the album.
export function savedPlace(place: PhotoPlace) {
  const { latitude, longitude, accuracy } = place
  return {
    latitude,
    longitude,
    name: place.name.trim() || coordinateName(place),
    ...(accuracy !== undefined ? { accuracy } : {}),
  }
}

export function submission(draft: UploadDraft) {
  if (!draft.attempt) throw Error('请先选择小屋动作')
  const { image, text, date, attempt, id, createdAt, ifSeq } = draft
  const data: Data['photo'] = {
    image,
    text: text.trim(),
    date,
    action: attempt.action,
    label: attempt.label,
    ...(draft.souvenir ? { souvenir: draft.souvenir } : {}),
    ...(draft.place ? { place: savedPlace(draft.place) } : {}),
  }
  return { id, data, options: ifSeq === undefined ? { createOnly: true, createdAt } : { ifSeq } }
}

interface DraftDB extends DBSchema {
  drafts: { key: DraftScope; value: UploadDraft }
}

let database: ReturnType<typeof openDB<DraftDB>> | undefined
function db() {
  return (database ??= openDB<DraftDB>('heartnest-photo-drafts', 1, {
    upgrade(d) {
      d.createObjectStore('drafts')
    },
  }))
}

export async function readDraft(key: DraftScope) {
  return (await db()).get('drafts', key)
}

export function currentSession(key: DraftScope, token?: string) {
  const session = JSON.parse(localStorage.getItem('session') || 'null')
  if (key[0] === 'local') return !session
  return (
    session?.roomId === key[0] &&
    session.base === key[1] &&
    session.memberId === key[2] &&
    session.token === token
  )
}

export async function keepDraft(key: DraftScope, draft: UploadDraft, token?: string) {
  const storage = await db()
  // Check after opening IndexedDB, immediately before enqueueing a write. The token is never stored.
  if (!currentSession(key, token)) throw Error('空间已切换')
  // A quick reload after closing the sheet can end the page before the
  // normal auto-commit turn. Queue the commit with the last caption update.
  const tx = storage.transaction('drafts', 'readwrite')
  const written = tx.store.put(draft, key)
  tx.commit?.()
  await Promise.all([written, tx.done])
}

export async function forgetDraft(key: DraftScope, id: string, marker?: string) {
  const tx = (await db()).transaction('drafts', 'readwrite')
  const stored = await tx.store.get(key)
  // A slow acknowledgement must not delete edits made after reopening the sheet.
  if (stored?.id === id && (!marker || stored.attempt?.marker === marker)) await tx.store.delete(key)
  await tx.done
}

// IndexedDB sorts arrays after strings, so the upper bound covers every server/member/edit key.
const roomKeys = (roomId: string) => IDBKeyRange.bound([roomId], [roomId, []])

export async function clearPhotoDrafts(roomId: string, ids: string[]) {
  if (!ids.length) return true
  try {
    const removed = new Set(ids)
    const tx = (await db()).transaction('drafts', 'readwrite')
    for (const key of await tx.store.getAllKeys(roomKeys(roomId))) {
      // A draft awaiting acknowledgement may still use the "new photo" slot.
      const photoId = key[3] || (await tx.store.get(key))?.id
      if (photoId && removed.has(photoId)) await tx.store.delete(key)
    }
    await tx.done
    return true
  } catch {
    return false
  }
}

export async function clearRoomDrafts(roomId: string) {
  try {
    await (await db()).delete('drafts', roomKeys(roomId))
    return true
  } catch {
    return false
  }
}
