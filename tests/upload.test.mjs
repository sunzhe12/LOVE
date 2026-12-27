import test from 'node:test'
import assert from 'node:assert/strict'
import { compressPhoto, maxFileBytes, maxPhotoBytes, photoSize } from '../src/lib/uploadImage.ts'
import { scopeFor, submission } from '../src/lib/uploadDraft.ts'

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
  draft.attempt.marker = 'local-only'
  assert.deepEqual(submission(draft), result, '新版本的草稿标记不会随请求上传，也不改变旧草稿语义')
  assert.deepEqual(result.options, { createOnly: true, createdAt: 123 })
  assert.equal(result.id, 'one')
  assert.equal(result.data.text, '散步')
  assert.equal(result.data.label, draft.attempt.label)
  for (const ifSeq of [0, 12]) assert.deepEqual(submission({ ...draft, ifSeq }).options, { ifSeq })
})
