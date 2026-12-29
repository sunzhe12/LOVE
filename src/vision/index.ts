import { seaside, shopping } from '../lib/memory.ts'
export interface PhotoMatch {
  action: 'hug' | 'dance' | 'picnic' | 'walk' | 'photo' | 'rest'
  label: string
  source: string
}

type Action = PhotoMatch['action']

const captions: [RegExp, Action, string][] = [
  [/拥抱|抱一抱|抱抱|抱紧|相拥|亲亲|亲吻|接吻|贴贴|依偎|🫂|💏|\bhugs?\b/i, 'hug', '拥抱'],
  [/跳舞|起舞|共舞|舞会|💃|🕺|\bdanc(?:e|ing)\b/i, 'dance', '跳舞'],
  [/睡觉|睡着|睡前|赖床|休息|晚安|午睡|小憩|躺平|补觉|😴|\bnap\b/i, 'rest', '小憩'],
  [/野餐|露营|烧烤|🍱|⛺|\bpicnic\b/i, 'picnic', '野餐'],
  [seaside, 'walk', '海边'],
  [shopping, 'walk', '购物'],
  [/散步|牵手|压马路|跑步|骑行|徒步|爬山|遛弯|遛狗|🚶|\bwalk(?:ing)?\b/i, 'walk', '散步'],
  [/合影|合照|自拍|拍照|拍立得|写真|📷|📸|\bselfie\b/i, 'photo', '合照'],
  [/音乐|演唱会|唱歌|派对|庆祝|生日|乐队|🎶|🎤|🎹|🎵|\bconcert\b/i, 'dance', '庆祝'],
  [/告白|求婚|纪念日|结婚|婚礼|想你|情人节|七夕|爱你|心动|玫瑰|❤️|💕|💗|🌹/i, 'hug', '甜蜜时刻'],
  [
    /美食|吃饭|干饭|晚餐|午餐|早餐|早饭|午饭|晚饭|大餐|吃喝|夜宵|做饭|火锅|烤肉|甜点|甜品|蛋糕|咖啡|奶茶|冰淇淋|冰激凌|面包|披萨|🍰|🍔|☕|🍕|🍣|\b(?:coffee|lunch|dinner)\b/i,
    'picnic',
    '美食',
  ],
  [
    /旅行|旅游|出游|出发|度假|踏青|郊游|公园|海滩|海边|沙滩|看海|日落|夕阳|日出|晚霞|风景|雪山|海岛|看花|樱花|🌄|🌊|🏝|🏔|\b(?:travel|beach)\b/i,
    'walk',
    '出游',
  ],
  [/宅家|窝在家|追剧|沙发|躺着|读书|看书|看电影|下雨天|周末宅|🛋|🛌/, 'rest', '居家'],
]

// The graph has 1,001 outputs including background at 0. The numbers below use
// Google's ImageNetLabels.txt indices, not zero-based 1,000-class Keras indices.
function category(id: number): [Action, string] | undefined {
  if (
    (id >= 924 && id <= 958) ||
    (id >= 960 && id <= 970) ||
    [
      416, 441, 442, 504, 505, 506, 510, 533, 551, 568, 573, 660, 763, 767, 810, 850, 908, 910, 923,
    ].includes(id)
  ) {
    return ['picnic', '美食饮品']
  }
  if (id === 979) return ['walk', '海边']
  if ([971, 973, 974, 975, 976, 977, 978, 980, 981, 985, 986, 987].includes(id)) {
    return ['walk', '自然风景']
  }
  if (
    [
      405, 406, 438, 445, 461, 467, 473, 477, 484, 485, 537, 563, 577, 672, 699, 704, 719, 781, 822, 830,
      840, 874,
    ].includes(id)
  ) {
    return ['walk', '户外出游']
  }
  if (
    [
      402, 403, 421, 433, 487, 514, 542, 547, 559, 567, 580, 594, 595, 642, 643, 651, 684, 685, 688, 700,
      777, 820, 823, 876, 882, 890,
    ].includes(id)
  ) {
    return ['dance', '音乐舞台']
  }
  if ([454, 499, 565, 599, 698, 722, 751, 766, 798, 832, 852, 918, 922].includes(id))
    return ['rest', '休闲时光']
  if ([623, 733, 760, 873].includes(id)) return ['photo', '摄影']
  if (id === 673) return ['picnic', '露营']
  if (id === 791) return ['picnic', '提篮']
  if (id === 851) return ['hug', '玩偶']
  if (id === 983) return ['hug', '盛装']
  if ((id >= 152 && id <= 269) || (id >= 282 && id <= 286)) return ['photo', '萌宠']
}

