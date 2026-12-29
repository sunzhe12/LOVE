import { DatabaseSync, backup } from 'node:sqlite'
import { chmodSync, linkSync, lstatSync, mkdtempSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Store } from './store.mjs'

const usage =
  '用法：node server/snapshot.mjs verify <source> 或 backup|restore|upgrade <source> <destination>'

function verify(db) {
  if (
    db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()
  )
    throw new Error('数据库完整性检查失败')
  // 同时接受尚未迁移的旧库，允许缺少照片关联索引和成员的 gender 列。
  for (const columns of [
    'id,inviteHash,expiresAt,cursor,capacityUsed,recordCount FROM rooms',
    'id,roomId,name,tokenHash,slot FROM members',
    'roomId,id,kind,memberId,updatedAt,deleted,seq,data,size FROM records',
    'day,calls FROM aiUsage',
  ])
    db.prepare('SELECT ' + columns + ' LIMIT 0')
  if (
    db
      .prepare(
        `SELECT 1 FROM rooms r LEFT JOIN (
        SELECT roomId, COUNT(*) n, SUM(size) bytes, MAX(seq) last FROM records GROUP BY roomId
      ) s ON s.roomId = r.id WHERE r.recordCount != coalesce(n,0)
        OR r.capacityUsed != coalesce(bytes,0) OR r.cursor != coalesce(last,0) LIMIT 1`,
      )
      .get() ||
    db
      .prepare(
        'SELECT 1 FROM records WHERE NOT json_valid(data) OR size != length(CAST(data AS BLOB)) LIMIT 1',
      )
      .get()
  )
    throw new Error('记录格式、游标或容量不一致')
  return db
    .prepare(
      `SELECT count(*) AS rooms, (SELECT count(*) FROM members) AS members,
    (SELECT count(*) FROM records) AS records FROM rooms`,
    )
    .get()
}

function ensureFree(path) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    if (lstatSync(path + suffix, { throwIfNoEntry: false }))
      throw new Error('目标文件或 SQLite 辅助文件已存在')
  }
}

export async function snapshot(...args) {
  const [mode, source, destination] = args
  if (
    !['verify', 'backup', 'restore', 'upgrade'].includes(mode) ||
    args.length !== (mode === 'verify' ? 2 : 3) ||
    args.some((arg) => !arg?.trim())
  )
    throw new Error(usage)
  const input = new DatabaseSync(resolve(source), { readOnly: true })
  let folder
  try {
    if (mode === 'verify') return verify(input)
    const target = resolve(destination)
    ensureFree(target)
    folder = mkdtempSync(join(dirname(target), '.heartnest-'))
    const temp = join(folder, 'copy.sqlite')
    await backup(input, temp)
    chmodSync(temp, 0o600)
    const result = await snapshot('verify', temp)
    if (mode === 'upgrade') {
      new Store(temp).close()
      await snapshot('verify', temp)
    }
    // 在同一个文件系统上原子发布，即使检查后目标被抢占也不会覆盖。
    ensureFree(target)
    linkSync(temp, target)
    return result
  } finally {
    input.close()
    if (folder) rmSync(folder, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(JSON.stringify(await snapshot(...process.argv.slice(2))))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
