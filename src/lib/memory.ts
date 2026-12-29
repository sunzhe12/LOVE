import type { Action, Data, Souvenir } from './model.ts'

export const venues = {
  home: '家里',
  beach: '海边',
  mall: '商场',
  garden: '花园',
  camp: '露营',
  cafe: '咖啡馆',
  concert: '音乐节',
}
export type Venue = keyof typeof venues
export const souvenirs: Record<Souvenir, string> = {
  shell: '贝壳',
  bag: '购物袋',
  cake: '草莓蛋糕',
  paw: '小爪印',
  flower: '鲜花',
  case: '旅行箱',
  camera: '相机',
  heart: '爱心',
  vinyl: '音符',
  moon: '月亮',
}
export const artFor = (id: Souvenir) => '/art/wall-' + id + '.png'
export const venueArt = (place: Venue, night = false) =>
  '/art/venue-' + place + (night && !['home', 'beach', 'mall'].includes(place) ? '-night' : '') + '.png'
export const keepsake: Partial<Record<Venue, Souvenir>> = {
  beach: 'shell',
  mall: 'bag',
  garden: 'flower',
  camp: 'case',
  cafe: 'cake',
  concert: 'vinyl',
}
const destinations = new Map(Object.entries(keepsake).map(([place, item]) => [item, place as Venue]))
export const venueFor = (id?: Souvenir): Venue => (id && destinations.get(id)) || 'home'
const defaults: Record<Action, Souvenir> = {
  picnic: 'cake',
  walk: 'case',
  hug: 'heart',
  photo: 'camera',
  dance: 'vinyl',
  rest: 'moon',
}
export const seaside =
  /海边|海岸|海滩|沙滩|看海|海岛|海浪|大海|海风|海景|赶海|贝壳|冲浪|🌊|🐚|🏖|🏝|\b(?:beach|seaside|seashore|ocean)\b/i
export const shopping = /商场|商厦|购物|逛街|逛店|买衣服|逛超市|百货商店|奥特莱斯|🛍|\b(?:mall|shopping)\b/i
const hints: [RegExp, Souvenir][] = [
  [seaside, 'shell'],
  [shopping, 'bag'],
  [/猫|狗|小橘|萌宠|宠物|喵|🐱|🐶|🐾|\b(?:cat|dog|puppy|kitten)s?\b/i, 'paw'],
  [/花园|鲜花|束花|花店|花束|樱花|玫瑰花|赏花|看花|花海|💐|🌹|🌸/, 'flower'],
  [/蛋糕|甜品|甜点|下午茶|野餐|美食|咖啡|生日|🍰|🎂/, 'cake'],
  [/演唱会|音乐|跳舞|乐队|唱歌|舞台|🎵|🎶/, 'vinyl'],
  [/婚礼|拥抱|告白|求婚|结婚|情人节|纪念日|💗|💕|❤/, 'heart'],
  [/晚安|月亮|睡觉|午睡|小憩|🌙/, 'moon'],
  [/露营|野营|帐篷|篝火|⛺|🏕|旅行|旅途|出游|度假|旅游|徒步|🧳/, 'case'],
]
// Keep automatic choices derived so edits and old albums never need a migration.
export function souvenirFor({
  souvenir,
  text,
  label,
  action,
}: Pick<Data['photo'], 'souvenir' | 'text' | 'label' | 'action'>): Souvenir {
  if (souvenir && Object.hasOwn(souvenirs, souvenir)) return souvenir
  for (const source of [text, label]) {
    const match = hints.find(([rule]) => rule.test(source))
    if (match) return match[1]
  }
  return defaults[action]
}
