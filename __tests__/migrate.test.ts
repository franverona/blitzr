import fs from 'fs'
import os from 'os'
import path from 'path'
import Database from 'better-sqlite3'
import { Kysely, SqliteDialect, sql } from 'kysely'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import type { DbSchema } from '@/lib/db/types'
import { onLibsql, testDb, testRawDb } from './helpers/testDb'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blitzr-migrate-'))
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

// migrate.ts caches its run and backup flag per module, so each test gets its own copy.
async function freshEnsureSchema() {
  vi.resetModules()
  return (await import('@/lib/db/sqlite/migrate')).ensureSchema
}

// Both backends: a Turso database is created by importing a current one, so this, not the upgrades
// below, is what runs there.
describe('ensureSchema on an empty database', () => {
  it('creates a schema that cascades and runs again as a no-op; backups skip libSQL', async () => {
    const db = await testDb()
    await (
      await freshEnsureSchema()
    )(db)
    await (
      await freshEnsureSchema()
    )(db)
    await sql`INSERT INTO repertoire_moves (id, color, parent_id, ply, move_san, fen, created_at)
      VALUES ('r1', 'white', NULL, 1, 'e4', 'x', 'x'), ('r2', 'white', 'r1', 2, 'e5', 'x', 'x')`.execute(
      db,
    )
    await sql`DELETE FROM repertoire_moves WHERE id = 'r1'`.execute(db)
    const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM repertoire_moves`.execute(
      db,
    )
    expect(Number(rows[0].n)).toBe(0)
    // On libSQL, VACUUM INTO would be refused: Turso's point-in-time restore stands in.
    const { backupDatabase } = await import('@/lib/db/sqlite/backup')
    await expect(backupDatabase(db, 'pre-migration')).resolves.toBeUndefined()
  })
})

describe('analysis heads', () => {
  it('are read from an index alone, never from the evals', async () => {
    const raw = await testRawDb()
    await (
      await freshEnsureSchema()
    )(raw.db)
    const plan = await raw.all('EXPLAIN QUERY PLAN SELECT game_id, analyzed_at FROM game_analysis')
    expect(plan.map((row) => row.detail).join()).toContain('COVERING INDEX game_analysis_heads_idx')
  })
})

// Upgrades from old schemas, on both backends: a database imported into Turso can still be behind
// a migration merged later.
describe('ensureSchema upgrades', () => {
  it('forgets Lichess months synced before openings and clocks were fetched', async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE sync_state (archive_ym TEXT PRIMARY KEY, status TEXT NOT NULL,
        game_count INTEGER NOT NULL, synced_at TEXT NOT NULL);
      INSERT INTO sync_state VALUES
        ('lichess:2026-09', 'complete', 3, '2026-11-01T00:00:00.000Z'),
        ('lichess:2026-10', 'complete', 3, '2026-11-07T00:00:00.000Z'),
        ('2026-09', 'complete', 3, '2026-11-01T00:00:00.000Z');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(await raw.all('SELECT archive_ym FROM sync_state ORDER BY archive_ym')).toEqual([
      { archive_ym: '2026-09' },
      { archive_ym: 'lichess:2026-10' },
    ])
  })

  it('files Lichess UltraBullet games stored as bullet, synced or pasted, as UltraBullet', async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE games (id TEXT PRIMARY KEY, end_time INTEGER, eco_code TEXT, archive_ym TEXT, pgn TEXT,
        time_control TEXT, time_class TEXT, site TEXT NOT NULL DEFAULT 'chesscom',
        rules TEXT NOT NULL DEFAULT 'chess',
        white_username TEXT NOT NULL DEFAULT '', black_username TEXT NOT NULL DEFAULT '');
      INSERT INTO games (id, time_control, time_class, site) VALUES
        ('lichess:ultra', '15+0', 'bullet', 'lichess'),
        ('pasted-ultra', '15+0', 'bullet', 'lichess'),
        ('lichess:bullet', '60+0', 'bullet', 'lichess'),
        ('cc', '15+0', 'bullet', 'chesscom');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(await raw.all('SELECT id, time_class FROM games ORDER BY id')).toEqual([
      { id: 'cc', time_class: 'bullet' },
      { id: 'lichess:bullet', time_class: 'bullet' },
      { id: 'lichess:ultra', time_class: 'ultraBullet' },
      { id: 'pasted-ultra', time_class: 'ultraBullet' },
    ])
  })

  it('files Chess.com coach games, synced as daily or pasted as unknown, as coach', async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE games (id TEXT PRIMARY KEY, end_time INTEGER, eco_code TEXT, archive_ym TEXT, pgn TEXT,
        time_control TEXT, time_class TEXT, site TEXT NOT NULL DEFAULT 'chesscom',
        rules TEXT NOT NULL DEFAULT 'chess',
        white_username TEXT NOT NULL DEFAULT '', black_username TEXT NOT NULL DEFAULT '');
      INSERT INTO games (id, pgn, time_class) VALUES
        ('synced', '[Event "Play vs Coach"]', 'daily'),
        ('pasted', '[Event "Play vs Coach"]', 'unknown'),
        ('other', '[Event "Live Chess"]', 'daily');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(await raw.all('SELECT id, time_class FROM games ORDER BY id')).toEqual([
      { id: 'other', time_class: 'daily' },
      { id: 'pasted', time_class: 'coach' },
      { id: 'synced', time_class: 'coach' },
    ])
  })

  it("backfills the search's folded columns from names and notes", async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE games (id TEXT PRIMARY KEY, end_time INTEGER, eco_code TEXT, archive_ym TEXT, pgn TEXT,
        time_control TEXT, time_class TEXT, rules TEXT NOT NULL DEFAULT 'chess',
        white_username TEXT NOT NULL, black_username TEXT NOT NULL, note TEXT);
      INSERT INTO games (id, white_username, black_username, note)
        VALUES ('a', 'Ömer', 'FVerona', 'Árbol de ÉXITO'), ('b', 'x', 'Y', NULL);
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(
      await raw.all('SELECT id, white_folded, black_folded, note_folded FROM games ORDER BY id'),
    ).toEqual([
      { id: 'a', white_folded: 'ömer', black_folded: 'fverona', note_folded: 'árbol de éxito' },
      { id: 'b', white_folded: 'x', black_folded: 'y', note_folded: null },
    ])
  })

  it('deletes variant games, their analysis cascading', async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE games (id TEXT PRIMARY KEY, end_time INTEGER, eco_code TEXT, archive_ym TEXT, pgn TEXT,
        time_control TEXT, time_class TEXT, rules TEXT NOT NULL,
        white_username TEXT NOT NULL DEFAULT '', black_username TEXT NOT NULL DEFAULT '');
      CREATE TABLE game_analysis (game_id TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
        evals TEXT NOT NULL, analyzed_at TEXT NOT NULL);
      INSERT INTO games (id, rules) VALUES ('std', 'chess'), ('koth', 'kingofthehill');
      INSERT INTO game_analysis VALUES ('std', '[]', 'x'), ('koth', '[]', 'x');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(await raw.all('SELECT id FROM games')).toEqual([{ id: 'std' }])
    expect(await raw.all('SELECT game_id FROM game_analysis')).toEqual([{ game_id: 'std' }])
  })

  it('adds analysis_summaries.opening_eval_cp, null on the rows already there', async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE analysis_summaries (game_id TEXT PRIMARY KEY, analyzed_at TEXT NOT NULL,
        moves_count INTEGER NOT NULL, my_color TEXT NOT NULL, version INTEGER NOT NULL,
        accuracy REAL, mistakes INTEGER NOT NULL, blunders INTEGER NOT NULL,
        drill_plies TEXT NOT NULL);
      INSERT INTO analysis_summaries VALUES ('g1', 'x', 30, 'white', 1, 80.5, 1, 2, '{}');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(
      await raw.all('SELECT game_id, accuracy, opening_eval_cp FROM analysis_summaries'),
    ).toEqual([{ game_id: 'g1', accuracy: 80.5, opening_eval_cp: null }])
  })

  it('adds vision_misses and vision_runs.answer to a database with vision runs, keeping them', async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE vision_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL,
        side TEXT NOT NULL, time_mode TEXT NOT NULL, score INTEGER NOT NULL,
        mistakes INTEGER NOT NULL, duration_ms INTEGER NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO vision_runs VALUES (1, 'squares', 'white', 'time', 9, 2, 30000, 'x');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    // Runs from before typing answers were clicked.
    expect(await raw.all('SELECT answer FROM vision_runs')).toEqual([{ answer: 'click' }])
    await raw.exec(`INSERT INTO vision_misses (run_id, square, color) VALUES (1, 'e4', 'white')`)
    await raw.exec('DELETE FROM vision_runs')
    expect(await raw.all('SELECT * FROM vision_misses')).toEqual([])
  })

  it('adds symbol_answers to a database with symbol runs, keeping them', async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE symbol_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL,
        format TEXT NOT NULL, set_size INTEGER, score INTEGER NOT NULL,
        answered INTEGER NOT NULL, correct INTEGER NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO symbol_runs VALUES (1, 'rate', 'streak', NULL, 4, 3, 2, 'x');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(await raw.all('SELECT id FROM symbol_runs')).toEqual([{ id: 1 }])
    await raw.exec(
      `INSERT INTO symbol_answers (run_id, mode, asked, given) VALUES (1, 'rate', 'blunder', 'mistake')`,
    )
    await raw.exec('DELETE FROM symbol_runs')
    expect(await raw.all('SELECT * FROM symbol_answers')).toEqual([])
  })

  it("adds vision_misses.color from the run's side, dropping misses of runs on both", async () => {
    const raw = await testRawDb()
    await raw.exec(`
      CREATE TABLE vision_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL,
        side TEXT NOT NULL, time_mode TEXT NOT NULL, score INTEGER NOT NULL,
        mistakes INTEGER NOT NULL, duration_ms INTEGER NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE vision_misses (id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id INTEGER NOT NULL REFERENCES vision_runs(id) ON DELETE CASCADE,
        square TEXT NOT NULL);
      INSERT INTO vision_runs VALUES
        (1, 'squares', 'white', 'time', 9, 1, 30000, 'x'),
        (2, 'squares', 'black', 'time', 9, 1, 30000, 'x'),
        (3, 'piece', 'both', 'time', 9, 1, 30000, 'x');
      INSERT INTO vision_misses (run_id, square) VALUES (1, 'e4'), (2, 'd6'), (3, 'g8');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    expect(await raw.all('SELECT run_id, square, color FROM vision_misses')).toEqual([
      { run_id: 1, square: 'e4', color: 'white' },
      { run_id: 2, square: 'd6', color: 'black' },
    ])
  })
})

