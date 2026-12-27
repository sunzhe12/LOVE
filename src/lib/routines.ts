import { iso, stamp, type Entry, type Member } from './model.ts'

export const activities = {
  work: '工作',
  read: '读书',
  tea: '喝茶',
  music: '听歌',
  nap: '小憩',
} as const
export type Activity = keyof typeof activities
export type Daily = readonly [Activity, Activity]
export const activityKeys = Object.keys(activities) as Activity[]
export type DayType = 'weekday' | 'weekend'
export type Choice = Activity | 'auto'
export type Routine = Record<DayType, Choice[]>
export const periods = [
  { label: '清晨', from: 6, to: 10 },
  { label: '上午', from: 10, to: 14 },
  { label: '午后', from: 14, to: 18 },
  { label: '傍晚', from: 18, to: 22 },
  { label: '夜里', from: 22, to: 6 },
]
export function daySlot(now: Date) {
  const h = now.getHours(),
    day = now.getDay()
  const type: DayType = day === 0 || day === 6 ? 'weekend' : 'weekday'
  const slot = periods.findIndex((p) => h >= p.from && h < p.to)
  return { type, index: slot === -1 ? periods.length - 1 : slot }
}
export const routineId = (memberId: string) => 'routine_' + memberId
export const emptyRoutine = (): Routine => ({
  weekday: periods.map(() => 'auto'),
  weekend: periods.map(() => 'auto'),
})
export function scheduleOf(rows: Entry[], owner: string) {
  return rows.find(
    (row): row is Entry<'routine'> =>
      row.kind === 'routine' && row.id === routineId(owner) && row.memberId === owner && !row.deleted,
  )
}
// The two sides always follow the original member order, even on the second phone.
const defaults: Record<DayType, Daily[]> = {
  weekday: [
    ['tea', 'music'],
    ['work', 'read'],
    ['read', 'work'],
    ['music', 'tea'],
    ['read', 'nap'],
  ],
  weekend: [
    ['nap', 'tea'],
    ['music', 'read'],
    ['tea', 'music'],
    ['read', 'tea'],
    ['nap', 'music'],
  ],
}
export function fallback(type: DayType, index: number, side: number) {
  return defaults[type][index][side]
}
export function atHome(rows: Entry[], members: Member[], now: Date): Daily {
  const { type, index } = daySlot(now)
  function forMember(side: 0 | 1) {
    const setting = scheduleOf(rows, members[side]?.id)?.data[type][index]
    return setting && setting !== 'auto' ? setting : fallback(type, index, side)
  }
  return [forMember(0), forMember(1)]
}

// Deliberately conservative. A suggestion never changes a plan on its own.
const cues: Record<Activity, RegExp> = {
  work: /工作|加班|办公|赶稿|写代码|写报告|开会|写论文|自习/,
  read: /读书|看书|读小说|阅读|翻书|看小说|读完|看绘本/,
  tea: /喝茶|冲茶|泡茶|下午茶|品茶|咖啡|奶茶|拿铁/,
  music: /音乐|听歌|弹琴|唱片|弹吉他|练琴|听曲/,
  nap: /小憩|午睡|睡觉|补觉|打盹|入睡|睡午觉/,
}
export function fromCaption(caption: string) {
  if (/(没有|不想|不再|没在|从不|拒绝|讨厌|不喜欢|不喝|不看|不读|不听|没喝|没看|没读|没听)/.test(caption))
    return
  const set = activityKeys.filter((k) => cues[k].test(caption))
  if (set.length !== 1) return
  const key = set[0]
  // Match negation next to the activity, without rejecting unrelated phrases
  // such as “不忙的时候看书”.
  const before = caption.slice(0, caption.search(cues[key]))
  if (/([不没别未](用|必|能|法|去|空|时间|需要)?|来不及)\s*$/.test(before)) return
  return key
}
export type Suggestion = { activity: Activity; dates: string[] }
export function suggestions(photos: Entry<'photo'>[], owner: string, type: DayType, now: Date) {
  const counts = periods.map(() => new Map<Activity, Set<string>>())
  for (const p of photos) {
    if (p.deleted || p.sample || p.memberId !== owner) continue
    const t = stamp(p)
    if (t > now.getTime() || now.getTime() - t > 56 * 86400000 || iso(t) !== p.data.date) continue
    const when = daySlot(new Date(t))
    if (when.type !== type) continue
    const key = fromCaption(p.data.text)
    if (!key) continue
    const map = counts[when.index]
    if (!map.has(key)) map.set(key, new Set())
    map.get(key)!.add(p.data.date)
  }
  return counts.map((map): Suggestion | undefined => {
    const best = [...map.entries()].sort((a, b) => b[1].size - a[1].size)
    if (!best.length || best[0][1].size < 2 || best[0][1].size === best[1]?.[1].size) return
    return { activity: best[0][0], dates: [...best[0][1]].sort().reverse() }
  })
}
