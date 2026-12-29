import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { Store } from './store.mjs'
import { snapshot } from './snapshot.mjs'

function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(), 'heartnest-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const source = join(folder, 'old.sqlite')
  const store = new Store(source)
  const user = store.create('甲')
  store.join('乙', user.invite)
  const member = store.authenticate('Bearer ' + user.token)
  store.save(member, { id: 'm', kind: 'message', data: { text: '约好周末去海边' } })
  const sync = store.sync(member, '0')
  store.db.exec(
    'DROP INDEX photoTargets; DROP INDEX companionPhotos; ALTER TABLE members DROP COLUMN gender;',
  )
  store.close()
  return { source, user, sync }
}

test('旧版备份、恢复与副本升级保持身份、记录和游标，原件不变', async (t) => {
  const { source, user, sync } = fixture(t)
  const original = readFileSync(source)
  const counts = { rooms: 1, members: 2, records: 1 }
  assert.deepEqual({ ...(await snapshot('verify', source)) }, counts)
  let path = source
  for (const mode of ['backup', 'restore', 'upgrade']) {
    const next = source + mode
    assert.deepEqual({ ...(await snapshot(mode, path, next)) }, counts)
    const db = new DatabaseSync(next, { readOnly: true })
    const indexes = db
      .prepare(
        "SELECT count(*) n FROM sqlite_schema WHERE type='index' AND name IN ('photoTargets','companionPhotos')",
      )
      .get()
    const gender = db.prepare("SELECT 1 FROM pragma_table_info('members') WHERE name='gender'").get()
    assert.equal(Boolean(gender), mode === 'upgrade')
    db.close()
    assert.equal(indexes.n, mode === 'upgrade' ? 2 : 0)
    path = next
  }
  const restored = new Store(path)
  assert.deepEqual(restored.sync(restored.authenticate('Bearer ' + user.token), '0'), sync)
  restored.close()
  assert.deepEqual(readFileSync(source), original)
})

test('拒绝默认路径、覆盖、遗留日志和错误库，失败不发布目标', async (t) => {
  const { source } = fixture(t)
  const target = source + '.copy'
  const original = readFileSync(source)
  await assert.rejects(snapshot('verify'))
  for (const mode of ['backup', 'restore', 'upgrade']) {
    await assert.rejects(snapshot(mode, source, source), /已存在/)
    await assert.rejects(snapshot(mode, source))
  }
  assert.deepEqual(readFileSync(source), original)
  writeFileSync(target + '-wal', 'untouched')
  await assert.rejects(snapshot('backup', source, target), /已存在/)
  assert.equal(existsSync(target), false)
  const bad = new DatabaseSync(source)
  bad.exec('UPDATE rooms SET cursor=500')
  bad.close()
  await assert.rejects(snapshot('upgrade', source, target + '2'), /游标/)
  assert.equal(existsSync(target + '2'), false)
})
