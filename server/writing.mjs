import { ApiError, check, keys, string } from './validation.mjs'

const tasks = {
  summary: '整理成一篇 100 至 200 字的双人生活回顾，可提到具体经历、感受和下次想做的事。',
  post: '写三条不同风格的朋友圈文案，每条一行，简洁自然，不泄露精确位置或个人识别信息。',
  caption: '根据给出的照片描述，写三条简短、有画面感的相册配文。不要声称自己见过原图。',
  plan: '为两个人拟一份实际可行的小计划，写出准备、时间安排和可替代的选择。缺少的信息请用建议表达。',
}

export function aiConfig(env) {
  const { AI_API_KEY: key, AI_MODEL: model, AI_BASE_URL: base } = env
  if (!key || !model || !base) return null
  const url = new URL(base.replace(/\/+$/, '') + '/chat/completions')
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
  ) {
    throw new Error('AI_BASE_URL 应为 HTTPS 服务根地址（含版本路径），本地回环地址也可使用 HTTP。')
  }
  return { key, model, url }
}

// 模型接口仅能访问本次明确提交的文字，无数据库、相册或成员信息的引用。
export async function writeText(config, input, charge, request = fetch) {
  if (!config) throw new ApiError(503, 'AI_DISABLED', '服务端尚未配置写作模型')
  keys(input, ['task', 'text'])
  check(typeof input.task === 'string' && Object.hasOwn(tasks, input.task), '未知写作任务')
  const content = string(input.text, 4000)
  check(!/data:image\//i.test(content), '请使用文字描述照片')
  const { url, model, key } = config
  const instruction =
    '你是一位中文写作助手。只根据用户提供的素材创作，不编造已经发生的事实，不透露联系方式，直接给出可编辑的纯文本。' +
    tasks[input.task]
  const maxField = url.hostname === 'api.openai.com' ? 'max_completion_tokens' : 'max_tokens'
  charge()
  try {
    const response = await request(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model,
        [maxField]: 1200,
        messages: [
          { role: 'system', content: instruction },
          { role: 'user', content },
        ],
      }),
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error()
    }
    const chunks = []
    let size = 0
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > 262144) throw new Error()
      chunks.push(chunk)
    }
    const text = JSON.parse(Buffer.concat(chunks).toString()).choices[0].message.content
    if (typeof text !== 'string' || !text.trim()) throw new Error()
    return { text: text.trim().slice(0, 8000) }
  } catch {
    // 不把上游可能含密钥、用户原文或内部地址的错误信息回传。
    throw new ApiError(502, 'AI_UNAVAILABLE', '写作服务暂时不可用，请稍后重试')
  }
}
