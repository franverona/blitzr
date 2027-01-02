import { randomUUID } from 'crypto'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { Kysely, sql, type ExpressionBuilder } from 'kysely'
import type {
  AccountsTable,
  AnalysisSummariesTable,
  DbSchema,
  DrillCardsTable,
  GameAnalysisTable,
  GamesTable,
  RepertoireMovesTable,
} from '../types'
import type {
  Account,
  ArchiveSyncStatus,
  GameDataCounts,
  DrillCard,
  DrillReview,
  DrillSchedule,
  DrillSourceType,
  DrillUndo,
  Game,
  GameAnalysis,
  LessonProgress,
  MyColor,
  GameSite,
  MyResult,
  PositionEval,
  RepertoireColor,
  RepertoireNode,
  SymbolAnswerRow,
  SymbolFormat,
  SymbolMode,
  SymbolRun,
  SymbolRunInput,
  VisionAnswer,
  VisionMode,
  VisionMiss,
  VisionRun,
  VisionRunInput,
  VisionSide,
  VisionTimeMode,
} from '../../types'
import type { AnalysisSummary } from '../../analysisSummary'
import { tidyEcoName } from '../../ecoName'
import type { SortDir } from '../../gameSort'
import type { SymbolAnswer } from '../../symbols'
import {
  applyPoints,
  FAIL_POINTS,
  type PuzzlePointsChange,
  type PuzzlePointsEntry,
} from '../../puzzlePoints'
import { VISION_MODES, isGameMode } from '../../vision'
import type { VisionMissRun } from '../../visionWeak'
import { backupDatabase } from './backup'
import { foldForSearch } from './fold'
import { libsqlConfig } from './libsql'
import { copyLibsqlDatabase } from './libsqlCopy'
import { ensureSchema } from './migrate'

async function puzzlePointsTotal(db: Kysely<DbSchema>): Promise<number> {
  const row = await db
    .selectFrom('puzzle_points')
    .select((eb) => eb.fn.coalesce(eb.fn.sum<number>('delta'), sql<number>`0`).as('total'))
    .executeTakeFirstOrThrow()
  return Number(row.total)
}

/** A clamped penalty at 0 writes no row. */
async function addPuzzlePoints(
  db: Kysely<DbSchema>,
  puzzleId: number,
  delta: number,
  total: number,
  createdAt: string,
): Promise<PuzzlePointsChange> {
  if (delta !== 0) {
    await db
      .insertInto('puzzle_points')
      .values({ puzzle_id: puzzleId, delta, created_at: createdAt })
      .execute()
  }
  return { delta, total: total + delta }
}

function rowToGame(row: GamesTable): Game {
  return {
    id: row.id,
    url: row.url,
    pgn: row.pgn,
    movesSan: row.moves_san ? JSON.parse(row.moves_san) : null,
    initialFen: row.initial_fen,
    finalFen: row.final_fen,
    timeControl: row.time_control,
    timeClass: row.time_class,
    rules: row.rules,
    rated: row.rated === 1,
    endTime: row.end_time,
    whiteUsername: row.white_username,
    whiteRating: row.white_rating,
    whiteResult: row.white_result,
    blackUsername: row.black_username,
    blackRating: row.black_rating,
    blackResult: row.black_result,
    myColor: row.my_color as Game['myColor'],
    myResult: row.my_result as Game['myResult'],
    isMine: row.is_mine === 1,
    ecoCode: row.eco_code,
    ecoName: row.eco_name && tidyEcoName(row.eco_name),
    ecoUrl: row.eco_url,
    archiveYm: row.archive_ym,
    createdAt: row.created_at,
    site: row.site as GameSite,
    ...(row.favorite === 1 && { favorite: true }),
    ...(row.note !== null && { note: row.note }),
    ...(row.source_game_id !== null && {
      practiceOf: { gameId: row.source_game_id, ply: row.source_ply ?? 0 },
    }),
  }
}

function rowToAccount(row: AccountsTable): Account {
  return {
    site: row.site as GameSite,
    username: row.username,
    playerId: row.player_id,
    syncFrom: row.sync_from,
    addedAt: row.added_at,
  }
}

async function upsertAccount(db: Kysely<DbSchema>, account: Account): Promise<void> {
  const values = {
    username: account.username,
    player_id: account.playerId,
    sync_from: account.syncFrom,
    added_at: account.addedAt,
  }
  await db
    .insertInto('accounts')
    .values({ site: account.site, ...values })
    .onConflict((oc) => oc.column('site').doUpdateSet(values))
    .execute()
}

/** A site's synced games: not pasted (`manual`, the PGN inbox's too) nor `practice`. */
function siteSyncedGames(site: GameSite) {
  return sql`site = ${site} AND archive_ym NOT IN ('manual', 'practice')`
}

function manualGamesOf(sites: GameSite[]) {
  // `IN ()` isn't valid SQL.
  if (sites.length === 0) return sql`0`
  return sql`archive_ym = 'manual' AND site IN (${sql.join(sites)})`
}

/** `sync_state` keys: Chess.com's are bare `YYYY-MM`, Lichess's `lichess:YYYY-MM`. */
function siteSyncStateKeys(site: GameSite) {
  return site === 'lichess'
    ? sql`archive_ym LIKE 'lichess:%'`
    : sql`archive_ym GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'`
}

/** Onboarding's account for a site, and what it does to the games an earlier account synced
 *  there: kept and renamed (`keep`), or deleted. */
export interface OnboardingAccountChange {
  account: Account
  previous: { username: string; keep: boolean } | null
}

async function replaceInSite(
  trx: Kysely<DbSchema>,
  site: GameSite,
  account: Account | null,
): Promise<void> {
  await sql`DELETE FROM games WHERE ${siteSyncedGames(site)}`.execute(trx)
  await sql`DELETE FROM sync_state WHERE ${siteSyncStateKeys(site)}`.execute(trx)
  if (account) await upsertAccount(trx, account)
  else await trx.deleteFrom('accounts').where('site', '=', site).execute()
}

const FOLDED = { white_username: 'white_folded', black_username: 'black_folded' } as const