describe('ensureSchema on a remote database', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.doUnmock('@/lib/db/sqlite/libsql')
  })

  // Coach games are retagged on every run, so a leftover one shows the migrations were skipped.
  async function runsMigrations(raw: Awaited<ReturnType<typeof testRawDb>>, hash: string) {
    await raw.exec("UPDATE games SET time_class = 'daily'")
    vi.stubEnv('BLITZR_MIGRATIONS_HASH', hash)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(raw.db)
    const [game] = await raw.all('SELECT time_class FROM games')
    return game.time_class === 'coach'
  }

  async function seeded() {
    const raw = await testRawDb()
    await (
      await freshEnsureSchema()
    )(raw.db)
    await raw.exec(`
      INSERT INTO games (id, url, pgn, initial_fen, time_control, time_class, rules, rated, end_time,
        white_username, white_result, black_username, black_result, my_color, my_result, archive_ym,
        created_at)
      VALUES ('g1', '', '[Event "Play vs Coach"]', '', '-', 'daily', 'chess', 0, 1,
        'me', 'win', 'coach', 'resigned', 'white', 'win', '2026-01', 'x')
    `)
    return raw
  }

  it('runs the migrations once per version of them', async () => {
    const raw = await seeded()
    vi.doMock('@/lib/db/sqlite/libsql', () => ({ isRemoteDb: () => true }))
    expect(await runsMigrations(raw, 'a')).toBe(true)
    expect(await runsMigrations(raw, 'a')).toBe(false)
    expect(await runsMigrations(raw, 'b')).toBe(true)
  })

  it('always runs them on a local database', async () => {
    const raw = await seeded()
    vi.doMock('@/lib/db/sqlite/libsql', () => ({ isRemoteDb: () => false }))
    expect(await runsMigrations(raw, 'a')).toBe(true)
    expect(await runsMigrations(raw, 'a')).toBe(true)
  })
})

