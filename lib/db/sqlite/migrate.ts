import { Kysely, sql } from 'kysely'
import type { DbSchema } from '../types'
import { backupDatabase } from './backup'
import { foldForSearch } from './fold'
import { isRemoteDb } from './libsql'

const MIGRATIONS_HASH_KEY = 'migrations_hash'

// Caches the in-flight promise so concurrent first calls share one run;
// cleared on failure so the next call retries.
let _migration: Promise<void> | null = null
// Survives failed runs, so a migration that keeps failing copies once, not per retry.
let _backedUp = false

export function ensureSchema(db: Kysely<DbSchema>): Promise<void> {
  if (!_migration) {
    _migration = migrate(db).catch((err) => {
      _migration = null
      throw err
    })
  }
  return _migration
}

/**
 * On Turso every statement is a round trip, repeated by each cold start, so a database already on
 * this build's migrations skips them. Locally they're free and always run.
 */
async function migrate(db: Kysely<DbSchema>): Promise<void> {
  // Inlined by next.config.ts; unset outside Next (tests, scripts).
  const hash = process.env.BLITZR_MIGRATIONS_HASH
  if (!hash || !isRemoteDb(db)) return runMigrations(db)

  const stored = await db
    .selectFrom('app_state')
    .select('value')
    .where('key', '=', MIGRATIONS_HASH_KEY)
    .executeTakeFirst()
    // No app_state table yet; any other error comes back from the migrations.
    .catch(() => undefined)
  if (stored?.value === hash) return

  await runMigrations(db)
  await db
    .insertInto('app_state')
    .values({ key: MIGRATIONS_HASH_KEY, value: hash })
    .onConflict((oc) => oc.column('key').doUpdateSet({ value: hash }))
    .execute()
}

