import { diff, type Phase } from './model.ts'

export type Period = {
  id: string
  start: string
  end: string // Empty until the user records an end date.
  flow: string
  note: string
}

// Keep the legacy on-device diary in local mode. A new pairing never silently
// inherits the previous room's diary or permission to share a daily summary.
export function diaryKey(session: { roomId: string; memberId: string; base: string } | null) {
  return session ? 'cycles:' + JSON.stringify([session.base, session.roomId, session.memberId]) : 'cycles'
}

export function todayPhase(records: Period[], day: string): Phase {
  const recent = records
    .filter((r) => r.start <= day)
    .sort((a, b) => b.start.localeCompare(a.start))
    .slice(0, 4)
  const latest = recent[0]
  if (!latest) return 'unknown'
  const elapsed = diff(day, latest.start)
  // Missing end dates can be forgotten. Don't keep telling a partner
  // about an unconfirmed episode indefinitely or infer a different phase.
  if (!latest.end) return elapsed < 8 ? 'period' : 'unknown'
  if (day <= latest.end) return 'period'
  if (recent.length < 4) return 'unknown'
  const lengths = recent.slice(1).map((record, i) => diff(recent[i].start, record.start))
  const shortest = Math.min(...lengths),
    longest = Math.max(...lengths)
  if (shortest < 24 || longest > 38 || longest - shortest > 7 || elapsed >= shortest) return 'unknown'
  // Only label days where the entire observed range is on the same side of
  // the NHS's approximate 10–16 days before the following period.
  if (shortest - elapsed > 16) return 'follicular'
  if (longest - elapsed < 10) return 'luteal'
  return 'unknown'
}

export const phaseCopy = {
  period: {
    label: '经期 · 根据记录',
    self: '今天多照顾自己，累了就歇一会儿。',
    partner: '今天多关照她，问问她想休息，还是想要陪伴。',
  },
  follicular: {
    label: '可能处于卵泡期',
    self: '按自己的节奏安排今天，留意身体的感受。',
    partner: '问问她今天想做什么，一起安排轻松的活动。',
  },
  luteal: {
    label: '可能处于黄体期',
    self: '给自己留点休息时间，有需要就告诉对方。',
    partner: '先听听她的感受，问问有什么事可以分担。',
  },
  unknown: {
    label: '阶段暂不确定',
    self: '以今天的实际感受为准，无需按日历调整计划。',
    partner: '今天也问问她过得怎么样，按她的需要来陪伴。',
  },
} as const
