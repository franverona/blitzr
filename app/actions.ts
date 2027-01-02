'use server'

import fs from 'node:fs/promises'
import { basename } from 'node:path'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { revalidatePath } from 'next/cache'
import { cache } from 'react'
import { buildAccuracyTrend, recentAccuracy } from '@/lib/accuracyTrend'
import { buildBlunderStats, type BlunderFactsMemo } from '@/lib/blunders'
import { buildCastlingStats } from '@/lib/castling'
import { ChesscomApiError } from '@/lib/chesscom/client'
import { isValidSetting, type SettingKey } from '@/lib/settings'
import { getSettings, SETTING_PREFIX } from '@/lib/settingsServer'
import { logSlow } from '@/lib/timing'
import { avatarAccount, fetchAccountAvatar, fetchGameAvatar } from '@/lib/gameAvatars'
import { LichessApiError } from '@/lib/lichess/client'
import { endOfDaySeconds, formatDate, startOfDaySeconds } from '@/lib/dates'
import {
  ACCOUNT_SYNC_MONTHS,
  detectAccountChange,
  isEarlierSyncFrom,
  lookupAccount,
  SYNC_RANGES,
  syncFromForRange,
  syncFromMonths,
  type AccountChangeKind,
  type AccountChangePlan,
  type AccountChangePreview,
  type AccountSettingsRow,
  type OnboardingChoice,
  type OnboardingExisting,
  type SyncRange,
} from '@/lib/accounts'
import { fetchPlayer } from '@/lib/chesscom/client'
import { hasAnyUsername, readSiteAccount, siteUsername, type SiteAccount } from '@/lib/config'
import {
  isLaterStep,
  isStoredOnboardingStep,
  ONBOARDING_STEP_KEY,
  type StoredOnboardingStep,
} from '@/lib/onboarding'
import { getRepository } from '@/lib/db'
import { getLocale } from '@/lib/i18n/locale'
import { getStrings } from '@/lib/i18n/strings'
import type { ListGamesParams, OnboardingAccountChange } from '@/lib/db/sqlite/repository'
import {
  buildDrillPrompt,
  drillRecall,
  buildRetryPrompts,
  dueDrillCards,
  findDeviationCandidates,
  reconcileDrillDeck,
  recallSince,
  scheduleReview,
  selectSessionCards,
} from '@/lib/drill'
import type { DrillCandidate } from '@/lib/drill'
import {
  isSummaryFresh,
  summarizeAnalysis,
  summaryAccuracy,
  summaryDrillCandidates,
  type AnalysisSummary,
} from '@/lib/analysisSummary'
import { explainBlunder } from '@/lib/blunderLoss'
import { isBotElo, type BotElo } from '@/lib/botStrength'
import {
  findDuplicateGame,
  parseManualGame,
  pgnSite,
  splitPgnGames,
  type ManualGameSide,
} from '@/lib/manualGame'
import { summarizeMoveQuality } from '@/lib/moveQuality'
import { listInboxFiles } from '@/lib/pgnInbox'
import { buildOpeningFamilies, openingFamilyLabel, openingFamilyLabels } from '@/lib/openings'
import { nextPuzzle } from '@/lib/mateProblems'
import { allMateProblems, getMateProblem } from '@/lib/puzzleSet'
import {
  cumulativePointsByDay,
  solvePoints,
  type PuzzlePointsChange,
  type PuzzlePointsDay,
} from '@/lib/puzzlePoints'
import { OPENING_LESSONS, countGamesReachingLine, getOpeningLesson } from '@/lib/openingTheory'
import { ENDGAME_LESSONS, getEndgameLesson } from '@/lib/endgameTheory'
import {
  findGamesReachingMaterial,
  materialMemoKey,
  mayReachMaterial,
  piecesReached,
  PIECES_REACHED_VERSION,
} from '@/lib/endgameGames'
import { POSITION_LESSONS, getPositionLesson } from '@/lib/positionTheory'
import {
  buildPositions,
  isStandardChess,
  START_FEN,
  startsFromStandardPosition,
} from '@/lib/positions'
import { plyLabel } from '@/lib/san'
import { PracticeGameError, buildPracticeGame, practiceStart } from '@/lib/practiceGame'
import {
  findRepertoireGaps,
  lineGameCounts,
  lineToRepertoireNodes,
  repertoireLines,
} from '@/lib/repertoire'
import { repertoirePgn } from '@/lib/repertoirePgn'
import { isArchiveKey, isSyncStale, listPendingArchives, syncArchive } from '@/lib/sync'
import { findThrownWins } from '@/lib/thrownWins'
import {
  drillStreak,
  drillWeek,
  gameReview,
  localDay,
  lossReasons,
  timeTroubleLosses,
  recentResults,
  scoreByRatingGap,
  scoreAfterLoss,
  repertoireDeviations,
  isLessonDone,
  suggestEndgameLesson,
  suggestLesson,
} from '@/lib/today'
import {
  isValidAnalysis,
  replayBestMoves,
  isValidDrillAnswer,
  GAME_NOTE_MAX_LENGTH,
  isValidDrillUndo,
  isValidGameNote,
  isValidManualGame,
  isValidPgnBatch,
  isValidPracticePayload,
  normalizeRepertoireNode,
  isValidVisionRun,
  isValidSymbolRun,
  isGameSite,
} from '@/lib/validate'
import {
  SYMBOL_MAX_BATCH,
  SYMBOL_MODES,
  chooseSymbolQuestions,
  toSymbolSource,
  type SymbolQuestion,
  type SymbolSource,
} from '@/lib/symbols'
import {
  buildSymbolConfusion,
  buildSymbolStats,
  symbolSummary,
  type SymbolCategoryStats,
  type SymbolConfusion,
  type SymbolSummary,
} from '@/lib/symbolStats'
import { VISION_MODES, chooseVisionLine, sidesFor, type VisionGameLine } from '@/lib/vision'
import { chooseForcingPrompts, type ForcingPrompt } from '@/lib/visionForcing'
import {
  buildMissedSquares,
  buildVisionStats,
  visionSummary,
  type MissedSquareStats,
  type VisionCategoryStats,
  type VisionSummary,
} from '@/lib/visionStats'
import { WEAK_RUNS_READ, buildWeakSquares, type WeakSquares } from '@/lib/visionWeak'
import type {
  ArchiveSyncStatus,
  BlunderStats,
  DrillPrompt,
  DrillRecall,
  DrillSourceType,
  DrillUndo,
  Game,
  GameSite,
  GameAccuracy,
  AccountRatings,
  GameDataCounts,
  GameAnalysis,
  LessonEndgameGames,
  LessonGameStats,
  LessonProgress,
  MyColor,
  MyResult,
  OpeningFamily,
  PositionEval,
  RepertoireColor,
  RepertoireGap,
  RepertoireNode,
  UnanalyzedGame,
  SymbolMode,
  VisionMode,
  VisionSide,
} from '@/lib/types'

// Full-table reads, memoized per request since one page can call several
// actions that need them.
const cachedListAllGames = cache(() => getRepository().listAllGames())
const cachedListAllGameAnalyses = cache(() => getRepository().listAllGameAnalyses())
const cachedAnalysisHeads = cache(() => getRepository().listAnalysisHeads())

// Sync keeps every variant: engine features need standard rules, opening
// features also need the standard starting position. Stats skip "not me" games.
const cachedStandardGames = cache(async () => (await cachedListAllGames()).filter(isStandardChess))
const cachedMyStandardGames = cache(async () =>
  (await cachedStandardGames()).filter((g) => g.isMine),
)
// From every own game, so /blunders' date range, Today's week and /drill?opening= name alike.
const cachedFamilyLabels = cache(async () => openingFamilyLabels(await cachedMyStandardGames()))
const cachedStandardStartGames = cache(async () =>
  (await cachedListAllGames()).filter((g) => g.isMine && startsFromStandardPosition(g)),
)

const SUMMARY_FILL_CHUNK_SIZE = 100

/**
 * Each analyzed standard game's `AnalysisSummary`, so lists never download every `evals`
 * (#568). Stored ones still matching their analysis are used; the rest are computed from just
 * their analyses and stored, a storage error only logging.
 */
const cachedAnalysisSummaries = cache(async (): Promise<Map<string, AnalysisSummary>> => {
  const repo = getRepository()
  const [games, heads, stored] = await Promise.all([
    cachedStandardGames(),
    cachedAnalysisHeads(),
    repo.listAnalysisSummaries(),
  ])
  const analyzedAt = new Map(heads.map((h) => [h.gameId, h.analyzedAt]))
  const storedById = new Map(stored.map((summary) => [summary.gameId, summary]))
  const summaries = new Map<string, AnalysisSummary>()
  const stale = new Map<string, Game>()
  for (const game of games) {
    const at = analyzedAt.get(game.id)
    if (at === undefined || !game.movesSan) continue
    const summary = storedById.get(game.id)
    if (summary && isSummaryFresh(summary, game, at)) summaries.set(game.id, summary)
    else stale.set(game.id, game)
  }
  // Stored per chunk, so a cold fill cut short by a timeout keeps what it did.
  const staleIds = [...stale.keys()]
  for (let i = 0; i < staleIds.length; i += SUMMARY_FILL_CHUNK_SIZE) {
    const analyses = await repo.getGameAnalyses(staleIds.slice(i, i + SUMMARY_FILL_CHUNK_SIZE))
    const computed = analyses.map((analysis) =>
      summarizeAnalysis(stale.get(analysis.gameId)!, analysis),
    )
    for (const summary of computed) summaries.set(summary.gameId, summary)
    await repo.upsertAnalysisSummaries(computed).catch((err) => console.error(err))
  }
  return summaries
})