async function renameInSite(
  trx: Kysely<DbSchema>,
  site: GameSite,
  oldUsername: string,
  account: Account,
): Promise<void> {
  const old = oldUsername.toLowerCase()
  await upsertAccount(trx, account)
  for (const column of ['white_username', 'black_username'] as const) {
    await trx
      .updateTable('games')
      .set({ [column]: account.username, [FOLDED[column]]: foldForSearch(account.username) })
      .where('site', '=', site)
      .where(sql`lower(${sql.ref(column)})`, '=', old)
      .execute()
  }
}

async function countGameData(
  db: Kysely<DbSchema>,
  where: ReturnType<typeof sql>,
): Promise<GameDataCounts> {
  const { rows } = await sql<Record<keyof GameDataCounts, number>>`
    WITH doomed AS (SELECT id, favorite, note FROM games WHERE ${where}),
      practice AS (SELECT id FROM games WHERE source_game_id IN (SELECT id FROM doomed)),
      every_id AS (SELECT id FROM doomed UNION SELECT id FROM practice)
    SELECT
      (SELECT count(*) FROM doomed) AS games,
      (SELECT count(*) FROM game_analysis WHERE game_id IN every_id) AS analyses,
      (SELECT count(*) FROM drill_cards WHERE game_id IN every_id) AS drillCards,
      (SELECT count(*) FROM doomed WHERE favorite = 1) AS favorites,
      (SELECT count(*) FROM doomed WHERE note IS NOT NULL) AS notes,
      (SELECT count(*) FROM practice) AS practiceGames
  `.execute(db)
  return rows[0]
}

function gameToRow(game: Game): GamesTable {
  return {
    id: game.id,
    url: game.url,
    pgn: game.pgn,
    moves_san: game.movesSan ? JSON.stringify(game.movesSan) : null,
    initial_fen: game.initialFen,
    final_fen: game.finalFen,
    time_control: game.timeControl,
    time_class: game.timeClass,
    rules: game.rules,
    rated: game.rated ? 1 : 0,
    end_time: game.endTime,
    white_username: game.whiteUsername,
    white_rating: game.whiteRating,
    white_result: game.whiteResult,
    black_username: game.blackUsername,
    black_rating: game.blackRating,
    black_result: game.blackResult,
    my_color: game.myColor,
    my_result: game.myResult,
    is_mine: game.isMine ? 1 : 0,
    // These two only on first insert: upsertGames()' conflict update never touches them, so a
    // sync keeps the star and the note.
    favorite: game.favorite ? 1 : 0,
    note: game.note ?? null,
    eco_code: game.ecoCode,
    eco_name: game.ecoName,
    eco_url: game.ecoUrl,
    archive_ym: game.archiveYm,
    created_at: game.createdAt,
    site: game.site,
    source_game_id: game.practiceOf?.gameId ?? null,
    source_ply: game.practiceOf?.ply ?? null,
    white_folded: foldForSearch(game.whiteUsername),
    black_folded: foldForSearch(game.blackUsername),
    note_folded: game.note == null ? null : foldForSearch(game.note),
  }
}

function rowToRepertoireNode(row: RepertoireMovesTable): RepertoireNode {
  return {
    id: row.id,
    color: row.color as RepertoireColor,
    parentId: row.parent_id,
    ply: row.ply,
    moveSan: row.move_san,
    fen: row.fen,
    createdAt: row.created_at,
  }
}

function rowToGameAnalysis(row: GameAnalysisTable): GameAnalysis {
  return {
    gameId: row.game_id,
    // Analyses saved before #31 have no `bestLine`.
    evals: (JSON.parse(row.evals) as PositionEval[]).map((e) =>
      e?.bestMove ? { ...e, bestMove: { ...e.bestMove, bestLine: e.bestMove.bestLine ?? [] } } : e,
    ),
    analyzedAt: row.analyzed_at,
    movetimeMs: row.movetime_ms ?? undefined,
  }
}

function rowToDrillCard(row: DrillCardsTable): DrillCard {
  return {
    gameId: row.game_id,
    sourceType: row.source_type as DrillSourceType,
    ply: row.ply,
    dueAt: row.due_at,
    intervalDays: row.interval_days,
    easeFactor: row.ease_factor,
    repetitions: row.repetitions,
    lastReviewedAt: row.last_reviewed_at,
    createdAt: row.created_at,
  }
}

function updateDrillSchedule(
  db: Kysely<DbSchema>,
  card: Pick<DrillCard, 'gameId' | 'sourceType' | 'ply'>,
  schedule: DrillSchedule,
) {
  return db
    .updateTable('drill_cards')
    .set({
      due_at: schedule.dueAt,
      interval_days: schedule.intervalDays,
      ease_factor: schedule.easeFactor,
      repetitions: schedule.repetitions,
      last_reviewed_at: schedule.lastReviewedAt,
    })
    .where('game_id', '=', card.gameId)
    .where('source_type', '=', card.sourceType)
    .where('ply', '=', card.ply)
}

function drillCardToRow(card: DrillCard): DrillCardsTable {
  return {
    game_id: card.gameId,
    source_type: card.sourceType,
    ply: card.ply,
    due_at: card.dueAt,
    interval_days: card.intervalDays,
    ease_factor: card.easeFactor,
    repetitions: card.repetitions,
    last_reviewed_at: card.lastReviewedAt,
    created_at: card.createdAt,
  }
}

const UPSERT_CHUNK_SIZE = 500
// Rows of `evals` (a few kB each) per read: sqld caps one response at 10 MB.
const ANALYSIS_READ_CHUNK_SIZE = 100
const FACTS_CHUNK_SIZE = 100

function rowToAnalysisSummary(row: AnalysisSummariesTable): AnalysisSummary {
  return {
    gameId: row.game_id,
    analyzedAt: row.analyzed_at,
    movesCount: row.moves_count,
    myColor: row.my_color as MyColor,
    version: row.version,
    accuracy: row.accuracy,
    mistakes: row.mistakes,
    blunders: row.blunders,
    drillPlies: JSON.parse(row.drill_plies) as AnalysisSummary['drillPlies'],
    openingEvalCp: row.opening_eval_cp,
  }
}