// The pre-migration copy, which writes real files (VACUUM INTO): better-sqlite3 only, as libSQL
// makes none. These usually take ~50ms, but on a busy CI runner the disk has stalled them past
// 30s, so the timeout only guards against a real hang.
describe.skipIf(onLibsql)('ensureSchema backups', { timeout: 60_000 }, () => {
  it('copies an existing database before altering it', async () => {
    const raw = new Database(path.join(dir, 'blitzr.db'))
    // A games table from before is_mine (only the columns the indexes and updates need).
    raw.exec(`
      CREATE TABLE games (id TEXT PRIMARY KEY, end_time INTEGER, eco_code TEXT, archive_ym TEXT, pgn TEXT,
        time_control TEXT, time_class TEXT, rules TEXT NOT NULL DEFAULT 'chess',
        white_username TEXT NOT NULL DEFAULT '', black_username TEXT NOT NULL DEFAULT '');
      INSERT INTO games (id) VALUES ('g1');
    `)
    const ensureSchema = await freshEnsureSchema()
    await ensureSchema(new Kysely<DbSchema>({ dialect: new SqliteDialect({ database: raw }) }))

    const backups = fs.readdirSync(path.join(dir, 'backups'))
    expect(backups).toHaveLength(1)
    expect(backups[0]).toMatch(/^pre-migration-.*\.db$/)
    const copy = new Database(path.join(dir, 'backups', backups[0]), { readonly: true })
    const columns = copy.pragma('table_info(games)') as { name: string }[]
    expect(columns.map((c) => c.name)).not.toContain('is_mine')
    expect(copy.prepare('SELECT id FROM games').all()).toEqual([{ id: 'g1' }])
    copy.close()
    const migrated = (raw.pragma('table_info(games)') as { name: string }[]).map((c) => c.name)
    expect(migrated).toEqual(
      expect.arrayContaining(['is_mine', 'favorite', 'note', 'source_game_id', 'source_ply']),
    )
    expect(raw.prepare('SELECT note FROM games').all()).toEqual([{ note: null }])
    raw.close()
  })

  it('copies only once when a migration keeps failing', async () => {
    const dir2 = fs.mkdtempSync(path.join(dir, 'failing-'))
    const raw = new Database(path.join(dir2, 'blitzr.db'))
    // A view can't take ADD COLUMN, so the movetime_ms step fails on every run.
    raw.exec(`
      CREATE TABLE games (id TEXT PRIMARY KEY, end_time INTEGER, eco_code TEXT, archive_ym TEXT, pgn TEXT,
        time_control TEXT, time_class TEXT, rules TEXT NOT NULL DEFAULT 'chess',
        white_username TEXT NOT NULL DEFAULT '', black_username TEXT NOT NULL DEFAULT '');
      CREATE VIEW game_analysis AS SELECT id AS game_id FROM games;
    `)
    const db = new Kysely<DbSchema>({ dialect: new SqliteDialect({ database: raw }) })
    const ensureSchema = await freshEnsureSchema()
    await expect(ensureSchema(db)).rejects.toThrow()
    await expect(ensureSchema(db)).rejects.toThrow()
    expect(fs.readdirSync(path.join(dir2, 'backups'))).toHaveLength(1)
    raw.close()
  })
})