/** `gameIds`' analyses by game id; only these games' `evals` are read. */
async function analysesByGameIdOf(gameIds: string[]): Promise<Map<string, GameAnalysis>> {
  const analyses = await getRepository().getGameAnalyses(gameIds)
  return new Map(analyses.map((a) => [a.gameId, a]))
}

// A malformed or repeated `?from=`/`?to=` is ignored rather than filtering out every game.
function dayBound(value: unknown, toSeconds: (date: string) => number): number | undefined {
  const seconds = typeof value === 'string' && value ? toSeconds(value) : NaN
  return Number.isFinite(seconds) ? seconds : undefined
}

function filterByDateRange(games: Game[], filters?: { from?: string; to?: string }): Game[] {
  const fromSeconds = dayBound(filters?.from, startOfDaySeconds)
  const toSeconds = dayBound(filters?.to, endOfDaySeconds)
  if (fromSeconds === undefined && toSeconds === undefined) return games
  return games.filter(
    (g) =>
      (fromSeconds === undefined || g.endTime >= fromSeconds) &&
      (toSeconds === undefined || g.endTime <= toSeconds),
  )
}

export async function listGames(
  params: ListGamesParams = {},
): Promise<{ games: Game[]; total: number }> {
  return getRepository().listGames(params)
}

export async function listGameIds(params: ListGamesParams = {}): Promise<string[]> {
  return getRepository().listGameIds(params)
}

/** The sites the user's games come from, for the games list's site filter. */
export async function getGameSites(): Promise<GameSite[]> {
  return [...new Set((await cachedListAllGames()).map((g) => g.site))]
}

/** The time classes the user's games have, most played first, for the games list's filter. */
export async function getGameTimeClasses(): Promise<string[]> {
  const counts = new Map<string, number>()
  for (const g of await cachedListAllGames())
    counts.set(g.timeClass, (counts.get(g.timeClass) ?? 0) + 1)
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!)
}

export async function getGame(id: string): Promise<Game | undefined> {
  return getRepository().getGame(id)
}

export async function listOpenings(): Promise<OpeningFamily[]> {
  const [games, accuracyByGameId, summaries] = await Promise.all([
    cachedStandardStartGames(),
    getGameAccuracyById(),
    cachedAnalysisSummaries(),
  ])
  const openingEvalByGameId: Record<string, number> = {}
  for (const { gameId, openingEvalCp } of summaries.values())
    if (openingEvalCp !== null) openingEvalByGameId[gameId] = openingEvalCp
  return buildOpeningFamilies(games, accuracyByGameId, openingEvalByGameId)
}

export async function getLessonGameStats(moves: string[]): Promise<LessonGameStats> {
  const games = await cachedStandardStartGames()
  return countGamesReachingLine(games, moves)
}

// Each game's `piecesReached()`. Games are insert-only (a refreshed Lichess game changes its key),
// so entries stay valid for the server's lifetime. Seeded from `game_material`, where new entries
// are stored too, so a new server instance doesn't replay every game (#568).
const endgameGamesMemo = new Map<string, Map<string, number>>()
let endgameGamesMemoSeeded: Promise<void> | null = null

const MATERIAL_FILL_CHUNK_SIZE = 100

/** Runs `compute` over `endgameGamesMemo`, seeded once per server from storage. First replays
 *  the `games` that could reach any of `fens`' pieces and aren't in it yet, storing each chunk as
 *  it goes, so a cold fill cut short by a timeout keeps what it did. A storage error only logs:
 *  the memo works without it. */
async function withEndgameGamesMemo<T>(
  games: Game[],
  fens: string[],
  compute: (memo: Map<string, Map<string, number>>) => T,
): Promise<T> {
  const repo = getRepository()
  endgameGamesMemoSeeded ??= repo
    .listGameMaterial(PIECES_REACHED_VERSION)
    .then((rows) => {
      for (const row of rows) endgameGamesMemo.set(`${row.gameId}:${row.movesCount}`, row.reached)
    })
    .catch((err) => {
      console.error(err)
      endgameGamesMemoSeeded = null
    })
  await endgameGamesMemoSeeded
  const missing = games.filter(
    (game) =>
      !endgameGamesMemo.has(materialMemoKey(game)) &&
      fens.some((fen) => mayReachMaterial(game, fen)),
  )
  for (let i = 0; i < missing.length; i += MATERIAL_FILL_CHUNK_SIZE) {
    const rows = missing.slice(i, i + MATERIAL_FILL_CHUNK_SIZE).map((game) => {
      const reached = piecesReached(game)
      endgameGamesMemo.set(materialMemoKey(game), reached)
      return { gameId: game.id, movesCount: game.movesSan!.length, reached }
    })
    await repo.upsertGameMaterial(PIECES_REACHED_VERSION, rows).catch((err) => console.error(err))
  }
  return compute(endgameGamesMemo)
}

// Each game's blunder reasons, phases and positions, keyed by its analysis; see BlunderFactsMemo.
const blunderFactsMemo: BlunderFactsMemo = new Map()

/** Own games that reached an endgame or position lesson's pieces; null for any other slug. */
export async function getLessonEndgameGames(slug: string): Promise<LessonEndgameGames | null> {
  const lesson =
    typeof slug === 'string' ? (getEndgameLesson(slug) ?? getPositionLesson(slug)) : undefined
  if (!lesson) return null
  const games = await cachedMyStandardGames()
  return withEndgameGamesMemo(games, [lesson.initialFen], (memo) =>
    findGamesReachingMaterial(games, lesson.initialFen, memo),
  )
}

export async function getBlunderStats(filters?: {
  from?: string
  to?: string
}): Promise<BlunderStats> {
  const [allGames, accuracyById, familyLabels] = await Promise.all([
    cachedMyStandardGames(),
    getGameAccuracyById(),
    cachedFamilyLabels(),
  ])
  const games = filterByDateRange(allGames, filters)
  // A range reads only its games' analyses; all time reads them all in one query.
  const analysesByGameId =
    games.length < allGames.length
      ? await analysesByGameIdOf(games.map((g) => g.id))
      : new Map((await cachedListAllGameAnalyses()).map((a) => [a.gameId, a]))
  return {
    ...buildBlunderStats(games, analysesByGameId, undefined, familyLabels, blunderFactsMemo),
    trend: buildAccuracyTrend(games, accuracyById),
    thrownWins: findThrownWins(games, analysesByGameId),
    castling: buildCastlingStats(games),
  }
}

export async function getArchiveSyncStatus(): Promise<ArchiveSyncStatus[]> {
  return getRepository().getArchiveSyncStatus()
}

type ActionResult = { ok: true } | { ok: false; error: string }

type SyncError = { ok: false; error: string }

async function syncError(err: unknown): Promise<SyncError> {
  console.error(err)
  const s = getStrings()
  if (err instanceof ChesscomApiError && err.status === 429) {
    return { ok: false, error: s.sync.rateLimited }
  }
  if (err instanceof ChesscomApiError && err.status === 404) {
    return { ok: false, error: s.sync.userNotFound((await siteUsername('chesscom')) ?? '') }
  }
  if (err instanceof LichessApiError && err.status === 429) {
    return { ok: false, error: s.sync.lichessRateLimited }
  }
  if (err instanceof LichessApiError && err.status === 404) {
    return { ok: false, error: s.sync.lichessUserNotFound((await siteUsername('lichess')) ?? '') }
  }
  return { ok: false, error: s.sync.failed }
}

/** Step 1 of a sync; the client then calls syncArchiveMonth() per month to
 *  show progress. Errors are returned, not thrown, as in addManualGame(). */
export async function listArchivesToSync(): Promise<
  // `error`: the site that failed to list, while the other's months still sync.
  { ok: true; archives: string[]; error?: string } | SyncError
> {
  if (!(await hasAnyUsername())) return { ok: false, error: getStrings().setup.message }
  try {
    const { archives, error } = await listPendingArchives()
    return { ok: true, archives, ...(error ? { error: (await syncError(error)).error } : {}) }
  } catch (err) {
    return syncError(err)
  }
}

export async function syncArchiveMonth(
  archiveYm: string,
): Promise<{ ok: true; gamesUpserted: number } | SyncError> {
  if (!isArchiveKey(archiveYm)) return { ok: false, error: getStrings().sync.failed }
  try {
    const gamesUpserted = await syncArchive(archiveYm)
    // Per month, so a first sync fills the list as it goes. Only with new games: revalidating
    // re-renders the open page, slow on /today and /drill.
    if (gamesUpserted > 0) {
      revalidatePath('/games')
      revalidatePath('/openings')
      revalidatePath('/today')
    }
    return { ok: true, gamesUpserted }
  } catch (err) {
    return syncError(err)
  }
}