function analysisSummaryToRow(summary: AnalysisSummary): AnalysisSummariesTable {
  return {
    game_id: summary.gameId,
    analyzed_at: summary.analyzedAt,
    moves_count: summary.movesCount,
    my_color: summary.myColor,
    version: summary.version,
    accuracy: summary.accuracy,
    mistakes: summary.mistakes,
    blunders: summary.blunders,
    drill_plies: JSON.stringify(summary.drillPlies),
    opening_eval_cp: summary.openingEvalCp,
  }
}

/** `search` is a case-insensitive substring match on the opponent's name or the game's note.
 *  `gameIds` restricts to that id set (the accuracy filter, computed in app
 *  code); an empty array returns nothing without querying. */
export interface ListGamesParams {
  limit?: number
  offset?: number
  search?: string
  result?: MyResult
  color?: MyColor
  rated?: boolean
  site?: GameSite
  timeClass?: string
  gameIds?: string[]
  /** Only practice games instead of none (`/games?practice=1`). */
  practice?: boolean
  favorite?: boolean
  hasNote?: boolean
  /** Default `date`, newest first; the list's other sorts aren't columns (see listGameIds()). */
  sort?: 'date' | 'rating'
  dir?: SortDir
}

function gameFilter(params: ListGamesParams) {
  const search = params.search?.trim()
  // instr(), not LIKE, so `%`/`_` aren't wildcards.
  const needle = search && foldForSearch(search)
  const contains = (column: 'white_folded' | 'black_folded' | 'note_folded') =>
    sql<boolean>`instr(${sql.ref(column)}, ${needle}) > 0`

  return (eb: ExpressionBuilder<DbSchema, 'games'>) => {
    // Practice games only show up when asked for; see listAllGames().
    const conditions = [eb('archive_ym', params.practice ? '=' : '!=', 'practice')]
    if (search) {
      // Opponent side only; matching both also matched the user's own name.
      // A "not me" game has no user side, so either player matches.
      conditions.push(
        eb.or([
          contains('note_folded'),
          eb.and([
            eb('is_mine', '=', 0),
            eb.or([contains('white_folded'), contains('black_folded')]),
          ]),
          eb.and([eb('my_color', '=', 'black'), contains('white_folded')]),
          eb.and([eb('my_color', '=', 'white'), contains('black_folded')]),
        ]),
      )
    }
    // A "not me" game's color and result are placeholders.
    if (params.result || params.color) conditions.push(eb('is_mine', '=', 1))
    if (params.result) conditions.push(eb('my_result', '=', params.result))
    if (params.color) conditions.push(eb('my_color', '=', params.color))
    if (params.rated !== undefined) conditions.push(eb('rated', '=', params.rated ? 1 : 0))
    if (params.site) conditions.push(eb('site', '=', params.site))
    if (params.timeClass) conditions.push(eb('time_class', '=', params.timeClass))
    if (params.favorite) conditions.push(eb('favorite', '=', 1))
    if (params.hasNote) conditions.push(eb('note', 'is not', null))
    if (params.gameIds) conditions.push(eb('id', 'in', params.gameIds))
    return eb.and(conditions)
  }
}

export class SqliteGameRepository {
  constructor(private readonly db: Kysely<DbSchema>) {}

  private async ready(): Promise<Kysely<DbSchema>> {
    await ensureSchema(this.db)
    return this.db
  }

  /**
   * Inserts games, skipping existing ids, except that a Lichess game's PGN, opening and time class
   * are refreshed: ones synced before #378/#383 lack openings and clocks. Returns how many were new.
   */
  async upsertGames(games: Game[]): Promise<number> {
    if (games.length === 0) return 0
    const db = await this.ready()
    return db.transaction().execute(async (trx) => {
      // Counted, since an updated row also counts as "inserted or updated".
      const countGames = async () =>
        Number(
          (
            await trx
              .selectFrom('games')
              .select((eb) => eb.fn.countAll().as('n'))
              .executeTakeFirstOrThrow()
          ).n,
        )
      const before = await countGames()
      // Chunked: one statement for a heavy month exceeds SQLite's 32,766-parameter limit.
      for (let i = 0; i < games.length; i += UPSERT_CHUNK_SIZE) {
        await trx
          .insertInto('games')
          .values(games.slice(i, i + UPSERT_CHUNK_SIZE).map(gameToRow))
          .onConflict((oc) =>
            oc
              .column('id')
              .doUpdateSet((eb) => ({
                pgn: eb.ref('excluded.pgn'),
                time_class: eb.ref('excluded.time_class'),
                eco_code: eb.ref('excluded.eco_code'),
                eco_name: eb.ref('excluded.eco_name'),
                eco_url: eb.ref('excluded.eco_url'),
              }))
              .where('games.id', 'like', 'lichess:%'),
          )
          .execute()
      }
      return (await countGames()) - before
    })
  }

  async listGames(params: ListGamesParams = {}): Promise<{ games: Game[]; total: number }> {
    // SQLite rejects `where id in ()`.
    if (params.gameIds && params.gameIds.length === 0) {
      return { games: [], total: 0 }
    }

    const db = await this.ready()
    const limit = params.limit ?? 50
    const offset = params.offset ?? 0
    const where = gameFilter(params)
    const dir = params.dir ?? 'desc'
    let rowsQuery = db.selectFrom('games').selectAll().where(where)
    if (params.sort === 'rating') {
      // Only the user's rated games show a rating; the rest go last either way, newest first.
      const rating = sql<number | null>`case when is_mine = 1 and rated = 1
        then (case my_color when 'white' then white_rating else black_rating end) end`
      rowsQuery = rowsQuery.orderBy(sql`${rating} is null`).orderBy(rating, dir)
    }
    const dateDir = params.sort === 'rating' ? 'desc' : dir

    const [rows, countRow] = await Promise.all([
      rowsQuery.orderBy('end_time', dateDir).limit(limit).offset(offset).execute(),
      db
        .selectFrom('games')
        .select(({ fn }) => fn.countAll<number>().as('count'))
        .where(where)
        .executeTakeFirstOrThrow(),
    ])

    return { games: rows.map(rowToGame), total: Number(countRow.count) }
  }

