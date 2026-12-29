import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { io, memory } from '@tensorflow/tfjs-core'
import sharp from 'sharp'
import { matchColor, matchPhoto, matchScores } from './index.ts'
import { createClassifier } from './model.ts'

test('中文描述优先匹配六种动作，不依赖浏览器或模型', async () => {
  for (const [caption, action] of [
    ['抱一抱，今天刚见面', 'hug'],
    ['和你跳舞', 'dance'],
    ['海边的野餐', 'picnic'],
    ['在公园散步', 'walk'],
    ['第一张合影', 'photo'],
    ['窝在家追剧', 'rest'],
  ]) {
    const result = await matchPhoto('', caption)
    assert.equal(result.action, action)
    assert.equal(result.source, '照片描述')
  }
})

test('不加载远程地址，解码失败也能返回默认动作', async () => {
  for (const invalid of [
    'https://example.org/photo.jpg',
    'data:image/svg+xml;base64,X',
    'data:image/jpeg;base64,X',
  ]) {
    assert.deepEqual(await matchPhoto(invalid, ''), { action: 'photo', label: '留影', source: '默认动作' })
  }
})

test('图像类别索引保留 0 号背景，低分与无关类别不做推断', () => {
  for (const [index, action] of [
    [851, 'hug'],
    [820, 'dance'],
    [964, 'picnic'],
    [979, 'walk'],
    [733, 'photo'],
    [832, 'rest'],
  ]) {
    const scores = new Float32Array(1001)
    scores[index] = 0.55
    assert.equal(matchScores(scores)?.action, action)
    if (index === 979) assert.equal(matchScores(scores)?.label, '海边')
  }
  const scores = new Float32Array(1001)
  scores[929] = 0.14
  assert.equal(matchScores(scores), undefined)
  scores[930] = 0.1
  assert.equal(matchScores(scores)?.action, 'picnic')
  scores[0] = 0.3
  assert.equal(matchScores(scores), undefined)
  assert.equal(matchScores(new Float32Array(1000)), undefined)
})

test('识别不充分时，色彩建议单独标明依据', () => {
  for (const [color, action] of [
    [[10, 12, 23], 'rest'],
    [[83, 170, 89], 'walk'],
    [[240, 40, 147], 'hug'],
    [[254, 129, 31], 'picnic'],
  ]) {
    const match = matchColor(Uint8ClampedArray.of(...color, 255))
    assert.equal(match.action, action)
    assert.equal(match.source, '画面色彩')
  }
})

test('用实际模型文件离线推理，重复执行不积累张量', async () => {
  const dir = new URL('../../public/vision/', import.meta.url)
  const {
    modelTopology,
    weightsManifest: [{ weights, paths }],
  } = JSON.parse(readFileSync(new URL('model.json', dir)))
  const data = Buffer.concat(paths.map((path) => readFileSync(new URL(path, dir))))
  const weightData = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  const predict = await createClassifier(io.fromMemory({ modelTopology, weightSpecs: weights, weightData }))
  const sample = readFileSync(new URL('../../public/art/photo1.webp', import.meta.url))
  const input = await sharp(sample).resize(224, 224).ensureAlpha().raw().toBuffer()
  const first = predict(input)
  const count = memory().numTensors
  assert.equal(first.length, 1001)
  assert.ok(Math.abs(first.reduce((a, b) => a + b, 0) - 1) < 1e-5)
  assert.deepEqual(matchScores(first), { action: 'picnic', label: '美食饮品', source: '本机识图' })
  const shore = await sharp(readFileSync(new URL('../../public/art/photo0.webp', import.meta.url)))
    .resize(224, 224)
    .ensureAlpha()
    .raw()
    .toBuffer()
  assert.deepEqual(matchScores(predict(shore)), { action: 'walk', label: '海边', source: '本机识图' })
  assert.deepEqual(predict(input), first)
  assert.equal(memory().numTensors, count)
})
