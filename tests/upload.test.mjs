import test from 'node:test'
import assert from 'node:assert/strict'
import { compressPhoto, maxFileBytes, maxPhotoBytes, photoSize } from '../src/lib/uploadImage.ts'
import { scopeFor, submission } from '../src/lib/uploadDraft.ts'
import { preparePhoto, saveSelection } from '../src/lib/photoBatch.ts'

test('照片缩放保留宽高比，限制超大图及请求大小', () => {
  assert.deepEqual(photoSize(8000, 6000), { width: 1680, height: 1260 })
  assert.deepEqual(photoSize(3000, 4000), { width: 1260, height: 1680 })
  assert.deepEqual(photoSize(400, 200), { width: 400, height: 200 })
  assert.deepEqual(photoSize(1, 4000), { width: 1, height: 1680 })
  assert.throws(() => photoSize(0, 20), /尺寸/)
  assert.throws(() => photoSize(20000, 18000), /像素过高/)
  assert.throws(() => photoSize(1, 40000), /像素过高/)
  assert.ok(4 * Math.ceil(maxPhotoBytes / 3) + 8192 < 3 * 1024 ** 2)
})

test('无需解码即可拒绝空文件、超限文件、非图片与矢量文件', async () => {
  await assert.rejects(compressPhoto({ size: 0 }), /权限/)
  await assert.rejects(compressPhoto({ size: maxFileBytes + 1 }), /40 MB/)
  for (const type of ['text/plain', 'image/svg+xml']) {
    await assert.rejects(compressPhoto(new File(['abc'], 'a.jpg', { type })), /JPG/)
  }
})

test('服务器、空间、身份和编辑目标分别隔离，键不包含登录凭据', () => {
  const space = { roomId: 'r1', memberId: 'a', base: 'https://one.test', token: 'private' }
  const scopes = [
    scopeFor(null, 'me'),
    scopeFor(null, 'him'),
    scopeFor(space, 'me'),
    scopeFor(space, 'me', 'first'),
    scopeFor(space, 'me', 'second'),
    scopeFor({ ...space, base: 'https://two.test' }, 'me'),
    scopeFor({ ...space, roomId: 'r2' }, 'me'),
    scopeFor({ ...space, memberId: 'b' }, 'me'),
  ]
  assert.equal(new Set(scopes.map((key) => JSON.stringify(key))).size, scopes.length)
  assert.ok(!JSON.stringify(scopes).includes('private'))
})

test('重启后重试保留新建照片的编号、创建时间和动作，编辑保留初始版本', () => {
  const draft = { id: 'one', createdAt: 123, image: 'jpeg', text: ' 散步 ', date: '2020-01-01' }
  assert.throws(() => submission(draft))
  draft.attempt = { action: 'walk', label: '照片描述 · 散步', room: false }
  const result = submission(draft)
  assert.deepEqual(submission(structuredClone(draft)), result)
  draft.thumbnail = 'preview-only'
  draft.attempt.marker = 'local-only'
  assert.deepEqual(submission(draft), result, '新版本的草稿标记不会随请求上传，也不改变旧草稿语义')
  assert.deepEqual(result.options, { createOnly: true, createdAt: 123 })
  assert.equal(result.id, 'one')
  assert.equal(result.data.text, '散步')
  assert.equal(result.data.label, draft.attempt.label)
  for (const ifSeq of [0, 12]) assert.deepEqual(submission({ ...draft, ifSeq }).options, { ifSeq })
})

test('整批九张最多两路并发，失败保留原顺序，重试只更新本机标记', async () => {
  const photos = await Promise.all(
    Array.from({ length: 9 }, (_, i) =>
      preparePhoto(
        {
          id: String(i),
          image: 'jpeg',
          text: '',
          date: '2025-12-11',
          createdAt: 100 + i,
          manual: 'walk',
        },
        false,
        'first',
      ),
    ),
  )
  let running = 0,
    max = 0
  const updates = []
  const { remaining, saved } = await saveSelection(
    photos,
    async (photo) => {
      running++
      max = Math.max(max, running)
      await new Promise((resolve) => setImmediate(resolve))
      running--
      if (['0', '4', '8'].includes(photo.id)) throw Error('未确认')
    },
    () => true,
    (done, failed) => updates.push([done, failed]),
  )
  assert.equal(max, 2)
  assert.equal(saved.size, 6)
  assert.equal(updates.length, 9)
  assert.deepEqual(updates.at(-1), [6, 3])
  assert.deepEqual(
    remaining.map((p) => p.id),
    ['0', '4', '8'],
  )
  for (const photo of remaining) {
    const next = await preparePhoto(photo, false, 'second', {
      action: 'dance',
      label: '跳舞',
      source: '测试',
    })
    assert.equal(next.attempt.marker, 'second')
    assert.deepEqual(submission(next), submission(photo))
  }
})

test('切换空间后不再发送队列里的照片，保留未发出项', async () => {
  let active = true
  const queue = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const { saved, remaining } = await saveSelection(
    queue,
    async () => {
      await Promise.resolve()
      active = false
    },
    () => active,
    () => assert.fail('离开后不能写入原面板'),
  )
  assert.deepEqual([...saved], ['a', 'b'])
  assert.deepEqual(remaining, queue.slice(2))
})