  /** Every id listGames() would match, newest first, for the sorts that aren't columns. */
  async listGameIds(params: ListGamesParams = {}): Promise<string[]> {
    if (params.gameIds && params.gameIds.length === 0) return []
    const db = await this.ready()
    const rows = await db
      .selectFrom('games')
      .select('id')
      .where(gameFilter(params))
      .orderBy('end_time', 'desc')
      .execute()
    return rows.map((r) => r.id)
  }

  /** Every game but practice ones: every stat, the drill deck and sync read through here, so
   *  games played against the bot never count. */
  async listAllGames(): Promise<Game[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('games')
      .selectAll()
      .where('archive_ym', '!=', 'practice')
      .execute()
    return rows.map(rowToGame)
  }

  /** Just what `chooseVisionLine()` and `chooseForcingPrompts()` read, from the user's own games, practice ones left out. */
  async listVisionSourceGames(): Promise<
    Pick<Game, 'id' | 'rules' | 'initialFen' | 'movesSan' | 'isMine' | 'myColor'>[]
  > {
    const db = await this.ready()
    const rows = await db
      .selectFrom('games')
      .select(['id', 'rules', 'initial_fen', 'moves_san', 'my_color'])
      .where('archive_ym', '!=', 'practice')
      .where('is_mine', '=', 1)
      .execute()
    return rows.map((row) => ({
      id: row.id,
      rules: row.rules,
      initialFen: row.initial_fen,
      movesSan: row.moves_san ? JSON.parse(row.moves_san) : null,
      isMine: true,
      myColor: row.my_color as MyColor,
    }))
  }

  /** Practice games played from `sourceGameId`, newest first. */
  async listPracticeGames(sourceGameId: string): Promise<Game[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('games')
      .selectAll()
      .where('archive_ym', '=', 'practice')
      .where('source_game_id', '=', sourceGameId)
      .orderBy('end_time', 'desc')
      .execute()
    return rows.map(rowToGame)
  }

  async setGameFavorite(id: string, favorite: boolean): Promise<void> {
    const db = await this.ready()
    await db
      .updateTable('games')
      .set({ favorite: favorite ? 1 : 0 })
      .where('id', '=', id)
      .execute()
  }

  /** Null clears it. */
  async setGameNote(id: string, note: string | null): Promise<void> {
    const db = await this.ready()
    await db
      .updateTable('games')
      .set({ note, note_folded: note === null ? null : foldForSearch(note) })
      .where('id', '=', id)
      .execute()
  }

  async listManualGames(): Promise<Game[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('games')
      .selectAll()
      .where('archive_ym', '=', 'manual')
      .execute()
    return rows.map(rowToGame)
  }

  async getGame(id: string): Promise<Game | undefined> {
    const db = await this.ready()
    const row = await db.selectFrom('games').selectAll().where('id', '=', id).executeTakeFirst()
    return row ? rowToGame(row) : undefined
  }

  async getArchiveSyncStatus(): Promise<ArchiveSyncStatus[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('sync_state').selectAll().execute()
    return rows.map((r) => ({
      archiveYm: r.archive_ym,
      status: r.status as ArchiveSyncStatus['status'],
      gameCount: r.game_count,
      syncedAt: r.synced_at,
    }))
  }

  async listAccounts(): Promise<Account[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('accounts').selectAll().orderBy('site').execute()
    return rows.map(rowToAccount)
  }

  async getAccount(site: GameSite): Promise<Account | undefined> {
    const db = await this.ready()
    const row = await db
      .selectFrom('accounts')
      .selectAll()
      .where('site', '=', site)
      .executeTakeFirst()
    return row ? rowToAccount(row) : undefined
  }

  /** Inserts or replaces the site's row. */
  async saveAccount(account: Account): Promise<void> {
    await upsertAccount(await this.ready(), account)
  }

  /**
   * Onboarding: every account at once, so a failure saves none, with the step that follows, unless
   * one is stored already (a finished onboarding stays `done`). False, saving nothing, if an
   * account was saved meanwhile.
   */
  async saveOnboardingAccounts(
    changes: OnboardingAccountChange[],
    step: { key: string; value: string },
  ): Promise<boolean> {
    const db = await this.ready()
    return db.transaction().execute(async (trx) => {
      if (await trx.selectFrom('accounts').select('site').executeTakeFirst()) return false
      for (const { account, previous } of changes) {
        if (!previous) await upsertAccount(trx, account)
        else if (previous.keep) await renameInSite(trx, account.site, previous.username, account)
        else await replaceInSite(trx, account.site, account)
      }
      await trx
        .insertInto('app_state')
        .values({ key: step.key, value: step.value })
        .onConflict((oc) => oc.column('key').doNothing())
        .execute()
      return true
    })
  }

  async getAppState(key: string): Promise<string | undefined> {
    const db = await this.ready()
    const row = await db
      .selectFrom('app_state')
      .select('value')
      .where('key', '=', key)
      .executeTakeFirst()
    return row?.value
  }

  async setAppState(key: string, value: string): Promise<void> {
    const db = await this.ready()
    await db
      .insertInto('app_state')
      .values({ key, value })
      .onConflict((oc) => oc.column('key').doUpdateSet({ value }))
      .execute()
  }