async function runMigrations(db: Kysely<DbSchema>): Promise<void> {
  // A fresh database has nothing to lose, so only an existing one is copied.
  const existing = await sql`SELECT 1 FROM sqlite_master WHERE name = 'games'`.execute(db)
  const fresh = existing.rows.length === 0
  async function alter(statement: ReturnType<typeof sql>) {
    if (!fresh && !_backedUp) {
      await backupDatabase(db, 'pre-migration')
      _backedUp = true
    }
    await statement.execute(db)
  }

  await sql`
    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      pgn TEXT NOT NULL,
      moves_san TEXT,
      initial_fen TEXT NOT NULL,
      final_fen TEXT,
      time_control TEXT NOT NULL,
      time_class TEXT NOT NULL,
      rules TEXT NOT NULL,
      rated INTEGER NOT NULL,
      end_time INTEGER NOT NULL,
      white_username TEXT NOT NULL,
      white_rating INTEGER,
      white_result TEXT NOT NULL,
      black_username TEXT NOT NULL,
      black_rating INTEGER,
      black_result TEXT NOT NULL,
      my_color TEXT NOT NULL,
      my_result TEXT NOT NULL,
      eco_code TEXT,
      eco_name TEXT,
      eco_url TEXT,
      archive_ym TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `.execute(db)

  await sql`CREATE INDEX IF NOT EXISTS games_end_time_idx ON games (end_time DESC)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS games_eco_code_idx ON games (eco_code)`.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS games_archive_ym_idx ON games (archive_ym)`.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS sync_state (
      archive_ym TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      game_count INTEGER NOT NULL,
      synced_at TEXT NOT NULL
    )
  `.execute(db)
  // Lichess months synced before #383 shipped (openings came in #378, clocks then) are fetched
  // once more, so upsertGames() refreshes their games. Later syncs are past the cutoff.
  await sql`
    DELETE FROM sync_state
    WHERE archive_ym LIKE 'lichess:%' AND synced_at < '2026-11-06T15:11:11.000Z'
  `.execute(db)

  // Usernames set in onboarding or Settings → Accounts, the only place they're read from.
  await sql`
    CREATE TABLE IF NOT EXISTS accounts (
      site TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      player_id INTEGER,
      sync_from TEXT,
      added_at TEXT NOT NULL
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS repertoire_moves (
      id TEXT PRIMARY KEY,
      color TEXT NOT NULL,
      parent_id TEXT REFERENCES repertoire_moves(id) ON DELETE CASCADE,
      ply INTEGER NOT NULL,
      move_san TEXT NOT NULL,
      fen TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `.execute(db)

  await sql`
    CREATE INDEX IF NOT EXISTS repertoire_moves_color_parent_idx
    ON repertoire_moves (color, parent_id)
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS game_analysis (
      game_id TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
      evals TEXT NOT NULL,
      analyzed_at TEXT NOT NULL
    )
  `.execute(db)

  // Added after the table shipped — SQLite has no ADD COLUMN IF NOT EXISTS,
  // so check table_info first to stay idempotent.
  const gameColumns = await sql<{ name: string }>`PRAGMA table_info(games)`.execute(db)
  if (!gameColumns.rows.some((c) => c.name === 'is_mine')) {
    await alter(sql`ALTER TABLE games ADD COLUMN is_mine INTEGER NOT NULL DEFAULT 1`)
  }
  if (!gameColumns.rows.some((c) => c.name === 'favorite')) {
    await alter(sql`ALTER TABLE games ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0`)
  }
  if (!gameColumns.rows.some((c) => c.name === 'note')) {
    await alter(sql`ALTER TABLE games ADD COLUMN note TEXT`)
  }

  // Every game before Lichess support came from Chess.com.
  if (!gameColumns.rows.some((c) => c.name === 'site')) {
    await alter(sql`ALTER TABLE games ADD COLUMN site TEXT NOT NULL DEFAULT 'chesscom'`)
  }

  // Lichess UltraBullet, synced or pasted, used to be filed as bullet. Its time control is
  // `<base>+<inc>`.
  await sql`
    UPDATE games SET time_class = 'ultraBullet'
    WHERE site = 'lichess' AND time_class = 'bullet' AND time_control LIKE '%+%'
      AND CAST(time_control AS INTEGER)
        + 40 * CAST(substr(time_control, instr(time_control, '+') + 1) AS INTEGER) < 30
  `.execute(db)

  // Coach games used to be filed as daily (API) or unknown (PGN inbox).
  await sql`
    UPDATE games SET time_class = 'coach'
    WHERE site = 'chesscom' AND time_class != 'coach'
      AND pgn LIKE '%[Event "Play vs Coach"]%'
  `.execute(db)

  // Practice games (archive_ym 'practice') point at the game they were played from.
  if (!gameColumns.rows.some((c) => c.name === 'source_game_id')) {
    await alter(
      sql`ALTER TABLE games ADD COLUMN source_game_id TEXT REFERENCES games(id) ON DELETE CASCADE`,
    )
    await alter(sql`ALTER TABLE games ADD COLUMN source_ply INTEGER`)
  }

  // The search's folded copies, filled in by the app since a remote libSQL can't call our JS.
  if (!gameColumns.rows.some((c) => c.name === 'white_folded')) {
    await alter(sql`ALTER TABLE games ADD COLUMN white_folded TEXT NOT NULL DEFAULT ''`)
    await alter(sql`ALTER TABLE games ADD COLUMN black_folded TEXT NOT NULL DEFAULT ''`)
    await alter(sql`ALTER TABLE games ADD COLUMN note_folded TEXT`)
    await db.transaction().execute(async (trx) => {
      const rows = await trx
        .selectFrom('games')
        .select(['id', 'white_username', 'black_username', 'note'])
        .execute()
      for (const row of rows) {
        await trx
          .updateTable('games')
          .set({
            white_folded: foldForSearch(row.white_username),
            black_folded: foldForSearch(row.black_username),
            note_folded: row.note === null ? null : foldForSearch(row.note),
          })
          .where('id', '=', row.id)
          .execute()
      }
    })
  }
  await sql`CREATE INDEX IF NOT EXISTS games_source_game_id_idx ON games (source_game_id)`.execute(
    db,
  )

  const analysisColumns = await sql<{ name: string }>`PRAGMA table_info(game_analysis)`.execute(db)
  if (!analysisColumns.rows.some((c) => c.name === 'movetime_ms')) {
    await alter(sql`ALTER TABLE game_analysis ADD COLUMN movetime_ms INTEGER`)
  }
  // Covers listAnalysisHeads(): analyzed_at is stored after evals, so without it that reads the
  // whole table, which took Turso seconds when cold.
  await sql`
    CREATE INDEX IF NOT EXISTS game_analysis_heads_idx ON game_analysis (game_id, analyzed_at)
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS drill_cards (
      game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL,
      ply INTEGER NOT NULL,
      due_at TEXT NOT NULL,
      interval_days REAL NOT NULL,
      ease_factor REAL NOT NULL,
      repetitions INTEGER NOT NULL,
      last_reviewed_at TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (game_id, source_type, ply)
    )
  `.execute(db)

  await sql`CREATE INDEX IF NOT EXISTS drill_cards_due_at_idx ON drill_cards (due_at)`.execute(db)

  // drill_cards keeps only each card's latest review, which loses earlier days,
  // so the streak gets its own table, seeded once from those (a lower bound).
  const reviewDays =
    await sql`SELECT 1 FROM sqlite_master WHERE name = 'drill_review_days'`.execute(db)
  await sql`CREATE TABLE IF NOT EXISTS drill_review_days (day TEXT PRIMARY KEY)`.execute(db)
  if (reviewDays.rows.length === 0) {
    await sql`
      INSERT OR IGNORE INTO drill_review_days
      SELECT DISTINCT date(last_reviewed_at, 'localtime') FROM drill_cards
      WHERE last_reviewed_at IS NOT NULL
    `.execute(db)
  }

  // One row per graded answer, for recall. No reference to its card or game, so it outlives both.
  await sql`
    CREATE TABLE IF NOT EXISTS drill_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day TEXT NOT NULL,
      previous_day TEXT,
      source_type TEXT NOT NULL,
      correct INTEGER NOT NULL
    )
  `.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS drill_reviews_day_idx ON drill_reviews (day)`.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS puzzle_progress (
      puzzle_id INTEGER PRIMARY KEY,
      solved_at TEXT NOT NULL
    )
  `.execute(db)

  // A /learn lesson's quiz finished, and its best Play win: play_best_elo NULL with play_won_at set
  // means full strength.
  await sql`
    CREATE TABLE IF NOT EXISTS lesson_progress (
      slug TEXT PRIMARY KEY,
      quiz_completed_at TEXT,
      play_won_at TEXT,
      play_best_elo INTEGER
    )
  `.execute(db)

  // Puzzles whose solution was revealed; unsolved ones come back first as Today's next puzzle.
  await sql`
    CREATE TABLE IF NOT EXISTS puzzle_reveals (
      puzzle_id INTEGER PRIMARY KEY,
      revealed_at TEXT NOT NULL
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS puzzle_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      puzzle_id INTEGER NOT NULL,
      delta INTEGER NOT NULL,
      created_at TEXT NOT NULL
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS vision_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      side TEXT NOT NULL,
      time_mode TEXT NOT NULL,
      score INTEGER NOT NULL,
      mistakes INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL
    )
  `.execute(db)

  const visionRunColumns = await sql<{ name: string }>`PRAGMA table_info(vision_runs)`.execute(db)
  if (!visionRunColumns.rows.some((c) => c.name === 'answer')) {
    await alter(sql`ALTER TABLE vision_runs ADD COLUMN answer TEXT NOT NULL DEFAULT 'click'`)
  }

  await sql`
    CREATE TABLE IF NOT EXISTS vision_misses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL REFERENCES vision_runs(id) ON DELETE CASCADE,
      square TEXT NOT NULL,
      color TEXT NOT NULL
    )
  `.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS vision_misses_run_id_idx ON vision_misses (run_id)`.execute(
    db,
  )
  const missColumns = await sql<{ name: string }>`PRAGMA table_info(vision_misses)`.execute(db)
  if (!missColumns.rows.some((c) => c.name === 'color')) {
    await alter(sql`ALTER TABLE vision_misses ADD COLUMN color TEXT NOT NULL DEFAULT 'white'`)
    await sql`
      UPDATE vision_misses SET color = 'black'
      WHERE run_id IN (SELECT id FROM vision_runs WHERE side = 'black')
    `.execute(db)
    // A "both" run flipped the board per prompt, so its misses' side is unknown.
    await sql`
      DELETE FROM vision_misses WHERE run_id IN (SELECT id FROM vision_runs WHERE side = 'both')
    `.execute(db)
  }

  await sql`
    CREATE TABLE IF NOT EXISTS symbol_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      format TEXT NOT NULL,
      set_size INTEGER,
      score INTEGER NOT NULL,
      answered INTEGER NOT NULL,
      correct INTEGER NOT NULL,
      created_at TEXT NOT NULL
    )
  `.execute(db)

  await sql`
    CREATE TABLE IF NOT EXISTS symbol_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL REFERENCES symbol_runs(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      asked TEXT NOT NULL,
      given TEXT NOT NULL
    )
  `.execute(db)
  await sql`CREATE INDEX IF NOT EXISTS symbol_answers_run_id_idx ON symbol_answers (run_id)`.execute(
    db,
  )

  // Stored per-game facts, filled lazily on read (app/actions.ts): rows are checked against
  // their source, so a stale one is just recomputed.
  await sql`
    CREATE TABLE IF NOT EXISTS analysis_summaries (
      game_id TEXT PRIMARY KEY REFERENCES game_analysis(game_id) ON DELETE CASCADE,
      analyzed_at TEXT NOT NULL,
      moves_count INTEGER NOT NULL,
      my_color TEXT NOT NULL,
      version INTEGER NOT NULL,
      accuracy REAL,
      mistakes INTEGER NOT NULL,
      blunders INTEGER NOT NULL,
      drill_plies TEXT NOT NULL
    )
  `.execute(db)
  const summaryColumns = await sql<{ name: string }>`PRAGMA table_info(analysis_summaries)`.execute(
    db,
  )
  if (!summaryColumns.rows.some((c) => c.name === 'opening_eval_cp')) {
    await alter(sql`ALTER TABLE analysis_summaries ADD COLUMN opening_eval_cp INTEGER`)
  }
  await sql`
    CREATE TABLE IF NOT EXISTS game_material (
      game_id TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
      moves_count INTEGER NOT NULL,
      version INTEGER NOT NULL,
      reached TEXT NOT NULL
    )
  `.execute(db)

  // Variants stopped being supported; ones synced before go, their analysis and cards cascading.
  const variants = await sql`SELECT 1 FROM games WHERE rules <> 'chess' LIMIT 1`.execute(db)
  if (variants.rows.length > 0) await alter(sql`DELETE FROM games WHERE rules <> 'chess'`)
}
