export const KiB = 1024
export const MiB = 1024 * KiB

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export function check(condition, message = '请求参数有误') {
  if (!condition) throw new ApiError(400, 'INVALID_INPUT', message)
}

export function keys(value, allowed) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  for (const k of Object.keys(value)) check(allowed.includes(k), '请求包含不支持的字段')
}

export function string(value, max, empty = false) {
  check(
    typeof value === 'string' && value.length <= max && (empty || value.trim()),
    '文字为空或超出长度限制',
  )
  return value.trim()
}

export function memberName(value) {
  const name = string(value, 32)
  check(!/[\x00-\x1f\x7f]/.test(name), '昵称不能包含控制字符')
  return name
}

function date(value, allowEmpty = false) {
  if (allowEmpty && value === '') return
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), '日期格式应为 YYYY-MM-DD')
  const dt = new Date(value)
  check(Number.isFinite(dt.getTime()) && dt.toISOString().startsWith(value), '日期不存在')
}

// 只接收客户端重编码的位图，拒绝远程跟踪地址、SVG 和非图像数据。
function image(value, jpegOnly = false) {
  const bad = jpegOnly ? '请上传 JPEG 图片' : '请上传 JPEG、PNG 或 WebP 照片'
  check(typeof value === 'string', bad)
  const prefix = /^data:image\/(jpeg|png|webp);base64,/.exec(value)
  check(prefix && (!jpegOnly || prefix[1] === 'jpeg'), bad)
  const base64 = value.slice(prefix[0].length)
  check(base64.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(base64), bad)
  const bytes = Buffer.from(base64.slice(0, 32), 'base64')
  const kind = prefix[1]
  check(bytes.length >= 12, bad)
  if (kind === 'jpeg') check(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255, bad)
  if (kind === 'png') check(bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', bad)
  if (kind === 'webp')
    check(bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP', bad)
}

const schema = {
  message: ['text'],
  photo: ['image', 'text', 'date', 'action', 'label'],
  date: ['text', 'date', 'yearly'],
  wish: ['text', 'done', 'date'],
  mood: ['text', 'mood'],
  couple: ['date'],
  echo: ['photoId', 'companionId', 'gift', 'text'],
  habit: ['action', 'gift', 'state'],
  pin: ['spot', 'photoId'],
  routine: ['weekday', 'weekend'],
  avatar: ['image', 'style'],
  cover: ['image'],
  look: ['hair', 'outfit'],
  cycleStatus: ['day', 'phase'],
}

const actions = ['hug', 'dance', 'picnic', 'walk', 'photo', 'rest']
export const spots = ['table', 'shelf', 'wall']
const validId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(value)
const validSeq = (value) => Number.isSafeInteger(value) && value >= 0
export const personalKinds = new Set(['routine', 'avatar', 'cover', 'look', 'cycleStatus'])
const personalId = new RegExp('^(' + [...personalKinds].join('|') + ')_[0-9a-f-]{36}$')
const activities = new Set(['auto', 'work', 'read', 'tea', 'music', 'nap'])
const habitId = new RegExp('^habit_([0-9a-f-]{36})_(' + actions.join('|') + ')$')

// 旧版自定义记录若恰好用了新标识，仍可原样编辑和删除。
export function checkNewId({ kind, id }) {
  check(kind === 'pin' || !spots.some((spot) => id === 'pin_' + spot), '该标识已保留给小屋摆设')
  check(personalKinds.has(kind) || !personalId.test(id), '该标识已保留给成员个人设置')
  check(kind === 'habit' || !habitId.test(id), '该标识已保留给习惯选择')
}

export function validateRecord(body, memberId) {
  keys(body, ['id', 'kind', 'data', 'deleted', 'ifSeq', 'expectedPins', 'createOnly'])
  const { id, kind, data, deleted, ifSeq, expectedPins, createOnly } = body
  check(validId(id))
  check(typeof kind === 'string' && Object.hasOwn(schema, kind), '不支持的记录类型')
  check((kind === 'couple') === (id === 'couple'), '在一起的日期应使用固定标识')
  if (ifSeq !== undefined) check(validSeq(ifSeq), '无效的记录版本')
  if (expectedPins !== undefined) {
    check(kind === 'pin', '摆放位置版本仅适用于小屋摆设')
    keys(expectedPins, spots)
    check(
      spots.every((spot) => validSeq(expectedPins[spot])),
      '请提供全部三个摆放位置的版本',
    )
  }
  if (createOnly !== undefined) {
    check(createOnly === true && kind === 'photo' && !deleted, '仅新上传照片时可使用 createOnly')
    check(ifSeq === undefined, 'createOnly 与 ifSeq 不能同时使用')
  }
  if (kind === 'pin')
    check(
      spots.some((spot) => id === 'pin_' + spot),
      '未知摆放位置',
    )
  if (kind === 'habit') {
    const match = habitId.exec(id)
    check(match, '习惯选择应使用固定标识')
    if (match[1] !== memberId) throw new ApiError(403, 'FORBIDDEN', '只能修改自己的习惯选择')
  }
  if (personalKinds.has(kind)) {
    if (id !== kind + '_' + memberId) throw new ApiError(403, 'FORBIDDEN', '只能修改自己的个人设置')
    check(validSeq(ifSeq), '请提供记录版本')
  }
  if (deleted === true) {
    if (data !== undefined) keys(data, [])
    return
  }
  check(deleted === undefined || deleted === false)
  keys(data, [...schema[kind], 'createdAt'])
  if (data.createdAt !== undefined) {
    check(Number.isSafeInteger(data.createdAt) && data.createdAt >= 0 && data.createdAt < 8640000000000000)
  }
  if (kind === 'echo') {
    check(validId(data.photoId), '请选择要回应的照片')
    check(data.companionId === '' || validId(data.companionId), '请选择自己的照片或留空')
    string(data.text, 160, true)
  } else if (schema[kind].includes('text'))
    string(data.text, kind === 'message' ? 1500 : 500, kind === 'mood' || kind === 'photo')
  if (schema[kind].includes('date')) date(data.date, kind === 'wish')
  if (kind === 'mood') string(data.mood, 16)
  if (kind === 'wish') check(typeof data.done === 'boolean')
  if (kind === 'date') check(typeof data.yearly === 'boolean')
  if (kind === 'avatar') {
    check([0, 2, 4].includes(data.style), '头像样式无效')
    if (data.image !== '') image(data.image, true)
  }
  if (kind === 'cover') image(data.image, true)
  if (kind === 'look') {
    check(['brown', 'black', 'honey'].includes(data.hair), '发色无效')
    check(['rose', 'mint', 'sky', 'lilac', 'orange'].includes(data.outfit), '服装颜色无效')
  }
  if (kind === 'cycleStatus') {
    date(data.day)
    check(['period', 'follicular', 'luteal', 'unknown'].includes(data.phase), '周期阶段无效')
  }
  if (kind === 'routine') {
    for (const day of [data.weekday, data.weekend]) {
      check(
        Array.isArray(day) && day.length === 5 && day.every((key) => activities.has(key)),
        '请为五个时段选择有效活动',
      )
    }
  }
  if (kind === 'photo') {
    image(data.image)
    string(data.label, 100, true)
  }
  if (kind === 'photo' || kind === 'habit') check(actions.includes(data.action), '未知动作')
  if (kind === 'habit' || kind === 'echo') check(['tea', 'flower', 'star'].includes(data.gift), '未知礼物')
  if (kind === 'habit') {
    check(id === 'habit_' + memberId + '_' + data.action, '习惯选择与动作不符')
    check(['yes', 'no'].includes(data.state), '请选择同意或拒绝')
  }
  if (kind === 'pin') {
    check(spots.includes(data.spot) && id === 'pin_' + data.spot, '摆设与位置不符')
    check(data.photoId === '' || validId(data.photoId), '请选择照片或留空')
  }
}