// A template is suggested only for an in-scope top class. Similar classes such
// as two kinds of desserts can reinforce a suggestion. Scores aren't accuracy.
export function matchScores(scores: Float32Array): PhotoMatch | undefined {
  if (scores.length !== 1001) return
  const top = Array.from(scores.keys())
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, 5)
  const best = top[0]
  const subject = category(best)
  if (!subject || scores[best] < 0.08) return
  const [action, label] = subject
  const total = top.reduce((sum, id) => sum + (category(id)?.[0] === action ? scores[id] : 0), 0)
  if (total >= 0.2) return { action, label, source: '本机识图' }
}

// Color is a playful hint, not an object prediction.
export function matchColor(pixels: Uint8ClampedArray): PhotoMatch {
  const source = '画面色彩'
  let dark = 0,
    green = 0,
    blue = 0,
    pink = 0,
    gold = 0
  const size = pixels.length / 4
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    if (r * 0.3 + g * 0.59 + b * 0.11 < 60) dark++
    if (g - r > 12 && g - b > 12) green++
    if (b - r > 20 && b - g > 5) blue++
    if (r - g > 23 && b - g > 4) pink++
    if (r - g > 17 && g - b > 23) gold++
  }
  if (dark > size * 0.6) return { action: 'rest', label: '暗色调', source }
  if (green + blue > size * 0.32)
    return { action: 'walk', label: green > blue ? '草木绿' : '天空蓝', source }
  if (pink > size * 0.25) return { action: 'hug', label: '玫瑰粉', source }
  if (gold > size * 0.34) return { action: 'picnic', label: '暖橙色', source }
  return { action: 'photo', label: '留影', source: '默认动作' }
}

let worker: Worker | undefined
let idle: ReturnType<typeof setTimeout> | undefined
let queue = Promise.resolve()

function release() {
  clearTimeout(idle)
  worker?.terminate()
  worker = undefined
}

function predict(pixels: Uint8ClampedArray): Promise<PhotoMatch | undefined> {
  if (typeof Worker === 'undefined') return Promise.resolve(undefined)
  return new Promise((resolve) => {
    clearTimeout(idle)
    const stop = () => {
      release()
      resolve(undefined)
    }
    const deadline = setTimeout(stop, 6000)
    try {
      worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      worker.onerror = () => {
        clearTimeout(deadline)
        stop()
      }
      worker.onmessage = ({ data }: MessageEvent<Float32Array | null>) => {
        clearTimeout(deadline)
        if (!data) return stop()
        worker!.onmessage = null
        idle = setTimeout(release, 20000)
        resolve(matchScores(data))
      }
      const url = new URL('vision/model.json', document.baseURI).href
      worker.postMessage({ url, pixels })
    } catch {
      clearTimeout(deadline)
      stop()
    }
  })
}

async function classify(src: string): Promise<PhotoMatch> {
  const image = new Image()
  image.src = src
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 224
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法读取像素')
  const w = image.naturalWidth,
    h = image.naturalHeight
  const size = Math.min(w, h)
  context.drawImage(image, (w - size) / 2, (h - size) / 2, size, size, 0, 0, 224, 224)
  const { data } = context.getImageData(0, 0, 224, 224)
  // Avoid asking the network to invent an object in a solid color swatch.
  let detailed = false
  for (let i = 4; i < data.length; i += 4) {
    if (
      Math.abs(data[0] - data[i]) + Math.abs(data[1] - data[i + 1]) + Math.abs(data[2] - data[i + 2]) >
      36
    ) {
      detailed = true
      break
    }
  }
  return (detailed && (await predict(data))) || matchColor(data)
}

/** Match the user's caption before spending CPU time on local image inference. */
export async function matchPhoto(src: string, caption: string): Promise<PhotoMatch> {
  for (const [pattern, action, label] of captions) {
    if (pattern.test(caption)) return { action, label, source: '照片描述' }
  }
  const fallback: PhotoMatch = { action: 'photo', label: '留影', source: '默认动作' }
  if (!/^data:image\/(?:jpeg|png|webp);base64,/i.test(src)) return fallback
  // Large batches share a single interpreter and decode one image at a time.
  const result = queue.then(() => classify(src)).catch(() => fallback)
  queue = result.then(() => {})
  return result
}
