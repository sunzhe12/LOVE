import type { Action, Entry, Gift, Member, Spot } from './model.ts'

export const objects: Record<Action, [string, Spot]> = {
  picnic: ['草莓蛋糕', 'table'],
  walk: ['旅行箱', 'shelf'],
  hug: ['爱心', 'wall'],
  photo: ['相机', 'shelf'],
  dance: ['唱片', 'table'],
  rest: ['月亮', 'wall'],
}
export const gifts: Record<Gift, string> = { tea: '递杯茶', flower: '送朵花', star: '送星星' }
export const places: Record<Spot, string> = { table: '茶几', shelf: '书架', wall: '墙架' }
export const spots = Object.keys(places) as Spot[]
export const giftKeys = Object.keys(gifts) as Gift[]
export const actionKeys = Object.keys(objects) as Action[]
export type Photo = Entry<'photo'>
export type Look = {
  hair: 'brown' | 'black' | 'honey'
  outfit: 'rose' | 'mint' | 'sky' | 'lilac' | 'orange'
}
export const defaultLooks: Look[] = [
  { hair: 'brown', outfit: 'rose' },
  { hair: 'black', outfit: 'mint' },
]
export const habitId = (who: string, action: Action) => 'habit_' + who + '_' + action
export const pinId = (spot: Spot) => 'pin_' + spot

export type PinSnapshot = Record<Spot, number>
export function pinSnapshot(rows: Entry[]) {
  const current: PinSnapshot = { table: 0, wall: 0, shelf: 0 }
  for (const row of rows) if (row.kind === 'pin' && !row.deleted) current[row.data.spot] = row.seq
  return current
}
export function samePins(a: PinSnapshot, b: PinSnapshot) {
  return spots.every((s) => a[s] === b[s])
}

// All three views project the same live records, including photos from v0.1.
// Never copy image bytes into a reply, a room prop or an evidence list.
export function projectLife(rows: Entry[], members: Member[]) {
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
  const votes = new Map<string, Entry<'habit'>>()
  const display: Partial<Record<Spot, Photo>> = {}
  const pinned = new Map<string, Spot>()
  const placed = new Set<string>()
  const pinVersions = pinSnapshot(rows)
  for (const r of rows) {
    if (r.deleted) continue
    if (r.kind === 'echo') {
      const p = images.get(r.data.photoId)
      if (!p || p.memberId === r.memberId) continue
      echoes.set(p.id, r)
    }
    if (r.kind === 'habit' && r.id === habitId(r.memberId, r.data.action)) votes.set(r.id, r)
    if (r.kind === 'pin') {
      const photo = images.get(r.data.photoId)
      if (!photo) continue
      const earlier = pinned.get(photo.id)
      // A write response may arrive just before the incremental tombstone for the old position.
      if (earlier) {
        if (pinVersions[earlier] >= r.seq) continue
        delete display[earlier]
      }
      display[r.data.spot] = photo
      placed.add(photo.id)
      pinned.set(photo.id, r.data.spot)
    }
  }
  for (const p of photos) {
    if (placed.has(p.id)) continue
    const preferred = objects[p.data.action][1]
    const spot = !display[preferred] ? preferred : spots.find((s) => !display[s])
    if (!spot) break
    display[spot] = p
  }
  function companion(reply?: Entry<'echo'>) {
    if (!reply) return
    const p = images.get(reply.data.companionId)
    return p?.memberId === reply.memberId ? p : undefined
  }
  const memberVote = (id: string, action: Action) => votes.get(habitId(id, action))?.data
  function active(action: Action) {
    if (members.length !== 2 || members[0].id === members[1].id) return
    const [a, b] = members.map((m) => memberVote(m.id, action))
    if (a?.state === 'yes' && b?.state === 'yes' && a.gift === b.gift) return a.gift
  }
  // Count once per target. Demo evidence never pushes a real interaction over the threshold.
  function evidence(action: Action, gift: Gift) {
    const matches = photos.filter((p) => p.data.action === action && echoes.get(p.id)?.data.gift === gift)
    const real = matches.filter((p) => !p.sample && !echoes.get(p.id)?.sample)
    const examples = matches.filter((p) => p.sample && echoes.get(p.id)?.sample)
    return real.length ? real : examples
  }
  function suggestion(action: Action) {
    return giftKeys
      .map((gift) => ({ gift, count: evidence(action, gift).length }))
      .filter((x) => x.count >= 2)
      .sort((a, b) => b.count - a.count)[0]
  }
  const pending = actionKeys.find((k) => !members.some((m) => memberVote(m.id, k)) && suggestion(k))
  const at = (x: Photo) => Math.max(x.data.createdAt ?? x.updatedAt, echoes.get(x.id)?.updatedAt ?? 0)
  const recent = [...photos].sort((a, b) => at(b) - at(a)).slice(0, 10)
  const latest: Photo | undefined = recent[0]
  // Suggest two independently uploaded views of the same date. Association requires an explicit send.
  function duet(me: string) {
    if (!latest || latest.sample || echoes.has(latest.id)) return
    const side = photos.find(
      (p) =>
        !p.sample &&
        p.memberId !== latest.memberId &&
        p.data.date === latest.data.date &&
        !echoes.has(p.id),
    )
    if (!side) return
    const [target, mine] = latest.memberId === me ? [side, latest] : [latest, side]
    return { target, mine }
  }
  const keepsakes = Object.fromEntries(
    spots.flatMap((s) => {
      const p = display[s]
      return p ? [[s, { id: p.id, image: p.data.image, action: p.data.action }]] : []
    }),
  )
  return {
    photos,
    images,
    echoes,
    display,
    pinned,
    pinVersions,
    companion,
    memberVote,
    active,
    evidence,
    suggestion,
    pending,
    latest,
    recent,
    duet,
    keepsakes,
  }
}

// Use one IndexedDB transaction for direct and indirect changes, just as the shared API does.
export function localChanges(rows: Entry[], updates: Entry[], expectedPins?: PinSnapshot) {
  if (expectedPins && !samePins(pinSnapshot(rows), expectedPins))
    throw Error('小屋位置已改变，请刷新后再摆放')
  const removed = new Set(updates.filter((r) => r.deleted && r.kind === 'photo').map((r) => r.id))
  const changes = new Map(updates.map((r) => [r.id, r]))
  const photo = (id: string) =>
    rows.find((p) => p.kind === 'photo' && !p.deleted && p.id === id && !removed.has(id))
  for (const r of updates) {
    if (r.deleted) continue
    if (r.kind === 'pin' && r.data.photoId) {
      if (!photo(r.data.photoId)) throw Error('照片已移除')
      const source = rows.find(
        (x) => x.kind === 'pin' && !x.deleted && x.id !== r.id && x.data.photoId === r.data.photoId,
      )
      if (source) {
        if (!expectedPins) throw Error('请先取消原位置的固定')
        changes.set(source.id, { ...source, deleted: true })
      }
    }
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
    if (r.kind === 'habit' && r.id !== habitId(r.memberId, r.data.action)) throw Error('只能确认自己的选择')
  }
  if (removed.size)
    for (const r of rows) {
      if (changes.has(r.id)) continue
      if ((r.kind === 'echo' || r.kind === 'pin') && removed.has(r.data.photoId))
        changes.set(r.id, { ...r, deleted: true })
      else if (r.kind === 'echo' && removed.has(r.data.companionId))
        changes.set(r.id, { ...r, data: { ...r.data, companionId: '' } })
    }
  return [...changes.values()]
}
