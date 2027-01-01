import type { Look } from './life.ts'
import type { Routine } from './routines.ts'
export const actions = {
  hug: '拥抱',
  dance: '跳舞',
  picnic: '野餐',
  walk: '散步',
  photo: '拍照',
  rest: '休息',
}
export type Action = keyof typeof actions
export const moods: Record<string, string> = {
  开心: '😄',
  想你: '🥰',
  平静: '😌',
  期待: '🤩',
  疲惫: '🥱',
  低落: '🥺',
  烦躁: '😣',
  生气: '😤',
}
export type Task = 'summary' | 'post' | 'caption' | 'plan'
export const tasks: Record<Task, string> = {
  summary: '时光总结',
  post: '朋友圈',
  caption: '照片文案',
  plan: '约会计划',
}
export type Gender = 'unspecified' | 'female' | 'male'
export type Member = { id: string; name: string; gender?: Gender }
export type Phase = 'period' | 'follicular' | 'luteal' | 'unknown'
export type Gift = 'tea' | 'flower' | 'star'
export type Souvenir =
  'shell' | 'bag' | 'cake' | 'case' | 'heart' | 'camera' | 'vinyl' | 'moon' | 'paw' | 'flower'
export type PhotoPlace = { latitude: number; longitude: number; name: string; accuracy?: number }
export type Data = {
  avatar: { image: string; style: number }
  decor: {
    item: 'bunny' | 'cactus' | 'star' | 'balloons' | 'none'
    color: 'peach' | 'mint' | 'lemon' | 'lilac'
  }
  cover: { image: string }
  windowView: {
    image: string
    city: string
    text: string
    localTime: string
    sky: 'sun' | 'cloud' | 'rain' | 'snow' | 'sunset' | 'moon'
  }
  look: Look
  cycleStatus: { day: string; phase: Phase }
  routine: Routine
  echo: { photoId: string; companionId: string; gift: Gift; text: string }
  couple: { date: string }
  date: { text: string; date: string; yearly: boolean }
  wish: { text: string; date: string; done: boolean }
  message: { text: string }
  photo: {
    text: string
    date: string
    image: string
    action: Action
    label: string
    souvenir?: Souvenir
    place?: PhotoPlace
  }
  mood: { text: string; mood: string }
}
export type Kind = keyof Data
export type Entry<K extends Kind = Kind> = {
  [T in K]: {
    kind: T
    id: string
    memberId: string
    data: Data[T] & { createdAt?: number }
    updatedAt: number
    seq: number
    sample?: boolean
    deleted?: boolean
  }
}[K]
export const dayMs = 86400000
export const two = (n: number) => String(n).padStart(2, '0')
export function iso(input: Date | number = Date.now()) {
  const d = new Date(input)
  return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-')
}
export const shift = (date: string, n: number) =>
  new Date(Date.parse(date) + dayMs * n).toISOString().slice(0, 10)
