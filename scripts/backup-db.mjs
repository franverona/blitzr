// `pnpm backup`: copies the database into backups/ in the data dir (BLITZR_DATA_DIR, else data/),
// then keeps only the newest BLITZR_BACKUPS_KEEP (default 10) of that kind. That's blitzr.db as
// local-<time>.db, with SQLite's online backup API, so it's consistent even while Blitzr is running;
// or, with TURSO_DATABASE_URL set, the libSQL database there as hosted-<time>.db (one read
// transaction, so a read-only token does).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { backupStamp, pruneBackups } from '../lib/backups.ts'
import { dataDir as getDataDir } from '../lib/dataDir.ts'
import { copyLibsqlDatabase } from '../lib/db/sqlite/libsqlCopy.ts'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
// Next reads .env.local, then .env, for the app; a plain node script has to load them itself
// (a variable already set isn't overwritten, so .env.local wins, as in Next).
for (const file of ['.env.local', '.env']) {
  if (fs.existsSync(path.join(root, file))) process.loadEnvFile(path.join(root, file))
}
const dataDir = getDataDir(root)
const remoteUrl = process.env.TURSO_DATABASE_URL
const src = path.join(dataDir, 'blitzr.db')
if (!remoteUrl && !fs.existsSync(src)) {
  console.error(`No database at ${src}, nothing to back up.`)
  process.exit(1)
}

const destDir = path.join(dataDir, 'backups')
fs.mkdirSync(destDir, { recursive: true })
const kind = remoteUrl ? 'hosted' : 'local'
const name = `${kind}-${backupStamp(new Date())}.db`
const dest = path.join(destDir, name)

if (remoteUrl) {
  try {
    await copyLibsqlDatabase(
      { url: remoteUrl, authToken: process.env.TURSO_AUTH_TOKEN || undefined },
      dest,
    )
  } catch (err) {
    // A half-written copy would otherwise count as the newest backup when pruning.
    fs.rmSync(dest, { force: true })
    throw err
  }
} else {
  const { default: Database } = await import('better-sqlite3')
  const db = new Database(src, { readonly: true, fileMustExist: true })
  await db.backup(dest)
  db.close()
}
const relative = path.relative(process.cwd(), dest)
console.log(`Backed up to ${relative.startsWith('..') ? dest : relative}`)
const pruned = pruneBackups(destDir, kind, name)
if (pruned.length > 0) {
  console.log(
    `Deleted ${pruned.length} older backup${pruned.length === 1 ? '' : 's'}: ${pruned.join(', ')}`,
  )
}
