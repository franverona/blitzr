import { createClient, type InValue } from '@libsql/client/web'
import type { DatabaseSync, SQLInputValue } from 'node:sqlite'

// Shared with scripts/, which Node runs as plain TypeScript, so no `@/` imports here.

// sqld refuses a response over 10 MB by default; 200 rows of analyses is about 1.3 MB.
const PAGE_ROWS = 200

type SchemaRow = { type: string; name: string; sql: string }

function quoteId(name: string): string {
  return `"${name.replaceAll('"', '""')}"`
}

function toSqlite(value: unknown): SQLInputValue {
  return value instanceof ArrayBuffer ? new Uint8Array(value) : (value as SQLInputValue)
}

/**
 * Writes a libSQL database to `file` as a plain SQLite database (`VACUUM INTO` is refused over
 * the network). One read transaction, so it's a consistent snapshot, which a read-only token can
 * take. `file` must not exist yet.
 */
export async function copyLibsqlDatabase(
  config: { url: string; authToken?: string },
  file: string,
): Promise<void> {
  // Not `better-sqlite3`: a Turso deploy never loads a native module. getBuiltinModule, as
  // `node:sqlite` exists only with its prefix, which bundlers don't all know as a builtin.
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
  // Its own client: node:sqlite binds every JS number as REAL, so integers have to stay bigints.
  const client = createClient({ ...config, intMode: 'bigint' })
  const tx = await client.transaction('read')
  let out: DatabaseSync | undefined
  try {
    const schema = (
      await tx.execute(
        `SELECT type, name, sql FROM sqlite_master
         WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*' AND name NOT GLOB 'libsql_*'
           AND name NOT GLOB '_litestream*'
         ORDER BY rowid`,
      )
    ).rows as unknown as SchemaRow[]
    const tables = schema.filter((s) => s.type === 'table')
    const hasSequence =
      (
        await tx.execute(
          "SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'",
        )
      ).rows[0].n !== BigInt(0)

    out = new DatabaseSync(file, { enableForeignKeyConstraints: false })
    out.exec('BEGIN')
    for (const table of tables) out.exec(table.sql)

    for (const table of tables) {
      const name = quoteId(table.name)
      let after: InValue = null
      for (;;) {
        const page = await tx.execute({
          sql: `SELECT rowid AS "__rowid", * FROM ${name}
                ${after === null ? '' : 'WHERE rowid > ?'} ORDER BY rowid LIMIT ${PAGE_ROWS}`,
          args: after === null ? [] : [after],
        })
        if (page.rows.length === 0) break
        const columns = page.columns.slice(1)
        const insert = out.prepare(
          `INSERT INTO ${name} (${columns.map(quoteId).join(', ')})
           VALUES (${columns.map(() => '?').join(', ')})`,
        )
        for (const row of page.rows) insert.run(...Array.from(row, toSqlite).slice(1))
        if (page.rows.length < PAGE_ROWS) break
        after = page.rows[page.rows.length - 1][0] as InValue
      }
    }

    if (hasSequence) {
      const { rows } = await tx.execute('SELECT name, seq FROM sqlite_sequence')
      // The inserts above filled it with each table's max id; the source may have gone higher.
      out.exec('DELETE FROM sqlite_sequence')
      const insert = out.prepare('INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)')
      for (const row of rows) insert.run(toSqlite(row.name), toSqlite(row.seq))
    }

    for (const other of schema) if (other.type !== 'table') out.exec(other.sql)
    out.exec('COMMIT')
  } finally {
    out?.close()
    tx.close()
    client.close()
  }
}
