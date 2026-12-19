import Database from 'better-sqlite3'
import { Kysely, SqliteDialect, sql } from 'kysely'
import { createLibsqlDb } from '@/lib/db/sqlite/libsql'
import type { DbSchema } from '@/lib/db/types'

const libsqlUrl = process.env.BLITZR_TEST_LIBSQL_URL

/** CI's `libsql` job runs the repository tests against a libSQL server too. */
export const onLibsql = Boolean(libsqlUrl)

/**
 * A fresh, empty database. On libSQL the server holds just one, so this empties it: any other
 * Kysely from testDb() then sees the same (wiped) tables.
 */
export async function testDb(): Promise<Kysely<DbSchema>> {
  if (!libsqlUrl) {
    const raw = new Database(':memory:')
    raw.pragma('foreign_keys = ON')
    return new Kysely<DbSchema>({ dialect: new SqliteDialect({ database: raw }) })
  }
  const db = createLibsqlDb({ url: libsqlUrl })
  // Retried until none are left: a table others reference can't go first.
  for (let pass = 0; pass < 10; pass++) {
    const { rows } = await sql<{ name: string }>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    `.execute(db)
    if (rows.length === 0) return db
    for (const { name } of rows) {
      await sql`DROP TABLE IF EXISTS ${sql.id(name)}`.execute(db).catch(() => {})
    }
  }
  throw new Error('testDb: could not empty the libSQL database')
}