const GAME_SITES = ['chesscom', 'lichess'] as const

export async function getAccountSettings(): Promise<AccountSettingsRow[]> {
  return Promise.all(
    GAME_SITES.map(async (site) => {
      const account = await readSiteAccount(site)
      return {
        site,
        username: account?.username ?? null,
        syncFrom: account?.syncFrom ?? null,
      }
    }),
  )
}

type AccountChangeStep =
  | { ok: false; error: string }
  | {
      ok: true
      preview: AccountChangePreview
      old: ReplacedAccount | null
      playerId: number | null
    }

type ReplacedAccount = { username: string; playerId: number | null }

/** The account a change on `site` replaces: the stored one, or the name in the site's synced
 *  games when they were synced before accounts were stored. */
async function accountBeingReplaced(
  site: GameSite,
  current: SiteAccount | undefined,
): Promise<ReplacedAccount | null> {
  if (current) return { username: current.username, playerId: current.playerId }
  const legacyUsername = await getRepository().latestSyncedUsername(site)
  return legacyUsername ? { username: legacyUsername, playerId: null } : null
}

/** Whether `found` is `old` renamed; `add` when there's nothing to replace. */
async function classifyChange(
  site: GameSite,
  old: ReplacedAccount | null,
  found: { username: string; playerId: number | null },
): Promise<'add' | AccountChangeKind> {
  if (!old) return 'add'
  let oldPlayerId = old.playerId
  // Renamed accounts may no longer answer under the old name: then it's the user's call.
  if (site === 'chesscom' && oldPlayerId === null) {
    oldPlayerId = await fetchPlayer(old.username)
      .then((p) => p?.playerId ?? null)
      .catch(() => null)
  }
  return detectAccountChange(site, { username: old.username, playerId: oldPlayerId }, found)
}

/** Shared by the preview and the change itself, which never trusts the preview. */
async function planAccountChange(site: unknown, name: unknown): Promise<AccountChangeStep> {
  const s = getStrings().settings.accounts
  if (!isGameSite(site) || (name !== null && typeof name !== 'string')) {
    return { ok: false, error: s.failed }
  }
  const repo = getRepository()
  const current = await readSiteAccount(site)
  const old = await accountBeingReplaced(site, current)
  const [deletes, manual] = await Promise.all([
    repo.countSiteSyncedGameData(site),
    repo.countManualGameData([site]),
  ])

  if (name === null) {
    if (!current) return { ok: false, error: s.failed }
    if (!(await readSiteAccount(site === 'chesscom' ? 'lichess' : 'chesscom'))) {
      return { ok: false, error: s.lastSite }
    }
    return {
      ok: true,
      preview: { kind: 'remove', username: null, deletes, manualGames: manual.games },
      old,
      playerId: null,
    }
  }

  const found = await lookupAccount(site, name)
  if (!found.ok) return { ok: false, error: lookupError(found.reason, name) }
  return {
    ok: true,
    preview: {
      kind: await classifyChange(site, old, found),
      username: found.username,
      deletes,
      manualGames: manual.games,
    },
    old,
    playerId: found.playerId,
  }
}

/** Checks a new name (or a removal, `name` null) and says what changing to it would do. */
export async function previewAccountChange(
  site: GameSite,
  name: string | null,
): Promise<{ ok: true; preview: AccountChangePreview } | { ok: false; error: string }> {
  const step = await planAccountChange(site, name)
  return step.ok ? { ok: true, preview: step.preview } : step
}

/**
 * Adds, changes or removes a site's account. The same account renamed keeps its games; any other
 * change deletes the site's synced games (after a backup) and syncs the new one from six months
 * back. `seen` is the plan the user confirmed: a lookup that now answers otherwise refuses, rather
 * than delete games the preview said were kept. `confirmedSame` only counts for `unknown`. The
 * client syncs once this returns, and blocks it while a sync or bulk analysis runs.
 */
