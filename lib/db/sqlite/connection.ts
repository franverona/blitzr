import type Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import { Kysely, SqliteDialect } from 'kysely'
import type { DbSchema } from '../types'
import { dataDir as getDataDir } from '../../dataDir'
import { createLibsqlDb } from './libsql'

const globalForDb = globalThis as typeof globalThis & {
  sqliteRaw?: Database.Database
  sqliteDb?: Kysely<DbSchema>
}

async function getSqliteRaw(): Promise<Database.Database> {
  if (!globalForDb.sqliteRaw) {
    // Imported here, not at the top, so a Turso deploy never loads the native module.
    const { default: Database } = await import('better-sqlite3')
    const dataDir = getDataDir()
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true })
    }

    const db = new Database(path.join(dataDir, 'blitzr.db'))
    db.pragma('journal_mode = WAL')
    // Needed for repertoire_moves' ON DELETE CASCADE (pruning a node drops its subtree).
    db.pragma('foreign_keys = ON')

    globalForDb.sqliteRaw = db
  }

  return globalForDb.sqliteRaw
}

/** libSQL (Turso) when `TURSO_DATABASE_URL` is set, else `data/blitzr.db`. */
export function getDb(): Kysely<DbSchema> {
  if (!globalForDb.sqliteDb) {
    const url = process.env.TURSO_DATABASE_URL
    globalForDb.sqliteDb = url
      ? createLibsqlDb({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined })
      : new Kysely<DbSchema>({ dialect: new SqliteDialect({ database: getSqliteRaw }) })
  }

  return globalForDb.sqliteDb
}
