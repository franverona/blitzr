import fs from 'fs'
import path from 'path'
import { Kysely, sql } from 'kysely'
import { backupStamp, pruneBackups, type BackupKind } from '../../backups'
import type { DbSchema } from '../types'
import { isRemoteDb } from './libsql'

/**
 * Copies the database to `backups/<kind>-<time>.db` next to it, dropping the oldest such copies
 * past `BLITZR_BACKUPS_KEEP`; no-op in memory or on libSQL. A pruning error only logs. Not `manual`: that's
 * `pnpm backup`'s, named `blitzr-*`.
 */
export async function backupDatabase(
  db: Kysely<DbSchema>,
  kind: Exclude<BackupKind, 'manual'>,
): Promise<void> {
  // Turso's point-in-time restore covers it; there's no file here to copy.
  if (isRemoteDb(db)) return
  const { rows } = await sql<{ name: string; file: string }>`PRAGMA database_list`.execute(db)
  const file = rows.find((r) => r.name === 'main')?.file
  if (!file) return
  const dir = path.join(path.dirname(file), 'backups')
  fs.mkdirSync(dir, { recursive: true })
  const name = `${kind}-${backupStamp(new Date())}.db`
  // VACUUM INTO writes a consistent copy that includes the WAL.
  await sql`VACUUM INTO ${path.join(dir, name)}`.execute(db)
  try {
    pruneBackups(dir, kind, name)
  } catch (err) {
    console.error(err)
  }
}