  /** The values whose key starts with `prefix`, keyed by the rest of it. */
  async listAppState(prefix: string): Promise<Record<string, string>> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('app_state')
      .select(['key', 'value'])
      .where('key', 'like', `${prefix}%`)
      .execute()
    return Object.fromEntries(rows.map((row) => [row.key.slice(prefix.length), row.value]))
  }

  /** Stores `values` under `prefix`, keeping any already there. */
  async addAppState(prefix: string, values: Record<string, string>): Promise<void> {
    const rows = Object.entries(values).map(([key, value]) => ({ key: prefix + key, value }))
    if (rows.length === 0) return
    const db = await this.ready()
    await db
      .insertInto('app_state')
      .values(rows)
      .onConflict((oc) => oc.column('key').doNothing())
      .execute()
  }

  /** What replacing or removing `site`'s account would delete. */
  async countSiteSyncedGameData(site: GameSite): Promise<GameDataCounts> {
    return countGameData(await this.ready(), siteSyncedGames(site))
  }

  async countManualGameData(sites: GameSite[]): Promise<GameDataCounts> {
    return countGameData(await this.ready(), manualGamesOf(sites))
  }

  /**
   * A different account, or none: deletes the site's synced games (their analyses, drill cards and
   * practice games cascade) and its `sync_state`, so the new one syncs from its first month.
   * Pasted games stay.
   */
  async replaceSiteAccount(site: GameSite, account: Account | null): Promise<void> {
    const db = await this.ready()
    await db.transaction().execute((trx) => replaceInSite(trx, site, account))
  }

  /** The same account under a new name: every game of the site keeps it, renamed. */
  async renameSiteAccount(site: GameSite, oldUsername: string, account: Account): Promise<void> {
    const db = await this.ready()
    await db.transaction().execute((trx) => renameInSite(trx, site, oldUsername, account))
  }

  /** Returns how many were deleted; their analyses, drill cards and practice games cascade. */
  async deleteManualGames(sites: GameSite[]): Promise<number> {
    const db = await this.ready()
    const result = await sql`DELETE FROM games WHERE ${manualGamesOf(sites)}`.execute(db)
    return Number(result.numAffectedRows ?? 0)
  }

  /** The user's name in the site's newest synced game: the account a site with no row synced. */
  async latestSyncedUsername(site: GameSite): Promise<string | undefined> {
    const db = await this.ready()
    const { rows } = await sql<{ username: string }>`
      SELECT CASE my_color WHEN 'white' THEN white_username ELSE black_username END AS username
      FROM games WHERE ${siteSyncedGames(site)} AND is_mine = 1
      ORDER BY end_time DESC LIMIT 1
    `.execute(db)
    return rows[0]?.username
  }

  async backup(kind: 'pre-account-change'): Promise<void> {
    await backupDatabase(await this.ready(), kind)
  }

  /** Only while it's still unknown, and only for the same username, so a stale sync can't set it
   *  on a renamed or replaced account. */
  async setAccountPlayerId(site: GameSite, username: string, playerId: number): Promise<void> {
    const db = await this.ready()
    await db
      .updateTable('accounts')
      .set({ player_id: playerId })
      .where('site', '=', site)
      .where('username', '=', username)
      .where('player_id', 'is', null)
      .execute()
  }

  async markArchiveSynced(
    archiveYm: string,
    status: 'complete' | 'partial',
    gameCount: number,
  ): Promise<void> {
    const db = await this.ready()
    const syncedAt = new Date().toISOString()
    await db
      .insertInto('sync_state')
      .values({ archive_ym: archiveYm, status, game_count: gameCount, synced_at: syncedAt })
      .onConflict((oc) =>
        oc.column('archive_ym').doUpdateSet({ status, game_count: gameCount, synced_at: syncedAt }),
      )
      .execute()
  }

  async listRepertoireNodes(color: RepertoireColor): Promise<RepertoireNode[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('repertoire_moves')
      .selectAll()
      .where('color', '=', color)
      .execute()
    return rows.map(rowToRepertoireNode)
  }

  /** `id` is client-generated so the node can be added optimistically. */
  async addRepertoireNode(node: RepertoireNode): Promise<void> {
    const db = await this.ready()
    const row: RepertoireMovesTable = {
      id: node.id,
      color: node.color,
      parent_id: node.parentId,
      ply: node.ply,
      move_san: node.moveSan,
      fen: node.fen,
      created_at: node.createdAt,
    }
    await db.insertInto('repertoire_moves').values(row).execute()
  }

  /** Cascades to the game's analysis and drill cards. */
  async deleteGame(id: string): Promise<void> {
    const db = await this.ready()
    await db.deleteFrom('games').where('id', '=', id).execute()
  }

  /** Cascades to the node's subtree. */
  async deleteRepertoireNode(id: string): Promise<void> {
    const db = await this.ready()
    await db.deleteFrom('repertoire_moves').where('id', '=', id).execute()
  }

  async getGameAnalysis(gameId: string): Promise<GameAnalysis | undefined> {
    const db = await this.ready()
    const row = await db
      .selectFrom('game_analysis')
      .selectAll()
      .where('game_id', '=', gameId)
      .executeTakeFirst()
    return row ? rowToGameAnalysis(row) : undefined
  }

  async saveGameAnalysis(analysis: GameAnalysis): Promise<void> {
    const db = await this.ready()
    const row: GameAnalysisTable = {
      game_id: analysis.gameId,
      evals: JSON.stringify(analysis.evals),
      analyzed_at: analysis.analyzedAt,
      movetime_ms: analysis.movetimeMs ?? null,
    }
    await db
      .insertInto('game_analysis')
      .values(row)
      .onConflict((oc) =>
        oc.column('game_id').doUpdateSet({
          evals: row.evals,
          analyzed_at: row.analyzed_at,
          movetime_ms: row.movetime_ms,
        }),
      )
      .execute()
  }

  async listAllGameAnalyses(): Promise<GameAnalysis[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('game_analysis').selectAll().execute()
    return rows.map(rowToGameAnalysis)
  }

  /** Which games have an analysis, and when it was saved, without its `evals`. */
  async listAnalysisHeads(): Promise<{ gameId: string; analyzedAt: string }[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('game_analysis').select(['game_id', 'analyzed_at']).execute()
    return rows.map((r) => ({ gameId: r.game_id, analyzedAt: r.analyzed_at }))
  }

  /** The analyses of `gameIds` that exist, in no particular order. */
  async getGameAnalyses(gameIds: string[]): Promise<GameAnalysis[]> {
    const db = await this.ready()
    const ids = [...new Set(gameIds)]
    const analyses: GameAnalysis[] = []
    for (let i = 0; i < ids.length; i += ANALYSIS_READ_CHUNK_SIZE) {
      const rows = await db
        .selectFrom('game_analysis')
        .selectAll()
        .where('game_id', 'in', ids.slice(i, i + ANALYSIS_READ_CHUNK_SIZE))
        .execute()
      analyses.push(...rows.map(rowToGameAnalysis))
    }
    return analyses
  }

  async listAnalysisSummaries(): Promise<AnalysisSummary[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('analysis_summaries').selectAll().execute()
    return rows.map(rowToAnalysisSummary)
  }

  async upsertAnalysisSummaries(summaries: AnalysisSummary[]): Promise<void> {
    if (summaries.length === 0) return
    const db = await this.ready()
    const rows = summaries.map(analysisSummaryToRow)
    for (let i = 0; i < rows.length; i += FACTS_CHUNK_SIZE) {
      await db
        .insertInto('analysis_summaries')
        .values(rows.slice(i, i + FACTS_CHUNK_SIZE))
        .onConflict((oc) =>
          oc.column('game_id').doUpdateSet((eb) => ({
            analyzed_at: eb.ref('excluded.analyzed_at'),
            moves_count: eb.ref('excluded.moves_count'),
            my_color: eb.ref('excluded.my_color'),
            version: eb.ref('excluded.version'),
            accuracy: eb.ref('excluded.accuracy'),
            mistakes: eb.ref('excluded.mistakes'),
            blunders: eb.ref('excluded.blunders'),
            drill_plies: eb.ref('excluded.drill_plies'),
            opening_eval_cp: eb.ref('excluded.opening_eval_cp'),
          })),
        )
        .execute()
    }
  }

  /** Stored `piecesReached()` results of `version`; see `lib/endgameGames.ts`. */
  async listGameMaterial(
    version: number,
  ): Promise<{ gameId: string; movesCount: number; reached: Map<string, number> }[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('game_material')
      .selectAll()
      .where('version', '=', version)
      .execute()
    return rows.map((r) => ({
      gameId: r.game_id,
      movesCount: r.moves_count,
      reached: new Map(Object.entries(JSON.parse(r.reached) as Record<string, number>)),
    }))
  }

  async upsertGameMaterial(
    version: number,
    entries: { gameId: string; movesCount: number; reached: Map<string, number> }[],
  ): Promise<void> {
    if (entries.length === 0) return
    const db = await this.ready()
    const rows = entries.map((e) => ({
      game_id: e.gameId,
      moves_count: e.movesCount,
      version,
      reached: JSON.stringify(Object.fromEntries(e.reached)),
    }))
    for (let i = 0; i < rows.length; i += FACTS_CHUNK_SIZE) {
      await db
        .insertInto('game_material')
        .values(rows.slice(i, i + FACTS_CHUNK_SIZE))
        .onConflict((oc) =>
          oc.column('game_id').doUpdateSet((eb) => ({
            moves_count: eb.ref('excluded.moves_count'),
            version: eb.ref('excluded.version'),
            reached: eb.ref('excluded.reached'),
          })),
        )
        .execute()
    }
  }

  async listDrillCards(): Promise<DrillCard[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('drill_cards').selectAll().execute()
    return rows.map(rowToDrillCard)
  }

  async getDrillCard(
    gameId: string,
    sourceType: DrillSourceType,
    ply: number,
  ): Promise<DrillCard | undefined> {
    const db = await this.ready()
    const row = await db
      .selectFrom('drill_cards')
      .selectAll()
      .where('game_id', '=', gameId)
      .where('source_type', '=', sourceType)
      .where('ply', '=', ply)
      .executeTakeFirst()
    return row ? rowToDrillCard(row) : undefined
  }

  /** Insert or replace, keyed by (gameId, sourceType, ply). */
  async upsertDrillCard(card: DrillCard): Promise<void> {
    const db = await this.ready()
    const row = drillCardToRow(card)
    await db
      .insertInto('drill_cards')
      .values(row)
      .onConflict((oc) =>
        oc.columns(['game_id', 'source_type', 'ply']).doUpdateSet({
          due_at: row.due_at,
          interval_days: row.interval_days,
          ease_factor: row.ease_factor,
          repetitions: row.repetitions,
          last_reviewed_at: row.last_reviewed_at,
        }),
      )
      .execute()
  }

  async deleteDrillCards(
    keys: { gameId: string; sourceType: DrillSourceType; ply: number }[],
  ): Promise<void> {
    if (keys.length === 0) return
    const db = await this.ready()
    // One transaction: all or nothing, and one commit instead of one per row.
    await db.transaction().execute(async (trx) => {
      for (const key of keys) {
        await trx
          .deleteFrom('drill_cards')
          .where('game_id', '=', key.gameId)
          .where('source_type', '=', key.sourceType)
          .where('ply', '=', key.ply)
          .execute()
      }
    })
  }

  /** Days ("YYYY-MM-DD", local) with at least one drill answer, for the streak. */
  async listDrillReviewDays(): Promise<string[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('drill_review_days').select('day').execute()
    return rows.map((r) => r.day)
  }

  /** Saves a graded card with its review and streak day. Returns the review's id, or null (nothing
   *  written) when the card is gone. */
  async recordDrillAnswer(
    card: Pick<DrillCard, 'gameId' | 'sourceType' | 'ply'>,
    next: DrillSchedule,
    review: Pick<DrillReview, 'day' | 'previousDay' | 'correct'>,
  ): Promise<number | null> {
    const db = await this.ready()
    return db.transaction().execute(async (trx) => {
      const updated = await updateDrillSchedule(trx, card, next).executeTakeFirst()
      if (Number(updated.numUpdatedRows) === 0) return null
      await trx
        .insertInto('drill_review_days')
        .values({ day: review.day })
        .onConflict((oc) => oc.column('day').doNothing())
        .execute()
      const { id } = await trx
        .insertInto('drill_reviews')
        .values({
          day: review.day,
          previous_day: review.previousDay,
          source_type: card.sourceType,
          correct: review.correct ? 1 : 0,
        })
        .returning('id')
        .executeTakeFirstOrThrow()
      return id
    })
  }

  /** Reverts `recordDrillAnswer()` but for the streak day. False, and nothing changes, unless that
   *  answer is still the card's latest. */
  async undoDrillAnswer(
    card: Pick<DrillCard, 'gameId' | 'sourceType' | 'ply'>,
    undo: DrillUndo,
  ): Promise<boolean> {
    const db = await this.ready()
    return db.transaction().execute(async (trx) => {
      const updated = await updateDrillSchedule(trx, card, undo.previous)
        .where('last_reviewed_at', '=', undo.reviewedAt)
        .executeTakeFirst()
      if (Number(updated.numUpdatedRows) === 0) return false
      await trx.deleteFrom('drill_reviews').where('id', '=', undo.reviewId).execute()
      return true
    })
  }

  /** Graded answers from local day `since` on. */
  async listDrillReviews(since: string): Promise<DrillReview[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('drill_reviews')
      .select(['day', 'previous_day', 'source_type', 'correct'])
      .where('day', '>=', since)
      .execute()
    return rows.map((r) => ({
      day: r.day,
      previousDay: r.previous_day,
      sourceType: r.source_type as DrillSourceType,
      correct: r.correct === 1,
    }))
  }

  /** Oldest solve first. */
  async listSolvedPuzzleIds(): Promise<number[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('puzzle_progress')
      .select('puzzle_id')
      .orderBy('solved_at')
      .execute()
    return rows.map((r) => r.puzzle_id)
  }

  /** Awards `points` on the first solve only; a repeat keeps the original solved_at. */
  async markPuzzleSolved(puzzleId: number, points: number): Promise<PuzzlePointsChange> {
    const db = await this.ready()
    return db.transaction().execute(async (trx) => {
      const now = new Date().toISOString()
      const inserted = await trx
        .insertInto('puzzle_progress')
        .values({ puzzle_id: puzzleId, solved_at: now })
        .onConflict((oc) => oc.column('puzzle_id').doNothing())
        .executeTakeFirst()
      const total = await puzzlePointsTotal(trx)
      if (Number(inserted.numInsertedOrUpdatedRows ?? 0) === 0) return { delta: 0, total }
      return addPuzzlePoints(trx, puzzleId, applyPoints(total, points), total, now)
    })
  }

  async recordPuzzleFail(puzzleId: number): Promise<PuzzlePointsChange> {
    const db = await this.ready()
    return db.transaction().execute(async (trx) => {
      const total = await puzzlePointsTotal(trx)
      const delta = applyPoints(total, -FAIL_POINTS)
      return addPuzzlePoints(trx, puzzleId, delta, total, new Date().toISOString())
    })
  }

  async getPuzzlePoints(): Promise<number> {
    return puzzlePointsTotal(await this.ready())
  }

  async hasPuzzlePointsEntries(): Promise<boolean> {
    const db = await this.ready()
    return (
      (await db.selectFrom('puzzle_points').select('id').limit(1).executeTakeFirst()) !== undefined
    )
  }

  /** The ledger in the order it was written. */
  async listPuzzlePointsEntries(): Promise<PuzzlePointsEntry[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('puzzle_points')
      .select(['delta', 'created_at'])
      .orderBy('id')
      .execute()
    return rows.map((r) => ({ delta: r.delta, createdAt: r.created_at }))
  }

  async addVisionRun(run: VisionRunInput): Promise<void> {
    const db = await this.ready()
    await db.transaction().execute(async (trx) => {
      const { id } = await trx
        .insertInto('vision_runs')
        .values({
          mode: run.mode,
          answer: run.answer,
          side: run.side,
          time_mode: run.timeMode,
          score: run.score,
          mistakes: run.mistakes,
          duration_ms: run.durationMs,
          created_at: new Date().toISOString(),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
      if (run.missedSquares.length === 0) return
      await trx
        .insertInto('vision_misses')
        .values(run.missedSquares.map(({ square, color }) => ({ run_id: id, square, color })))
        .execute()
    })
  }

  async resetVisionRuns(): Promise<void> {
    const db = await this.ready()
    await db.transaction().execute(async (trx) => {
      await trx.deleteFrom('vision_misses').execute()
      await trx.deleteFrom('vision_runs').execute()
    })
  }

  async listVisionMisses(): Promise<VisionMiss[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('vision_misses')
      .innerJoin('vision_runs', 'vision_runs.id', 'vision_misses.run_id')
      .select([
        'vision_runs.mode',
        'vision_runs.answer',
        'vision_misses.square',
        'vision_misses.color',
      ])
      .execute()
    return rows.map((r) => ({
      mode: r.mode as VisionMode,
      answer: r.answer as VisionAnswer,
      square: r.square,
      color: r.color as VisionMiss['color'],
    }))
  }

  /** The last `limit` runs whose misses are squares, newest first; not color, attacks or
   *  forcing mode's, which don't test finding or naming a square. */
  async listRecentMissRuns(limit: number): Promise<VisionMissRun[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom((eb) =>
        eb
          .selectFrom('vision_runs')
          .select(['id', 'answer', 'side', 'score', 'mistakes'])
          .where('mode', 'not in', ['color', 'attacks', 'forcing'])
          .where((w) =>
            w.or([w('answer', '=', 'type'), w('mode', 'not in', VISION_MODES.filter(isGameMode))]),
          )
          .orderBy('id', 'desc')
          .limit(limit)
          .as('runs'),
      )
      .leftJoin('vision_misses', 'vision_misses.run_id', 'runs.id')
      .select([
        'runs.id',
        'runs.answer',
        'runs.side',
        'runs.score',
        'runs.mistakes',
        'vision_misses.square',
        'vision_misses.color',
      ])
      .orderBy('runs.id', 'desc')
      .execute()
    const runs = new Map<number, VisionMissRun>()
    for (const r of rows) {
      const run = runs.get(r.id) ?? {
        answer: r.answer as VisionAnswer,
        side: r.side as VisionSide,
        prompts: r.score + r.mistakes,
        misses: [],
      }
      runs.set(r.id, run)
      if (r.square !== null) {
        run.misses.push({ square: r.square, color: r.color as VisionMiss['color'] })
      }
    }
    return [...runs.values()]
  }

  /** Oldest first. */
  async listVisionRuns(): Promise<VisionRun[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('vision_runs').selectAll().orderBy('id').execute()
    return rows.map((r) => ({
      id: r.id,
      mode: r.mode as VisionMode,
      answer: r.answer as VisionAnswer,
      side: r.side as VisionSide,
      timeMode: r.time_mode as VisionTimeMode,
      score: r.score,
      mistakes: r.mistakes,
      durationMs: r.duration_ms,
      createdAt: r.created_at,
    }))
  }

  async addSymbolRun(run: SymbolRunInput): Promise<void> {
    const db = await this.ready()
    await db.transaction().execute(async (trx) => {
      const { id } = await trx
        .insertInto('symbol_runs')
        .values({
          mode: run.mode,
          format: run.format,
          set_size: run.setSize,
          score: run.score,
          answered: run.answered,
          correct: run.correct,
          created_at: new Date().toISOString(),
        })
        .returning('id')
        .executeTakeFirstOrThrow()
      if (run.answers.length === 0) return
      await trx
        .insertInto('symbol_answers')
        .values(
          run.answers.map(({ asked, given }) => ({ run_id: id, mode: run.mode, asked, given })),
        )
        .execute()
    })
  }

  /** Oldest first. */
  async listSymbolRuns(): Promise<SymbolRun[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('symbol_runs').selectAll().orderBy('id').execute()
    return rows.map((r) => ({
      id: r.id,
      mode: r.mode as SymbolMode,
      format: r.format as SymbolFormat,
      setSize: r.set_size,
      score: r.score,
      answered: r.answered,
      correct: r.correct,
      createdAt: r.created_at,
    }))
  }

  async resetSymbolRuns(): Promise<void> {
    const db = await this.ready()
    await db.transaction().execute(async (trx) => {
      await trx.deleteFrom('symbol_answers').execute()
      await trx.deleteFrom('symbol_runs').execute()
    })
  }

  async listSymbolAnswers(): Promise<SymbolAnswerRow[]> {
    const db = await this.ready()
    const rows = await db.selectFrom('symbol_answers').select(['mode', 'asked', 'given']).execute()
    return rows.map((r) => ({
      mode: r.mode as SymbolMode,
      asked: r.asked as SymbolAnswer,
      given: r.given as SymbolAnswer,
    }))
  }

  async listLessonProgress(): Promise<Record<string, LessonProgress>> {
    const db = await this.ready()
    const rows = await db.selectFrom('lesson_progress').selectAll().execute()
    return Object.fromEntries(
      rows.map((r) => [
        r.slug,
        {
          quizCompleted: r.quiz_completed_at !== null,
          playWon: r.play_won_at !== null ? { elo: r.play_best_elo } : null,
        },
      ]),
    )
  }

  /** Keeps the first completion's time. */
  async markLessonQuizCompleted(slug: string): Promise<void> {
    const db = await this.ready()
    await db
      .insertInto('lesson_progress')
      .values({ slug, quiz_completed_at: new Date().toISOString() })
      .onConflict((oc) =>
        oc.column('slug').doUpdateSet({
          quiz_completed_at: sql`coalesce(quiz_completed_at, excluded.quiz_completed_at)`,
        }),
      )
      .execute()
  }

  /** Keeps the strongest win: full strength (`elo` null) beats any Elo. */
  async recordLessonPlayWin(slug: string, elo: number | null): Promise<void> {
    const db = await this.ready()
    const existing = await db
      .selectFrom('lesson_progress')
      .select(['play_won_at', 'play_best_elo'])
      .where('slug', '=', slug)
      .executeTakeFirst()
    if (existing?.play_won_at) {
      const best = existing.play_best_elo
      if (best === null || (elo !== null && elo <= best)) return
    }
    const now = new Date().toISOString()
    await db
      .insertInto('lesson_progress')
      .values({ slug, play_won_at: now, play_best_elo: elo })
      .onConflict((oc) => oc.column('slug').doUpdateSet({ play_won_at: now, play_best_elo: elo }))
      .execute()
  }

  /** Oldest reveal first. */
  async listRevealedPuzzleIds(): Promise<number[]> {
    const db = await this.ready()
    const rows = await db
      .selectFrom('puzzle_reveals')
      .select('puzzle_id')
      .orderBy('revealed_at')
      .execute()
    return rows.map((r) => r.puzzle_id)
  }

  /** No-op if already revealed, so a puzzle keeps its place in the retry queue. */
  async markPuzzleRevealed(puzzleId: number): Promise<void> {
    const db = await this.ready()
    await db
      .insertInto('puzzle_reveals')
      .values({ puzzle_id: puzzleId, revealed_at: new Date().toISOString() })
      .onConflict((oc) => oc.column('puzzle_id').doNothing())
      .execute()
  }

  /** Clears solves, reveals and points, so a re-solve can't pay out twice. */
  async resetPuzzleProgress(): Promise<void> {
    const db = await this.ready()
    await db.transaction().execute(async (trx) => {
      await trx.deleteFrom('puzzle_progress').execute()
      await trx.deleteFrom('puzzle_reveals').execute()
      await trx.deleteFrom('puzzle_points').execute()
    })
  }

  /** A consistent snapshot of the whole database. */
  async exportBackup(): Promise<Uint8Array<ArrayBuffer>> {
    const db = await this.ready()
    const file = path.join(os.tmpdir(), `blitzr-backup-${randomUUID()}.db`)
    const remote = libsqlConfig(db)
    try {
      // VACUUM INTO writes a consistent copy that includes the WAL; libSQL refuses it.
      if (remote) await copyLibsqlDatabase(remote, file)
      else await sql`VACUUM INTO ${file}`.execute(db)
      return new Uint8Array(await fs.readFile(file))
    } finally {
      await fs.rm(file, { force: true })
    }
  }
}