export const diff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / dayMs)
export const time = (ms: number) => two(new Date(ms).getHours()) + ':' + two(new Date(ms).getMinutes())
export const md = (date: string) => Number(date.slice(5, 7)) + '月' + Number(date.slice(-2)) + '日'
export const stamp = (r: Entry) => r.data.createdAt ?? r.updatedAt
export function relative(date: string, today = iso()) {
  const days = diff(today, date)
  return days === 0
    ? '今天'
    : days === 1
      ? '昨天'
      : date.slice(0, 4) === today.slice(0, 4)
        ? md(date)
        : date.replaceAll('-', '.')
}
// Yearly reminders for 29 February move to the last day of February in common years.
export function until(d: Data['date'], today = iso()) {
  if (!d.yearly || d.date >= today) return diff(d.date, today)
  function occurrence(year: number) {
    // Asking WebKit to parse 29 February in a common year yields Invalid Date.
    // March 1 always exists. Stepping back in UTC gives the last day of February.
    return d.date.endsWith('-02-29') ? shift(year + '-03-01', -1) : year + d.date.slice(4)
  }
  const year = Number(today.slice(0, 4))
  return diff(occurrence(year) < today ? occurrence(year + 1) : occurrence(year), today)
}
export function seed(): Entry[] {
  const today = iso()
  const entries: Entry[] = []
  function add<K extends Kind>(kind: K, data: Data[K], minutes: number, partner = false) {
    const createdAt = Date.now() - minutes * 60000
    entries.push({
      kind,
      id: kind === 'couple' ? 'couple' : 'sample-' + entries.length,
      memberId: partner ? 'him' : 'me',
      data: { ...data, createdAt },
      updatedAt: createdAt,
      seq: 0,
      sample: true,
    } as Entry)
  }
  add('couple', { date: shift(today, -520) }, 900000)
  add('date', { date: shift(today, 12), yearly: true, text: '第一次旅行纪念日' }, 3500)
  add('date', { date: shift(today, 36), yearly: true, text: '阿屿的生日' }, 3400)
  add('wish', { date: shift(today, -14), done: true, text: '一起做一顿烛光晚餐' }, 6000)
  add('wish', { date: '', done: false, text: '养一只橘色的小猫' }, 4200)
  add('wish', { date: '', done: false, text: '去山顶看一次日出' }, 3200)
  add('wish', { date: '', done: false, text: '一起坐热气球' }, 2200)
  add('message', { text: '今天拍的照片好好看，已经放进相册啦！' }, 12)
  add('message', { text: '下次去海边，我们也带上小橘吧 🐾' }, 6, true)
  add('mood', { mood: '开心', text: '和你散步的傍晚，风都是甜的。' }, 2)
  add('mood', { mood: '想你', text: '想快点见到你，一起去吃好吃的。' }, 1, true)
  // Illustrative check-ins only on labeled samples in the local demo.
  const demoPlaces: (PhotoPlace | undefined)[] = [
    { name: '厦门 · 环岛路', latitude: 24.4329, longitude: 118.1322 },
    { name: '上海 · 武康路', latitude: 31.2042, longitude: 121.4381 },
    undefined,
    { name: '京都 · 鸭川', latitude: 35.0042, longitude: 135.7721 },
    { name: '上海 · 武康路', latitude: 31.2037, longitude: 121.4382 },
    { name: '巴黎 · 卢森堡公园', latitude: 48.8462, longitude: 2.3372 },
  ]
  const samples: [string, Action, string][] = [
    ['海边的落日', 'walk', '海边'],
    ['周末的下午茶', 'picnic', '甜品'],
    ['小橘的午后', 'rest', '小猫'],
    ['粉色晚霞', 'photo', '风景'],
    ['春日野餐', 'picnic', '野餐'],
    ['一束花的浪漫', 'hug', '鲜花'],
  ]
  samples.forEach(([text, action, label], i) =>
    add(
      'photo',
      {
        image: '/art/photo' + i + '.webp',
        ...(demoPlaces[i] ? { place: demoPlaces[i] } : {}),
        date: shift(today, -[0, 1, 3, 6, 14, 21][i]),
        text,
        action,
        label,
      },
      40 + i * 1440,
      !!(i % 2),
    ),
  )
  const photos = entries.filter((r) => r.kind === 'photo')
  add(
    'echo',
    { photoId: photos[4].id, companionId: '', gift: 'tea', text: '给小野餐加一杯茉莉花茶。' },
    19000,
    true,
  )
  add('echo', { photoId: photos[1].id, companionId: '', gift: 'tea', text: '蛋糕配热茶，刚刚好。' }, 1400)
  add(
    'echo',
    {
      photoId: photos[0].id,
      companionId: photos[3].id,
      gift: 'star',
      text: '把我那天的晚霞，拼给你的海。',
    },
    8,
    true,
  )
  return entries
}
export function draft(task: Task, input: string) {
  const topic = input.trim().replace(/[。！？]+$/, '')
  switch (task) {
    case 'plan':
      return (
        '约会主题 · ' +
        topic +
        '\n\n前一天｜一起确认时间、预算和路线，查好天气，商量一个室内备选。\n当天 14:00｜在喜欢的小店碰面，各自为对方选一杯饮料。\n15:00–17:00｜把「' +
        topic +
        '」安排在这段时间，留出半小时随心走走。\n傍晚｜拍一张合照，在相册里写下今天最想记住的一刻。'
      )
    case 'caption':
      return topic + '。\n按下快门的时候，刚好也把喜欢存了下来。'
    case 'post':
      return '今天的快乐有迹可循。\n' + topic + '。\n还有镜头外，一直在笑的我们。🌷'
    case 'summary':
      return (
        '这段时间，我们一起留下了这些片段。\n\n' +
        topic +
        '。\n\n以后翻到这一页，希望我们还记得，当时为什么笑得那么开心。'
      )
  }
}
export function uid() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
}
