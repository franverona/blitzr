import { createClient, type Client, type Transaction } from '@libsql/client/web'
import {
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
  type CompiledQuery,
  type DatabaseConnection,
  type Dialect,
  type Driver,
  type QueryResult,
} from 'kysely'
import { logSlow } from '../../timing'
import type { DbSchema } from '../types'

// Our own over the web client (pure JS): @libsql/kysely-libsql pins a two-year-old client and its
// native module.
class LibsqlConnection implements DatabaseConnection {
  private readonly client: Client
  private transaction: Transaction | undefined

  constructor(client: Client) {
    this.client = client
  }

  async executeQuery<R>(query: CompiledQuery): Promise<QueryResult<R>> {
    const startedAt = performance.now()
    const result = await (this.transaction ?? this.client).execute({
      sql: query.sql,
      args: query.parameters as never,
    })
    // Never the parameters: they're the user's data.
    logSlow(
      `query ${query.sql.replace(/\s+/g, ' ').trim().slice(0, 120)}`,
      startedAt,
      `${result.rows.length} rows`,
    )
    return {
      rows: result.rows as R[],
      numAffectedRows: BigInt(result.rowsAffected),
      insertId: result.lastInsertRowid,
    }
  }

  async begin(): Promise<void> {
    this.transaction = await this.client.transaction('write')
  }

  async end(commit: boolean): Promise<void> {
    const transaction = this.transaction
    this.transaction = undefined
    if (commit) await transaction?.commit()
    else await transaction?.rollback()
  }

  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    throw new Error('libSQL: streaming queries are not supported')
  }
}

class LibsqlDriver implements Driver {
  private readonly client: Client
  constructor(client: Client) {
    this.client = client
  }
  async init(): Promise<void> {}
  async acquireConnection(): Promise<DatabaseConnection> {
    return new LibsqlConnection(this.client)
  }
  async beginTransaction(connection: DatabaseConnection): Promise<void> {
    await (connection as LibsqlConnection).begin()
  }
  async commitTransaction(connection: DatabaseConnection): Promise<void> {
    await (connection as LibsqlConnection).end(true)
  }
  async rollbackTransaction(connection: DatabaseConnection): Promise<void> {
    await (connection as LibsqlConnection).end(false)
  }
  async releaseConnection(): Promise<void> {}
  async destroy(): Promise<void> {
    this.client.close()
  }
}

class LibsqlDialect implements Dialect {
  private readonly client: Client
  constructor(client: Client) {
    this.client = client
  }
  createAdapter() {
    return new SqliteAdapter()
  }
  createDriver() {
    return new LibsqlDriver(this.client)
  }
  createIntrospector(db: Kysely<unknown>) {
    return new SqliteIntrospector(db)
  }
  createQueryCompiler() {
    return new SqliteQueryCompiler()
  }
}

// On globalThis, like the connection it marks, so a dev hot reload doesn't forget it.
export type LibsqlConfig = { url: string; authToken?: string }

const globalForRemote = globalThis as typeof globalThis & {
  remoteDbConfigs?: WeakMap<object, LibsqlConfig>
}
const remote = (globalForRemote.remoteDbConfigs ??= new WeakMap())

export function createLibsqlDb(config: LibsqlConfig): Kysely<DbSchema> {
  const db = new Kysely<DbSchema>({ dialect: new LibsqlDialect(createClient(config)) })
  remote.set(db, config)
  return db
}

/** A libSQL server's database: no file here to copy, so no VACUUM INTO backups. */
export function isRemoteDb(db: Kysely<DbSchema>): boolean {
  return remote.has(db)
}

/** A remote database's connection, for `copyLibsqlDatabase()`. */
export function libsqlConfig(db: Kysely<DbSchema>): LibsqlConfig | undefined {
  return remote.get(db)
}