export async function applyAccountChange(
  site: GameSite,
  name: string | null,
  seen: AccountChangePlan,
  confirmedSame = false,
): Promise<ActionResult> {
  const s = getStrings().settings.accounts
  if (!isGameSite(site)) return { ok: false, error: s.failed }
  const step = await planAccountChange(site, name)
  if (!step.ok) return step
  const { preview, old } = step
  if (preview.kind !== seen) return { ok: false, error: s.planChanged }
  const kind =
    preview.kind === 'unknown' ? (confirmedSame === true ? 'same' : 'different') : preview.kind
  const repo = getRepository()
  const now = new Date()
  try {
    if (kind === 'same' && old && preview.username) {
      const stored = await repo.getAccount(site)
      await repo.renameSiteAccount(site, old.username, {
        site: site,
        username: preview.username,
        playerId: step.playerId ?? old.playerId,
        // A site synced before accounts were stored has its whole history already.
        syncFrom: stored?.syncFrom ?? null,
        addedAt: stored?.addedAt ?? now.toISOString(),
      })
    } else {
      if (preview.deletes.games > 0) await repo.backup('pre-account-change')
      await repo.replaceSiteAccount(
        site,
        kind === 'remove' || !preview.username
          ? null
          : {
              site: site,
              username: preview.username,
              playerId: step.playerId,
              syncFrom: syncFromMonths(now, ACCOUNT_SYNC_MONTHS),
              addedAt: now.toISOString(),
            },
      )
    }
  } catch (err) {
    console.error(err)
    return { ok: false, error: s.failed }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** "Sync older games": moves `sync_from` back, never forward (that would mean deleting games). */
export async function extendSyncFrom(site: GameSite, range: SyncRange): Promise<ActionResult> {
  const error = getStrings().settings.accounts.syncOlderFailed
  if (!isGameSite(site) || typeof range !== 'string' || !Object.hasOwn(SYNC_RANGES, range)) {
    return { ok: false, error }
  }
  const repo = getRepository()
  const stored = await repo.getAccount(site)
  if (!stored) return { ok: false, error }
  const syncFrom = syncFromForRange(range, new Date())
  if (!isEarlierSyncFrom(stored.syncFrom, syncFrom)) return { ok: false, error }
  await repo.saveAccount({ ...stored, syncFrom })
  revalidatePath('/settings')
  return { ok: true }
}

function manualGameSites(sites: unknown): GameSite[] | null {
  return Array.isArray(sites) && sites.length > 0 && sites.every(isGameSite)
    ? [...new Set(sites)]
    : null
}

export async function previewManualGamesRemoval(
  sites: GameSite[],
): Promise<{ ok: true; deletes: GameDataCounts } | { ok: false; error: string }> {
  const valid = manualGameSites(sites)
  if (!valid) return { ok: false, error: getStrings().settings.removeManual.failed }
  return { ok: true, deletes: await getRepository().countManualGameData(valid) }
}

/** Pasted games (the PGN inbox's too) of `sites`, after a backup; theirs cascade with them. */
export async function removeManualGames(sites: GameSite[]): Promise<ActionResult> {
  const failed = { ok: false as const, error: getStrings().settings.removeManual.failed }
  const valid = manualGameSites(sites)
  if (!valid) return failed
  const repo = getRepository()
  try {
    if ((await repo.countManualGameData(valid)).games > 0) await repo.backup('pre-account-change')
    await repo.deleteManualGames(valid)
  } catch (err) {
    console.error(err)
    return failed
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Uncached: onboarding's actions must see an account saved earlier in the same session. */
async function anyAccountSet(): Promise<boolean> {
  const accounts = await Promise.all(GAME_SITES.map((site) => readSiteAccount(site)))
  return accounts.some(Boolean)
}

function lookupError(reason: 'invalid' | 'notFound' | 'network', name: string): string {
  const s = getStrings().settings.accounts
  return { invalid: s.invalidUsername, notFound: s.notFound(name.trim()), network: s.lookupFailed }[
    reason
  ]
}

/** What onboarding's account on `site` would do to games an earlier account synced there. Only
 *  for a site with no account set, as onboarding runs only then. */
async function planOnboardingAccount(
  site: GameSite,
  found: { username: string; playerId: number | null },
): Promise<{ old: ReplacedAccount | null; kind: 'add' | AccountChangeKind }> {
  const old = await accountBeingReplaced(site, undefined)
  return { old, kind: await classifyChange(site, old, found) }
}

/** Onboarding's as-you-type check: the account as the site names it, with what shows it's yours,
 *  and what happens to games an earlier account synced on the site. */
export async function checkOnboardingAccount(
  site: GameSite,
  name: string,
): Promise<
  | {
      ok: true
      username: string
      avatarUrl: string | null
      ratings: AccountRatings
      existing: OnboardingExisting | null
    }
  | { ok: false; error: string }
> {
  const s = getStrings().onboarding
  if (!isGameSite(site) || typeof name !== 'string') return { ok: false, error: s.failed }
  if (await anyAccountSet()) return { ok: false, error: s.alreadySet }
  const found = await lookupAccount(site, name)
  if (!found.ok) return { ok: false, error: lookupError(found.reason, name) }
  const { old, kind } = await planOnboardingAccount(site, found)
  const existing =
    old && kind !== 'add'
      ? {
          username: old.username,
          games: (await getRepository().countSiteSyncedGameData(site)).games,
          kind,
        }
      : null
  return {
    ok: true,
    username: found.username,
    avatarUrl: found.avatarUrl,
    ratings: found.ratings,
    existing,
  }
}

/**
 * Onboarding's accounts, all saved or none, each syncing six months back. Refused once any site has
 * a username (env or database): this is a plain POST endpoint, and every later change goes through
 * Settings → Accounts, with its counts, backup and cleanup. A site whose games an earlier account
 * synced keeps them only for that account renamed, as a change in Settings would; any plan that
 * differs from the one the check showed (`seen`) refuses.
 */
export async function saveOnboardingAccounts(
  choices: Partial<Record<GameSite, OnboardingChoice>>,
): Promise<ActionResult> {
  const s = getStrings().onboarding
  if (typeof choices !== 'object' || choices === null) return { ok: false, error: s.failed }
  const entries = GAME_SITES.flatMap((site) => {
    const choice: unknown = choices[site]
    if (typeof choice !== 'object' || choice === null) return []
    const { name, seen, same } = choice as Record<string, unknown>
    return typeof name === 'string' && name.trim()
      ? [{ site, name, seen, same: same === true }]
      : []
  })
  if (entries.length === 0) return { ok: false, error: s.needOne }
  if (await anyAccountSet()) return { ok: false, error: s.alreadySet }
  const now = new Date()
  const repo = getRepository()
  const changes: OnboardingAccountChange[] = []
  for (const { site, name, seen, same } of entries) {
    const siteError = (error: string) => ({
      ok: false as const,
      error: `${getStrings().common.site[site]}: ${error}`,
    })
    const found = await lookupAccount(site, name)
    if (!found.ok) return siteError(lookupError(found.reason, name))
    const { old, kind } = await planOnboardingAccount(site, found)
    if (kind !== seen) return siteError(getStrings().settings.accounts.planChanged)
    const keep = kind === 'same' || (kind === 'unknown' && same)
    changes.push({
      account: {
        site,
        username: found.username,
        playerId: found.playerId,
        // Kept games were synced before accounts were stored, over the whole history.
        syncFrom: keep ? null : syncFromMonths(now, ACCOUNT_SYNC_MONTHS),
        addedAt: now.toISOString(),
      },
      previous: old ? { username: old.username, keep } : null,
    })
  }
  try {
    for (const { account, previous } of changes) {
      if (previous && !previous.keep && (await repo.countSiteSyncedGameData(account.site)).games) {
        await repo.backup('pre-account-change')
        break
      }
    }
    const saved = await repo.saveOnboardingAccounts(changes, {
      key: ONBOARDING_STEP_KEY,
      value: 'preferences',
    })
    if (!saved) return { ok: false, error: s.alreadySet }
  } catch (err) {
    console.error(err)
    return { ok: false, error: s.failed }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Remembers how far onboarding got, so leaving resumes there. Only forward, and only while it's
 *  unfinished; `done` shows the app. */
export async function setOnboardingStep(step: StoredOnboardingStep): Promise<void> {
  if (!isStoredOnboardingStep(step)) return
  const repo = getRepository()
  const current = await repo.getAppState(ONBOARDING_STEP_KEY)
  if (!isStoredOnboardingStep(current) || !isLaterStep(current, step)) return
  await repo.setAppState(ONBOARDING_STEP_KEY, step)
  if (step === 'done') revalidatePath('/', 'layout')
}

/** Saves one setting for every device; `value` is in its stored form (`lib/settings.ts`). */
export async function saveSetting(
  key: SettingKey,
  value: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const error = getStrings().settings.saveFailed
  if (!isValidSetting(key, value)) return { ok: false, error }
  try {
    await getRepository().setAppState(SETTING_PREFIX + key, value)
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
  return { ok: true }
}

/** Gets a fresh id, so a later sync can never overwrite it. */
export async function addManualGame(
  pgn: string,
  side: ManualGameSide = 'auto',
): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  // Returned, not thrown: Next hides thrown Server Action messages in
  // production, and the dialog needs parseManualGame()'s reason.
  if (!isValidManualGame(pgn, side))
    return { ok: false, error: getStrings().manualGame.badMovetext }
  // Only 'auto' needs the username (the one for the PGN's site); an explicit side works without one.
  // A PGN from neither site is matched against whichever username is set.
  const site = pgnSite(pgn)
  const username = site
    ? await siteUsername(site)
    : ((await siteUsername('chesscom')) ?? (await siteUsername('lichess')))
  if (side === 'auto' && !username) {
    const s = getStrings().sync
    const error =
      site === 'lichess'
        ? s.noLichessUsername
        : site === 'chesscom'
          ? s.noUsername
          : s.noAnyUsername
    return { ok: false, error }
  }
  let game: Game
  try {
    game = parseManualGame(pgn, side === 'auto' ? (username ?? '') : '', side)
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '' }
  }
  if (!isStandardChess(game)) return { ok: false, error: getStrings().manualGame.variant }
  if (findDuplicateGame(game, await cachedListAllGames())) {
    return { ok: false, error: getStrings().manualGame.duplicate }
  }
  await getRepository().upsertGames([game])
  revalidatePath('/games')
  return { ok: true, gameId: game.id }
}

/**
 * Imports `BLITZR_PGN_INBOX`'s Chess.com exports (games the API leaves out, like Coach ones) as
 * pasted games, deleting each file once imported, or renaming it to `*.imported` if it had a game
 * already stored. A file with a game that won't parse is kept.
 */
export async function importPgnInbox(): Promise<
  // `error`: a file that failed, while the others still import.
  { ok: true; imported: Game[]; skipped: number; error?: string } | { ok: false; error: string }
> {
  const s = getStrings().sync
  let files: string[]
  try {
    files = await listInboxFiles()
  } catch {
    return { ok: false, error: s.inboxUnreadable }
  }
  const username = (await siteUsername('chesscom')) ?? ''
  const existing = [...(await cachedListAllGames())]
  const imported: Game[] = []
  let skipped = 0
  let error: string | undefined
  for (const file of files) {
    let games: Game[]
    try {
      const pgns = splitPgnGames(await fs.readFile(file, 'utf8'))
      // Variants aren't supported, as in sync.
      games = pgns.map((pgn) => parseManualGame(pgn, username)).filter(isStandardChess)
    } catch (err) {
      error = s.inboxBadFile(basename(file), err instanceof Error ? err.message : '')
      continue
    }
    const fresh = await saveNewGames(games, existing)
    imported.push(...fresh)
    skipped += games.length - fresh.length
    // A wrongly skipped game would otherwise be gone: Coach and Bot games exist only in the file.
    if (fresh.length < games.length) await fs.rename(file, `${file}.imported`)
    else await fs.rm(file, { force: true })
  }
  if (imported.length) revalidatePath('/games')
  // Newest first, like the games list.
  imported.sort((a, b) => b.endTime - a.endTime)
  return { ok: true, imported, skipped, ...(error ? { error } : {}) }
}

/** Stores the games not already in `existing` (stored games and earlier ones of this import),
 *  adding them to it, and returns them. */
async function saveNewGames(games: Game[], existing: Game[]): Promise<Game[]> {
  const fresh: Game[] = []
  for (const game of games) {
    if (!findDuplicateGame(game, existing)) {
      fresh.push(game)
      existing.push(game)
    }
  }
  await getRepository().upsertGames(fresh)
  return fresh
}

/**
 * One batch of a PGN file imported from "Add game by PGN": the hosted stand-in for
 * `importPgnInbox()`, which needs a local folder. Each game is parsed on its own, against the
 * username of its PGN's site, so one bad game doesn't stop the rest.
 */
export async function importPgnBatch(
  pgns: string[],
): Promise<
  | { ok: true; imported: number; duplicates: number; failed: number; error?: string }
  | { ok: false; error: string }
> {
  const s = getStrings()
  if (!isValidPgnBatch(pgns)) return { ok: false, error: s.addPgn.genericError }
  const games: Game[] = []
  let failed = 0
  let error: string | undefined
  for (const pgn of pgns) {
    const site = pgnSite(pgn)
    const username = site
      ? await siteUsername(site)
      : ((await siteUsername('chesscom')) ?? (await siteUsername('lichess')))
    try {
      const game = parseManualGame(pgn, username ?? '')
      if (!isStandardChess(game)) throw new Error(s.manualGame.variant)
      games.push(game)
    } catch (err) {
      failed++
      error ??= err instanceof Error ? err.message : s.addPgn.genericError
    }
  }
  const fresh = await saveNewGames(games, [...(await cachedListAllGames())])
  if (fresh.length) {
    for (const path of ['/today', '/games', '/openings', '/blunders', '/drill'])
      revalidatePath(path)
  }
  return {
    ok: true,
    imported: fresh.length,
    duplicates: games.length - fresh.length,
    failed,
    ...(error ? { error } : {}),
  }
}

/** Synced games aren't deletable: the next sync would bring them back. Practice games are. */
export async function deleteManualGame(id: string): Promise<void> {
  if (typeof id !== 'string') return
  const repo = getRepository()
  const game = await repo.getGame(id)
  if (game?.archiveYm !== 'manual' && game?.archiveYm !== 'practice') return
  await repo.deleteGame(id)
  if (game.practiceOf) revalidatePath('/games/[id]', 'page')
  for (const path of ['/today', '/games', '/openings', '/blunders', '/drill']) revalidatePath(path)
}

/** Practice games can't be starred: they count nowhere and their list has no favorite filter. */
export async function setGameFavorite(id: string, favorite: boolean): Promise<void> {
  if (typeof id !== 'string' || typeof favorite !== 'boolean') return
  const repo = getRepository()
  const game = await repo.getGame(id)
  if (!game || game.archiveYm === 'practice') return
  await repo.setGameFavorite(id, favorite)
  revalidatePath('/games')
  // The route pattern: a Lichess id's `:` arrives percent-encoded in the literal path.
  revalidatePath('/games/[id]', 'page')
}

/** An empty note clears it. Practice games take none, like the star. */
export async function setGameNote(
  id: string,
  note: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = getStrings()
  if (typeof id !== 'string' || typeof note !== 'string') {
    return { ok: false, error: s.gamePage.noteSaveFailed }
  }
  if (!isValidGameNote(note))
    return { ok: false, error: s.gamePage.noteTooLong(GAME_NOTE_MAX_LENGTH) }
  const repo = getRepository()
  const game = await repo.getGame(id)
  if (!game || game.archiveYm === 'practice') return { ok: false, error: s.gamePage.noteSaveFailed }
  await repo.setGameNote(id, note.trim() || null)
  revalidatePath('/games/[id]', 'page')
  revalidatePath('/drill')
  return { ok: true }
}

/** Deletes the given practice games; any other id is ignored. Returns how many went. */
export async function deletePracticeGames(gameIds: string[]): Promise<number> {
  if (!Array.isArray(gameIds) || !gameIds.every((id) => typeof id === 'string')) return 0
  const repo = getRepository()
  let deleted = 0
  for (const id of new Set(gameIds)) {
    const game = await repo.getGame(id)
    if (game?.archiveYm !== 'practice') continue
    await repo.deleteGame(id)
    deleted++
  }
  if (deleted > 0) revalidatePath('/games/[id]', 'page')
  revalidatePath('/games')
  return deleted
}

/** Practice games played from `sourceGameId`, newest first. */
export async function getPracticeGames(sourceGameId: string): Promise<Game[]> {
  return getRepository().listPracticeGames(sourceGameId)
}

/**
 * Stores a finished game against the bot. The client sends only its moves: the start comes from
 * the stored source game, and the builder replays every move.
 */
export async function savePracticeGame(
  sourceGameId: string,
  ply: number,
  movesSan: string[],
  elo: BotElo,
  resigned: boolean,
): Promise<{ ok: true; gameId: string } | { ok: false; error: string }> {
  const error = getStrings().playBot.saveFailed
  if (!isValidPracticePayload(sourceGameId, ply, movesSan, elo, resigned)) {
    return { ok: false, error }
  }
  const repo = getRepository()
  const source = await repo.getGame(sourceGameId)
  if (!source) return { ok: false, error }
  const { myColor } = practiceStart(source, Math.min(ply, source.movesSan?.length ?? 0))
  const myName = source.isMine
    ? myColor === 'white'
      ? source.whiteUsername
      : source.blackUsername
    : ((await siteUsername(source.site)) ?? getStrings().playBot.you)
  let game: Game
  try {
    game = buildPracticeGame({ source, ply, movesSan, myName, elo, resigned, now: new Date() })
    await repo.upsertGames([game])
  } catch (err) {
    if (!(err instanceof PracticeGameError)) console.error(err)
    return { ok: false, error }
  }
  revalidatePath('/games/[id]', 'page')
  return { ok: true, gameId: game.id }
}

/** Gzipped: hosted, Vercel refuses a response over 4.5 MB, and the database is already larger. */
export async function exportDatabaseBackup(): Promise<
  { ok: true; gzipped: Uint8Array<ArrayBuffer> } | { ok: false; error: string }
> {
  try {
    const gzipped = await promisify(gzip)(await getRepository().exportBackup())
    return { ok: true, gzipped: new Uint8Array(gzipped) }
  } catch (err) {
    console.error(err)
    return { ok: false, error: getStrings().settings.backupFailed }
  }
}

export async function listRepertoire(color: RepertoireColor): Promise<RepertoireNode[]> {
  if (color !== 'white' && color !== 'black') return []
  return getRepository().listRepertoireNodes(color)
}

export async function getRepertoireGaps(color: RepertoireColor): Promise<RepertoireGap[]> {
  if (color !== 'white' && color !== 'black') return []
  const [games, nodes] = await Promise.all([
    cachedStandardStartGames(),
    getRepository().listRepertoireNodes(color),
  ])
  return findRepertoireGaps(games, color, nodes)
}

/** The quiz's lines, each with how many of the user's games it's the closest line to. */
export async function getRepertoireQuizLines(
  color: RepertoireColor,
): Promise<{ lines: string[][]; gameCounts: number[] }> {
  if (color !== 'white' && color !== 'black') return { lines: [], gameCounts: [] }
  const [games, nodes] = await Promise.all([
    cachedStandardStartGames(),
    getRepository().listRepertoireNodes(color),
  ])
  const lines = repertoireLines(nodes, color)
  return { lines, gameCounts: lineGameCounts(lines, games, color) }
}

/** A color's repertoire tree as a PGN with variations (`repertoirePgn()`). */
export async function exportRepertoirePgn(
  color: RepertoireColor,
): Promise<{ ok: true; pgn: string } | { ok: false; error: string }> {
  const s = getStrings()
  if (color !== 'white' && color !== 'black') return { ok: false, error: s.repertoire.exportFailed }
  try {
    const pgn = repertoirePgn(await getRepository().listRepertoireNodes(color), color, {
      event: s.repertoire.exportEvent(s.common.color[color]),
      date: new Date(),
    })
    return pgn ? { ok: true, pgn } : { ok: false, error: s.repertoire.exportEmpty }
  } catch (err) {
    console.error(err)
    return { ok: false, error: s.repertoire.exportFailed }
  }
}

export async function addRepertoireMove(node: RepertoireNode): Promise<ActionResult> {
  const error = getStrings().repertoire.failedToSave
  try {
    const repo = getRepository()
    const parent =
      node.parentId === null
        ? undefined
        : (await repo.listRepertoireNodes(node.color)).find((n) => n.id === node.parentId)
    const valid = normalizeRepertoireNode(node, parent)
    if (!valid) return { ok: false, error }
    await repo.addRepertoireNode(valid)
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
  revalidatePath('/repertoire')
  return { ok: true }
}

/**
 * Adds an opening lesson's line to the repertoire of the lesson's color, reusing the nodes it
 * already shares. Takes only the slug: the line comes from the server's own lesson data.
 */
export async function addLessonToRepertoire(
  slug: string,
): Promise<{ ok: true; added: number } | { ok: false; error: string }> {
  const error = getStrings().repertoire.failedToSave
  const lesson = typeof slug === 'string' ? OPENING_LESSONS.find((l) => l.slug === slug) : undefined
  if (!lesson || lesson.initialFen !== START_FEN) return { ok: false, error }
  try {
    const repo = getRepository()
    const nodes = lineToRepertoireNodes(
      lesson.moves.map((m) => m.san),
      lesson.primaryColor,
      await repo.listRepertoireNodes(lesson.primaryColor),
      () => crypto.randomUUID(),
      new Date().toISOString(),
    )
    if (!nodes) return { ok: false, error }
    for (const node of nodes) await repo.addRepertoireNode(node)
    revalidatePath('/repertoire')
    return { ok: true, added: nodes.length }
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
}

export async function deleteRepertoireMove(id: string): Promise<ActionResult> {
  const error = getStrings().repertoire.failedToDelete
  if (typeof id !== 'string') return { ok: false, error }
  try {
    await getRepository().deleteRepertoireNode(id)
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
  revalidatePath('/repertoire')
  return { ok: true }
}

export async function getGameAnalysis(gameId: string): Promise<GameAnalysis | undefined> {
  return getRepository().getGameAnalysis(gameId)
}

export async function saveGameAnalysis(
  gameId: string,
  evals: PositionEval[],
  movetimeMs: number,
): Promise<ActionResult> {
  const error = getStrings().analysisPanel.saveFailed
  try {
    const game = await getRepository().getGame(gameId)
    if (!game?.movesSan || !isValidAnalysis(evals, game.movesSan.length, movetimeMs)) {
      return { ok: false, error }
    }
    await getRepository().saveGameAnalysis({
      gameId,
      evals: replayBestMoves(game.initialFen, game.movesSan, evals),
      analyzedAt: new Date().toISOString(),
      movetimeMs,
    })
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
  revalidatePath('/games/[id]', 'page')
  revalidatePath('/blunders')
  revalidatePath('/games')
  revalidatePath('/today')
  return { ok: true }
}

export async function getUnanalyzedGames(): Promise<UnanalyzedGame[]> {
  const [games, heads] = await Promise.all([cachedStandardGames(), cachedAnalysisHeads()])
  const analyzedIds = new Set(heads.map((h) => h.gameId))

  // Newest first; `filter()` copies, so sorting can't mutate the cache.
  return games
    .filter((g) => g.movesSan && !analyzedIds.has(g.id))
    .sort((a, b) => b.endTime - a.endTime)
    .map((g) => {
      const opponent = g.myColor === 'white' ? g.blackUsername : g.whiteUsername
      return {
        id: g.id,
        initialFen: g.initialFen,
        movesSan: g.movesSan as string[],
        gameLabel: getStrings().common.vsOpponent(opponent, formatDate(g.endTime)),
      }
    })
}

/** Own-side accuracy and mistake/blunder counts per analyzed game. */
export async function getGameAccuracyById(): Promise<Record<string, GameAccuracy>> {
  const [games, summaries] = await Promise.all([cachedMyStandardGames(), cachedAnalysisSummaries()])
  const result: Record<string, GameAccuracy> = {}
  for (const game of games) {
    const summary = summaries.get(game.id)
    const accuracy = summary && summaryAccuracy(summary)
    if (accuracy) result[game.id] = accuracy
  }
  return result
}

/** The same for practice games, which every stat (so the call above) leaves out. */
export async function getPracticeAccuracyById(
  gameIds: string[],
): Promise<Record<string, GameAccuracy>> {
  if (!Array.isArray(gameIds) || !gameIds.every((id) => typeof id === 'string')) return {}
  const repo = getRepository()
  const [games, analyses] = await Promise.all([
    Promise.all(gameIds.map((id) => repo.getGame(id))),
    repo.getGameAnalyses(gameIds),
  ])
  return accuracyById(
    games.filter((g): g is Game => g?.archiveYm === 'practice'),
    analyses,
  )
}

function accuracyById(games: Game[], analyses: GameAnalysis[]): Record<string, GameAccuracy> {
  const analysesByGameId = new Map(analyses.map((a) => [a.gameId, a]))

  const result: Record<string, GameAccuracy> = {}
  for (const game of games) {
    const analysis = analysesByGameId.get(game.id)
    if (!analysis || !game.movesSan) continue
    const summary = summarizeMoveQuality(analysis.evals, game.movesSan, game.initialFen)
    const mine = game.myColor === 'white' ? summary.white : summary.black
    if (mine.accuracy === null) continue
    result[game.id] = {
      accuracy: mine.accuracy,
      mistakes: mine.counts.mistake,
      blunders: mine.counts.blunder,
    }
  }
  return result
}

/** Adds new drill candidates and prunes stale cards; every deck read goes through it. */
async function reconcileDrillCards() {
  const repo = getRepository()
  const loadStart = performance.now()
  const [games, standardStartGames, whiteNodes, blackNodes, summaries, existingCards] =
    await Promise.all([
      cachedMyStandardGames(),
      cachedStandardStartGames(),
      repo.listRepertoireNodes('white'),
      repo.listRepertoireNodes('black'),
      cachedAnalysisSummaries(),
      repo.listDrillCards(),
    ])

  logSlow('drill deck: load', loadStart)

  const buildStart = performance.now()
  const gamesById = new Map(games.map((g) => [g.id, g]))
  const repertoireByColor = new Map<RepertoireColor, RepertoireNode[]>([
    ['white', whiteNodes],
    ['black', blackNodes],
  ])

  const candidates: DrillCandidate[] = [
    ...findDeviationCandidates(standardStartGames, repertoireByColor, existingCards),
    ...summaryDrillCandidates(games, summaries),
  ]
  const now = new Date()
  const { live: liveCards, stale, added } = reconcileDrillDeck(existingCards, candidates, now)
  logSlow('drill deck: build', buildStart)

  const writeStart = performance.now()
  await Promise.all([
    ...(stale.length > 0 ? [repo.deleteDrillCards(stale)] : []),
    ...added.map((c) => repo.upsertDrillCard(c)),
  ])
  logSlow('drill deck: write', writeStart, `${added.length} added, ${stale.length} stale`)

  return { liveCards, gamesById, repertoireByColor, now }
}

/**
 * Syncs the drill deck with current data (adds new candidates, prunes stale
 * cards) and returns the next session's prompts. Runs on every /drill load.
 */
export async function getDrillDeck(filters?: {
  sourceType?: DrillSourceType
  opening?: string
}): Promise<{
  prompts: DrillPrompt[]
  /** By game id. A promise, so the cards never wait for Chess.com. */
  avatars: Promise<Record<string, string | null>>
  totalCards: number
  dueCount: number
  /** Whatever the filters. */
  recall: DrillRecall[]
}> {
  const { liveCards, gamesById, repertoireByColor, now } = await reconcileDrillCards()

  const promptsStart = performance.now()
  const familyLabels = await cachedFamilyLabels()
  const openingOf = (gameId: string) => {
    const game = gamesById.get(gameId)
    return game && openingFamilyLabel(game, familyLabels)
  }
  const filteredDue = dueDrillCards(liveCards, now, filters, openingOf)
  const { drillSessionSize: sessionSize } = await getSettings()
  const sessionCards = selectSessionCards(filteredDue, sessionSize)
  const [analysesByGameId, reviews] = await Promise.all([
    analysesByGameIdOf(sessionCards.map((c) => c.gameId)),
    getRepository().listDrillReviews(recallSince(now)),
  ])

  const prompts = sessionCards
    .map((card) => {
      const game = gamesById.get(card.gameId)
      return game ? buildDrillPrompt(card, game, repertoireByColor, analysesByGameId) : null
    })
    .filter((p): p is DrillPrompt => p !== null)
  logSlow('drill: prompts', promptsStart)

  // Fetched once per opponent; buildDrillPrompt() stays pure.
  const fetches = new Map<string, Promise<string | null>>()
  const avatars = Promise.all(
    prompts.map(async ({ gameId }) => {
      const game = gamesById.get(gameId)!
      const account = avatarAccount(game, game.myColor === 'white' ? 'black' : 'white')
      if (!account) return [gameId, null] as const
      const key = `${account.bot}:${account.username.toLowerCase()}`
      if (!fetches.has(key)) fetches.set(key, fetchAccountAvatar(account))
      return [gameId, await fetches.get(key)!] as const
    }),
  ).then((entries) => Object.fromEntries(entries))

  return {
    prompts,
    avatars,
    totalCards: liveCards.length,
    dueCount: filteredDue.length,
    recall: drillRecall(reviews, now),
  }
}

/** The user's own mistakes in one game, for `/drill?game=`. Reads that game only and never
 *  touches the drill deck. */
export async function getRetrySession(gameId: unknown): Promise<
  | {
      ok: true
      gameId: string
      /** Changes when the game is analyzed again. */
      analyzedAt: string
      prompts: DrillPrompt[]
      avatars: Promise<Record<string, string | null>>
    }
  | { ok: false; error: string; gameId?: string }
> {
  const t = getStrings().drillRetry
  const repo = getRepository()
  const game = typeof gameId === 'string' && gameId ? await repo.getGame(gameId) : undefined
  if (!game) return { ok: false, error: t.gameNotFound }
  const { id, movesSan } = game
  if (!game.isMine || game.practiceOf || !isStandardChess(game)) {
    return { ok: false, error: t.gameNotSupported, gameId: id }
  }
  if (!movesSan) return { ok: false, error: t.gameUnparsed, gameId: id }
  const analysis = await repo.getGameAnalysis(id)
  if (!analysis) return { ok: false, error: t.gameNotAnalyzed, gameId: id }
  const prompts = buildRetryPrompts({ ...game, movesSan }, analysis.evals)
  const opponent = game.myColor === 'white' ? 'black' : 'white'
  return {
    ok: true,
    gameId: id,
    analyzedAt: analysis.analyzedAt,
    prompts,
    avatars:
      prompts.length > 0
        ? fetchGameAvatar(game, opponent).then((url) => ({ [id]: url }))
        : Promise.resolve({}),
  }
}

/**
 * Grades a card and returns what Undo needs, or null when the card is gone: a session resumed
 * from sessionStorage can outlive it (game deleted, card pruned by a deck sync elsewhere), and
 * writing it back would hit the games FK or revive a card Undo couldn't revert.
 */
export async function submitDrillAnswer(
  gameId: string,
  sourceType: DrillSourceType,
  ply: number,
  correct: boolean,
): Promise<DrillUndo | null> {
  if (!isValidDrillAnswer(gameId, sourceType, ply, correct)) throw new Error('Invalid drill answer')
  const repo = getRepository()
  const current = await repo.getDrillCard(gameId, sourceType, ply)
  if (!current) return null
  const now = new Date()
  const next = scheduleReview(current, correct, now)
  const reviewId = await repo.recordDrillAnswer(current, next, {
    day: localDay(now),
    previousDay: current.lastReviewedAt && localDay(new Date(current.lastReviewedAt)),
    correct,
  })
  if (reviewId === null) return null
  revalidatePath('/drill')
  revalidatePath('/today')
  const { dueAt, intervalDays, easeFactor, repetitions, lastReviewedAt } = current
  return {
    previous: { dueAt, intervalDays, easeFactor, repetitions, lastReviewedAt },
    reviewedAt: next.lastReviewedAt!,
    reviewId,
  }
}

/**
 * Puts a card's schedule back as it was before `submitDrillAnswer()`, for a misclick, and drops its
 * review. Only while that answer is still the card's latest review; the streak keeps the day.
 */
export async function undoDrillAnswer(
  gameId: string,
  sourceType: DrillSourceType,
  ply: number,
  undo: DrillUndo,
): Promise<ActionResult> {
  const error = getStrings().drill.undoFailed
  if (!isValidDrillAnswer(gameId, sourceType, ply, true) || !isValidDrillUndo(undo)) {
    return { ok: false, error }
  }
  try {
    const undone = await getRepository().undoDrillAnswer({ gameId, sourceType, ply }, undo)
    if (!undone) return { ok: false, error }
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
  revalidatePath('/drill')
  revalidatePath('/today')
  return { ok: true }
}

/** Everything the Today page (`/today`) shows. Each recent stat covers the last 7 days. */
export async function getTodaySummary(): Promise<{
  hasGames: boolean
  drill: {
    due: number
    dueDeviations: number
    dueBlunders: number
    duePunishes: number
    dueMates: number
    sessionSize: number
    streak: number
    /** Last 7 days, oldest first; the last entry is today. */
    week: boolean[]
  }
  unanalyzedGames: number
  accuracy: ReturnType<typeof recentAccuracy>
  results: ReturnType<typeof recentResults>
  ratingGaps: ReturnType<typeof scoreByRatingGap>
  afterLoss: ReturnType<typeof scoreAfterLoss>
  weakSpot: { opening: string; blunders: number; drillable: boolean } | null
  worstBlunder: {
    gameId: string
    ply: number
    /** "12." or "12…", from the game's starting position. */
    moveLabel: string
    moveSan: string
    label: string
    why: string
  } | null
  losses: ReturnType<typeof lossReasons>
  /** `timeTroubleLosses()` of the same games. */
  timeTroubleLosses: ReturnType<typeof timeTroubleLosses>
  lesson: { slug: string; name: string; games: number } | null
  /** The unfinished endgame or position lesson whose pieces your games reached most. */
  endgameLesson: { slug: string; name: string; games: number } | null
  lastGame: {
    id: string
    opponent: string
    result: MyResult
    myColor: MyColor
    /** The final position, for its mini board. */
    fen: string
    analyzed: boolean
    accuracy: number | null
    firstBlunderPly: number | null
    firstBlunderMove: number | null
  } | null
  repertoire: ReturnType<typeof repertoireDeviations>
  /** `retry`: the next puzzle is one whose solution was revealed, coming back first. */
  puzzles: { nextId: number | null; retry: boolean; solved: number; total: number; points: number }
  vision: VisionSummary | null
  symbols: SymbolSummary | null
  lastSyncedAt: string | null
  /** Not yet stale by auto-sync's `isSyncStale()`. */
  syncIsFresh: boolean
}> {
  const repo = getRepository()
  const loadStart = performance.now()
  const [
    allGames,
    { liveCards, gamesById, repertoireByColor, now },
    unanalyzed,
    games,
    standardStartGames,
    solved,
    revealed,
    puzzlePoints,
    reviewDays,
    syncStatus,
    visionRuns,
    symbolRuns,
  ] = await Promise.all([
    cachedListAllGames(),
    reconcileDrillCards(),
    getUnanalyzedGames(),
    cachedMyStandardGames(),
    cachedStandardStartGames(),
    repo.listSolvedPuzzleIds(),
    repo.listRevealedPuzzleIds(),
    repo.getPuzzlePoints(),
    repo.listDrillReviewDays(),
    repo.getArchiveSyncStatus(),
    repo.listVisionRuns(),
    repo.listSymbolRuns(),
  ])

  logSlow('today: load', loadStart)

  const analysesStart = performance.now()
  const due = dueDrillCards(liveCards, now, undefined, () => undefined)
  const newestFirst = [...games].sort((a, b) => b.endTime - a.endTime)
  const since = now.getTime() / 1000 - 7 * 24 * 60 * 60
  const recentGames = newestFirst.filter((g) => g.endTime >= since)
  // Only this week's evals and the last game's: everything else reads stored summaries.
  const [analysesByGameId, accuracyById] = await Promise.all([
    analysesByGameIdOf([...recentGames, ...newestFirst.slice(0, 1)].map((g) => g.id)),
    getGameAccuracyById(),
  ])
  logSlow('today: analyses', analysesStart)

  const statsStart = performance.now()
  const familyLabels = await cachedFamilyLabels()
  const recentStats = buildBlunderStats(
    recentGames,
    analysesByGameId,
    undefined,
    familyLabels,
    blunderFactsMemo,
  )
  const worstOpening = recentStats.byOpening[0]
  const worst = recentStats.worst[0]
  logSlow('today: blunder stats', statsStart)

  const lessonsStart = performance.now()
  const lessonProgress = await repo.listLessonProgress()
  const suggested = suggestLesson(
    standardStartGames.filter((g) => g.endTime >= since),
    OPENING_LESSONS.filter((lesson) => !isLessonDone(lessonProgress[lesson.slug], false)),
  )
  // From every own game, not just this week's: endgames are rarer than openings.
  const materialLessons = [...ENDGAME_LESSONS, ...POSITION_LESSONS]
  const suggestedEndgame = suggestEndgameLesson(
    await withEndgameGamesMemo(
      games,
      materialLessons.map((lesson) => lesson.initialFen),
      (memo) =>
        materialLessons.map((lesson) => ({
          lesson,
          games: findGamesReachingMaterial(games, lesson.initialFen, memo).games,
        })),
    ),
    lessonProgress,
  )
  logSlow('today: lessons', lessonsStart)

  const weakSpot = worstOpening
    ? {
        opening: worstOpening.label,
        blunders: worstOpening.count,
        // The drill's opening filter would come up empty without a card for it.
        drillable: liveCards.some((c) => {
          const game = gamesById.get(c.gameId)
          return game !== undefined && openingFamilyLabel(game, familyLabels) === worstOpening.label
        }),
      }
    : null

  const last = newestFirst[0]
  const solvedIds = new Set(solved)
  const problems = allMateProblems()
  const next = nextPuzzle(problems, solved, revealed)
  const syncedAts = syncStatus.map((a) => a.syncedAt).sort()

  return {
    hasGames: allGames.length > 0,
    drill: {
      due: due.length,
      dueDeviations: due.filter((c) => c.sourceType === 'deviation').length,
      dueBlunders: due.filter((c) => c.sourceType === 'blunder').length,
      duePunishes: due.filter((c) => c.sourceType === 'punish').length,
      dueMates: due.filter((c) => c.sourceType === 'mate').length,
      sessionSize: (await getSettings()).drillSessionSize,
      streak: drillStreak(reviewDays, now),
      week: drillWeek(reviewDays, now),
    },
    unanalyzedGames: unanalyzed.length,
    accuracy: recentAccuracy(buildAccuracyTrend(games, accuracyById), now),
    results: recentResults(games, now),
    ratingGaps: scoreByRatingGap(games),
    afterLoss: scoreAfterLoss(games),
    weakSpot,
    lastGame: last
      ? {
          id: last.id,
          opponent: last.myColor === 'white' ? last.blackUsername : last.whiteUsername,
          result: last.myResult,
          myColor: last.myColor,
          fen:
            last.finalFen ??
            (last.movesSan
              ? buildPositions(last.initialFen, last.movesSan).at(-1)!
              : last.initialFen),
          ...gameReview(last, analysesByGameId.get(last.id)),
        }
      : null,
    // Newest first, like the rest; cachedStandardStartGames() is in insertion order.
    repertoire: repertoireDeviations(
      [...standardStartGames].sort((a, b) => b.endTime - a.endTime),
      repertoireByColor,
    ),
    puzzles: {
      nextId: next?.problem.id ?? null,
      retry: next?.retry ?? false,
      // Only puzzles in this set: progress can include ones missing from it (local Polgár).
      solved: problems.filter((p) => solvedIds.has(p.id)).length,
      total: problems.length,
      points: puzzlePoints,
    },
    vision: visionSummary(visionRuns, now),
    symbols: symbolSummary(symbolRuns, now),
    lastSyncedAt: syncedAts.at(-1) ?? null,
    worstBlunder: worst
      ? {
          gameId: worst.gameId,
          ply: worst.ply,
          moveLabel: plyLabel(worst.ply, worst.initialFen),
          moveSan: worst.moveSan,
          label: worst.gameLabel,
          why: explainBlunder(worst.reason, worst.loss) ?? worst.moveDescription,
        }
      : null,
    losses: lossReasons(recentGames),
    timeTroubleLosses: timeTroubleLosses(recentGames, analysesByGameId),
    lesson: suggested
      ? {
          slug: suggested.lesson.slug,
          name: suggested.lesson.name[getLocale()],
          games: suggested.games,
        }
      : null,
    endgameLesson: suggestedEndgame
      ? {
          slug: suggestedEndgame.lesson.slug,
          name: suggestedEndgame.lesson.name[getLocale()],
          games: suggestedEndgame.games,
        }
      : null,
    syncIsFresh: syncedAts.length > 0 && !isSyncStale(syncedAts, now),
  }
}

export async function getSolvedPuzzleIds(): Promise<number[]> {
  return getRepository().listSolvedPuzzleIds()
}

export async function getRevealedPuzzleIds(): Promise<number[]> {
  return getRepository().listRevealedPuzzleIds()
}

export async function markPuzzleSolved(puzzleId: number): Promise<PuzzlePointsChange> {
  const problem = Number.isInteger(puzzleId) ? getMateProblem(puzzleId) : undefined
  if (!problem) throw new Error('Invalid puzzle')
  const change = await getRepository().markPuzzleSolved(puzzleId, solvePoints(problem))
  revalidatePath('/puzzles')
  revalidatePath('/today')
  return change
}

export async function recordPuzzleFail(puzzleId: number): Promise<PuzzlePointsChange> {
  if (!Number.isInteger(puzzleId) || !getMateProblem(puzzleId)) throw new Error('Invalid puzzle')
  const change = await getRepository().recordPuzzleFail(puzzleId)
  revalidatePath('/puzzles')
  revalidatePath('/today')
  return change
}

export async function getPuzzlePoints(): Promise<number> {
  return getRepository().getPuzzlePoints()
}

/** False with no ledger rows yet, or after a reset: then there's nothing to chart. */
export async function hasPuzzlePointsHistory(): Promise<boolean> {
  return getRepository().hasPuzzlePointsEntries()
}

export async function getPuzzlePointsHistory(): Promise<PuzzlePointsDay[]> {
  return cumulativePointsByDay(await getRepository().listPuzzlePointsEntries())
}

export async function resetPuzzleProgress(): Promise<ActionResult> {
  try {
    await getRepository().resetPuzzleProgress()
  } catch (err) {
    console.error(err)
    return { ok: false, error: getStrings().settings.resetPuzzlesFailed }
  }
  revalidatePath('/puzzles', 'layout')
  revalidatePath('/settings')
  revalidatePath('/today')
  return { ok: true }
}

export async function saveVisionRun(run: unknown): Promise<ActionResult> {
  const error = getStrings().vision.saveFailed
  if (!isValidVisionRun(run)) return { ok: false, error }
  try {
    await getRepository().addVisionRun(run)
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
  revalidatePath('/vision', 'layout')
  revalidatePath('/today')
  return { ok: true }
}

/** A game to play through on /vision; a generated one when there are no synced games. */
export async function getVisionGame(
  mode: VisionMode,
  excludeIds: string[],
): Promise<VisionGameLine> {
  const safeMode = VISION_MODES.includes(mode) ? mode : 'game'
  const exclude = Array.isArray(excludeIds) ? excludeIds.filter((id) => typeof id === 'string') : []
  return chooseVisionLine(await getRepository().listVisionSourceGames(), safeMode, exclude)
}

/** Positions for /vision's checks and captures; from generated games when there are no synced ones. */
export async function getForcingPrompts(
  side: VisionSide,
  excludeIds: string[],
): Promise<ForcingPrompt[]> {
  const safeSide = sidesFor('forcing').includes(side) ? side : 'white'
  const exclude = Array.isArray(excludeIds) ? excludeIds.filter((id) => typeof id === 'string') : []
  return chooseForcingPrompts(await getRepository().listVisionSourceGames(), safeSide, exclude)
}

export async function resetVisionStats(): Promise<ActionResult> {
  try {
    await getRepository().resetVisionRuns()
  } catch (err) {
    console.error(err)
    return { ok: false, error: getStrings().settings.resetVisionFailed }
  }
  revalidatePath('/vision', 'layout')
  revalidatePath('/settings')
  revalidatePath('/today')
  return { ok: true }
}

/** One game's symbols source: a standard, non-practice game analyzed in full. */
async function symbolGameSource(
  gameId: unknown,
): Promise<{ game: Game; source: SymbolSource | null } | null> {
  if (typeof gameId !== 'string' || gameId === '') return null
  const game = await getRepository().getGame(gameId)
  if (!game || game.practiceOf || !isStandardChess(game)) return null
  return { game, source: toSymbolSource(game, (await getGameAnalysis(gameId))?.evals) }
}

/** The game a `/symbols?game=` quiz is on, or why it can't be quizzed. */
export async function getSymbolQuizGame(
  gameId: unknown,
): Promise<
  | { ok: true; game: Pick<Game, 'id' | 'whiteUsername' | 'blackUsername' | 'endTime'> }
  | { ok: false; error: string; gameId?: string }
> {
  const t = getStrings().symbols
  const found = await symbolGameSource(gameId)
  if (!found) return { ok: false, error: t.gameNotFound }
  const { game, source } = found
  if (!source) return { ok: false, error: t.gameNotAnalyzed, gameId: game.id }
  const { id, whiteUsername, blackUsername, endTime } = game
  return { ok: true, game: { id, whiteUsername, blackUsername, endTime } }
}

/**
 * /symbols questions from every analyzed standard game, or only `gameId`'s, skipping
 * `excludeKeys` already asked.
 */
export async function getSymbolQuestions(
  mode: SymbolMode,
  count: number,
  excludeKeys: string[],
  gameId?: string,
): Promise<SymbolQuestion[]> {
  const safeMode = SYMBOL_MODES.includes(mode) ? mode : 'rate'
  const safeCount = Number.isInteger(count) ? Math.min(Math.max(count, 1), SYMBOL_MAX_BATCH) : 1
  const exclude = Array.isArray(excludeKeys) ? excludeKeys.filter((k) => typeof k === 'string') : []
  if (gameId !== undefined) {
    const source = (await symbolGameSource(gameId))?.source
    return source ? chooseSymbolQuestions([source], safeMode, safeCount, exclude) : []
  }
  const [games, analyses] = await Promise.all([cachedStandardGames(), cachedListAllGameAnalyses()])
  const evalsById = new Map(analyses.map((a) => [a.gameId, a.evals]))
  const sources = games.flatMap((g) => toSymbolSource(g, evalsById.get(g.id)) ?? [])
  return chooseSymbolQuestions(sources, safeMode, safeCount, exclude)
}

export async function saveSymbolRun(run: unknown): Promise<ActionResult> {
  const error = getStrings().symbols.saveFailed
  if (!isValidSymbolRun(run)) return { ok: false, error }
  try {
    await getRepository().addSymbolRun(run)
  } catch (err) {
    console.error(err)
    return { ok: false, error }
  }
  revalidatePath('/symbols', 'layout')
  revalidatePath('/today')
  return { ok: true }
}

export async function resetSymbolStats(): Promise<ActionResult> {
  try {
    await getRepository().resetSymbolRuns()
  } catch (err) {
    console.error(err)
    return { ok: false, error: getStrings().settings.resetSymbolsFailed }
  }
  revalidatePath('/symbols', 'layout')
  revalidatePath('/settings')
  revalidatePath('/today')
  return { ok: true }
}

export async function getSymbolStats(): Promise<SymbolCategoryStats[]> {
  return buildSymbolStats(await getRepository().listSymbolRuns())
}

export async function getSymbolConfusion(): Promise<SymbolConfusion[]> {
  return buildSymbolConfusion(await getRepository().listSymbolAnswers())
}

export async function getSymbolRunCount(): Promise<number> {
  return (await getRepository().listSymbolRuns()).length
}

export async function getVisionRunCount(): Promise<number> {
  return (await getRepository().listVisionRuns()).length
}

export async function getVisionStats(): Promise<VisionCategoryStats[]> {
  return buildVisionStats(await getRepository().listVisionRuns())
}

export async function getVisionMissedSquares(): Promise<MissedSquareStats[]> {
  return buildMissedSquares(await getRepository().listVisionMisses())
}

export async function getWeakSquares(): Promise<WeakSquares> {
  return buildWeakSquares(await getRepository().listRecentMissRuns(WEAK_RUNS_READ))
}

/** Solved puzzles in the current set, as /puzzles counts them. */
export async function getSolvedPuzzleCount(): Promise<number> {
  const solvedIds = new Set(await getRepository().listSolvedPuzzleIds())
  return allMateProblems().filter((p) => solvedIds.has(p.id)).length
}

export async function getLessonProgress(): Promise<Record<string, LessonProgress>> {
  return getRepository().listLessonProgress()
}

export async function markLessonQuizCompleted(slug: string): Promise<void> {
  const known =
    typeof slug === 'string' &&
    Boolean(getOpeningLesson(slug) ?? getEndgameLesson(slug) ?? getPositionLesson(slug))
  if (!known) throw new Error('Invalid lesson')
  await getRepository().markLessonQuizCompleted(slug)
  revalidatePath('/learn')
}

/** A Play win (or a held draw) at `elo`; null is full strength. Openings have no Play. */
export async function recordLessonPlayWin(slug: string, elo: number | null): Promise<void> {
  const playable =
    typeof slug === 'string' && Boolean(getEndgameLesson(slug) ?? getPositionLesson(slug))
  if (!playable || (elo !== null && !isBotElo(elo))) throw new Error('Invalid lesson')
  await getRepository().recordLessonPlayWin(slug, elo)
  revalidatePath('/learn')
}

export async function markPuzzleRevealed(puzzleId: number): Promise<void> {
  if (!Number.isInteger(puzzleId) || !getMateProblem(puzzleId)) throw new Error('Invalid puzzle')
  await getRepository().markPuzzleRevealed(puzzleId)
  revalidatePath('/puzzles')
  revalidatePath('/today')
}
