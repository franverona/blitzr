import Database from 'better-sqlite3'
import { sql } from 'kysely'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SqliteGameRepository } from '@/lib/db/sqlite/repository'
import type { AnalysisSummary } from '@/lib/analysisSummary'
import type { DrillSchedule, Game, PositionEval } from '@/lib/types'
import { testDb } from './helpers/testDb'

// In-memory SQLite (or CI's libSQL server): exercises the real SQL, never touches data/blitzr.db.
// On libSQL every testDb() empties this one too, so suites using it come before those that don't.
const db = await testDb()
const repo = new SqliteGameRepository(db)

function game(id: string, white: string, black: string, myColor: Game['myColor']): Game {
  return {
    id,
    url: '',
    pgn: '',
    movesSan: null,
    initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    finalFen: null,
    timeControl: '180',
    timeClass: 'blitz',
    rules: 'chess',
    rated: true,
    endTime: 1,
    whiteUsername: white,
    whiteRating: null,
    whiteResult: 'win',
    blackUsername: black,
    blackRating: null,
    blackResult: 'checkmated',
    myColor,
    myResult: myColor === 'white' ? 'win' : 'loss',
    isMine: true,
    ecoCode: null,
    ecoName: null,
    ecoUrl: null,
    archiveYm: '2026-09',
    site: 'chesscom',
    createdAt: '2026-09-01T00:00:00.000Z',
  }
}

beforeAll(async () => {
  await repo.upsertGames([
    game('1', 'fverona', 'alice', 'white'),
    game('2', 'bob', 'fverona', 'black'),
    game('3', 'fverona', 'veronica', 'white'),
    game('4', 'fverona', 'Under_Score', 'white'),
  ])
})

describe('SqliteGameRepository.listGames search', () => {
  it('matches the opponent on either color', async () => {
    expect((await repo.listGames({ search: 'alice' })).games.map((g) => g.id)).toEqual(['1'])
    expect((await repo.listGames({ search: 'bob' })).games.map((g) => g.id)).toEqual(['2'])
  })

  it("doesn't match the account's own username", async () => {
    const { games, total } = await repo.listGames({ search: 'veron' })
    expect(games.map((g) => g.id)).toEqual(['3'])
    expect(total).toBe(1)
  })

  it('treats % and _ literally, not as LIKE wildcards', async () => {
    expect((await repo.listGames({ search: '_' })).games.map((g) => g.id)).toEqual(['4'])
    expect((await repo.listGames({ search: '%' })).total).toBe(0)
    // LIKE would read `_` as "any one character" and match alice.
    expect((await repo.listGames({ search: 'ali_e' })).total).toBe(0)
  })

  it('stays case-insensitive', async () => {
    expect((await repo.listGames({ search: 'under_score' })).games.map((g) => g.id)).toEqual(['4'])
  })

  it('folds non-ASCII letters too', async () => {
    await repo.upsertGames([game('ö', 'fverona', 'Ömer', 'white')])
    expect((await repo.listGames({ search: 'öMER' })).games.map((g) => g.id)).toEqual(['ö'])
    await repo.deleteGame('ö')
  })
})

describe('SqliteGameRepository.saveGameAnalysis', () => {
  it('overwrites an existing analysis, including its strength', async () => {
    await repo.saveGameAnalysis({ gameId: '1', evals: [], analyzedAt: 'a', movetimeMs: 150 })
    await repo.saveGameAnalysis({ gameId: '1', evals: [], analyzedAt: 'b', movetimeMs: 1000 })
    expect(await repo.getGameAnalysis('1')).toMatchObject({ analyzedAt: 'b', movetimeMs: 1000 })
  })

  it('gives a best move saved without bestLine an empty one', async () => {
    const legacy = { cp: 20, mate: null, bestMove: { from: 'e2', to: 'e4', san: 'e4' } }
    const evals = [legacy, { cp: 0, mate: null, bestMove: null }] as PositionEval[]
    await repo.saveGameAnalysis({ gameId: '1', evals, analyzedAt: 'a' })
    expect((await repo.getGameAnalysis('1'))?.evals).toEqual([
      { ...legacy, bestMove: { ...legacy.bestMove, bestLine: [] } },
      evals[1],
    ])
  })
})

describe('SqliteGameRepository "not me" games', () => {
  it('matches either player on search but never the result/color filters', async () => {
    await repo.upsertGames([{ ...game('nm', 'carol', 'dave', 'white'), isMine: false }])
    expect((await repo.listGames({ search: 'carol' })).games.map((g) => g.id)).toEqual(['nm'])
    expect((await repo.listGames({ search: 'dave' })).games.map((g) => g.id)).toEqual(['nm'])
    const wins = await repo.listGames({ result: 'win', limit: 5000 })
    expect(wins.games.some((g) => g.id === 'nm')).toBe(false)
    expect((await repo.getGame('nm'))?.isMine).toBe(false)
  })
})

describe('SqliteGameRepository.listManualGames', () => {
  it('returns only pasted games', async () => {
    await repo.upsertGames([
      { ...game('pasted', 'fverona', 'frank', 'white'), archiveYm: 'manual' },
    ])
    expect((await repo.listManualGames()).map((g) => g.id)).toEqual(['pasted'])
  })
})

describe('SqliteGameRepository.deleteGame', () => {
  it('removes the game and cascades to its analysis and drill cards', async () => {
    await repo.upsertGames([game('del', 'fverona', 'eve', 'white')])
    await repo.saveGameAnalysis({ gameId: 'del', evals: [], analyzedAt: 'a', movetimeMs: 300 })
    await repo.upsertDrillCard({
      gameId: 'del',
      sourceType: 'blunder',
      ply: 1,
      dueAt: 'x',
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      lastReviewedAt: null,
      createdAt: 'x',
    })

    await repo.deleteGame('del')

    expect(await repo.getGame('del')).toBeUndefined()
    expect(await repo.getGameAnalysis('del')).toBeUndefined()
    expect((await repo.listDrillCards()).some((c) => c.gameId === 'del')).toBe(false)
  })
})

describe('SqliteGameRepository stored per-game facts', () => {
  const summary = (gameId: string, analyzedAt: string): AnalysisSummary => ({
    gameId,
    analyzedAt,
    movesCount: 3,
    myColor: 'white',
    version: 1,
    accuracy: 87.5,
    mistakes: 1,
    blunders: 2,
    openingEvalCp: -90,
    drillPlies: { blunder: [3], punish: [], mate: [5] },
  })

  it('reads the analyses of just the ids asked for, past one chunk', async () => {
    const ids = Array.from({ length: 150 }, (_, i) => `facts-${i}`)
    await repo.upsertGames(ids.map((id) => game(id, 'fverona', 'zed', 'white')))
    for (const id of ids) await repo.saveGameAnalysis({ gameId: id, evals: [], analyzedAt: id })

    const asked = [...ids.slice(0, 120), ids[0], 'facts-missing']
    const found = await repo.getGameAnalyses(asked)
    expect(found.map((a) => a.gameId).sort()).toEqual(ids.slice(0, 120).sort())
    expect(found.every((a) => a.analyzedAt === a.gameId)).toBe(true)
    expect(await repo.getGameAnalyses([])).toEqual([])

    const heads = await repo.listAnalysisHeads()
    expect(heads).toContainEqual({ gameId: 'facts-149', analyzedAt: 'facts-149' })
  })

  it('stores, replaces and cascades analysis summaries', async () => {
    await repo.upsertAnalysisSummaries([summary('facts-0', 'a'), summary('facts-1', 'a')])
    await repo.upsertAnalysisSummaries([
      { ...summary('facts-0', 'b'), accuracy: null, openingEvalCp: null },
    ])
    const stored = new Map((await repo.listAnalysisSummaries()).map((s) => [s.gameId, s]))
    expect(stored.get('facts-0')).toEqual({
      ...summary('facts-0', 'b'),
      accuracy: null,
      openingEvalCp: null,
    })
    expect(stored.get('facts-1')).toEqual(summary('facts-1', 'a'))

    await repo.deleteGame('facts-1')
    expect((await repo.listAnalysisSummaries()).some((s) => s.gameId === 'facts-1')).toBe(false)
  })

  it('stores material per version, replaced and cascaded', async () => {
    const reached = new Map([
      ['QRRBN/QRRBN', 0],
      ['R/R', 41],
    ])
    await repo.upsertGameMaterial(1, [{ gameId: 'facts-2', movesCount: 50, reached }])
    await repo.upsertGameMaterial(1, [{ gameId: 'facts-3', movesCount: 10, reached: new Map() }])
    await repo.upsertGameMaterial(2, [{ gameId: 'facts-3', movesCount: 12, reached }])

    expect(await repo.listGameMaterial(1)).toEqual([{ gameId: 'facts-2', movesCount: 50, reached }])
    expect(await repo.listGameMaterial(2)).toEqual([{ gameId: 'facts-3', movesCount: 12, reached }])

    await repo.deleteGame('facts-2')
    expect(await repo.listGameMaterial(1)).toEqual([])
  })
})

describe('SqliteGameRepository.getDrillCard', () => {
  it('finds a card by its (gameId, sourceType, ply) key', async () => {
    const card = {
      gameId: '1',
      sourceType: 'blunder' as const,
      ply: 7,
      dueAt: 'x',
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 1,
      lastReviewedAt: null,
      createdAt: 'x',
    }
    await repo.upsertDrillCard(card)
    expect(await repo.getDrillCard('1', 'blunder', 7)).toEqual(card)
    expect(await repo.getDrillCard('1', 'deviation', 7)).toBeUndefined()
    expect(await repo.getDrillCard('1', 'blunder', 8)).toBeUndefined()
  })
})

describe('SqliteGameRepository.deleteDrillCards', () => {
  it('deletes exactly the given keys', async () => {
    const card = (ply: number) => ({
      gameId: '2',
      sourceType: 'blunder' as const,
      ply,
      dueAt: 'x',
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      lastReviewedAt: null,
      createdAt: 'x',
    })
    for (const ply of [1, 3, 5]) await repo.upsertDrillCard(card(ply))

    await repo.deleteDrillCards([
      { gameId: '2', sourceType: 'blunder', ply: 1 },
      { gameId: '2', sourceType: 'blunder', ply: 5 },
    ])

    const plies = (await repo.listDrillCards()).filter((c) => c.gameId === '2').map((c) => c.ply)
    expect(plies).toEqual([3])
  })
})

describe('SqliteGameRepository.upsertGames', () => {
  it('inserts a month too big for one statement and counts only new rows', async () => {
    const month = Array.from({ length: 1500 }, (_, i) => game(`big-${i}`, 'fverona', 'x', 'white'))
    expect(await repo.upsertGames(month)).toBe(1500)
    expect(await repo.upsertGames(month)).toBe(0)
  })
})

describe('SqliteGameRepository favorites', () => {
  it('filters starred games and keeps the star across a re-sync', async () => {
    const lichess = { ...game('lichess:fav', 'fverona', 'zed', 'white'), site: 'lichess' as const }
    await repo.upsertGames([lichess])
    await repo.setGameFavorite('1', true)
    await repo.setGameFavorite('lichess:fav', true)
    // A re-sync sends the game unstarred; Lichess games take the conflict-update path.
    await repo.upsertGames([game('1', 'fverona', 'alice', 'white'), lichess])
    const ids = (await repo.listGames({ favorite: true })).games.map((g) => g.id)
    expect(ids.sort()).toEqual(['1', 'lichess:fav'])
    expect((await repo.getGame('2'))?.favorite).toBeUndefined()

    await repo.setGameFavorite('1', false)
    expect((await repo.listGames({ favorite: true })).total).toBe(1)
    await repo.deleteGame('lichess:fav')
  })
})

describe('SqliteGameRepository notes', () => {
  it('keeps a note across a re-sync and clears it with null', async () => {
    const lichess = { ...game('lichess:note', 'fverona', 'zed', 'white'), site: 'lichess' as const }
    await repo.upsertGames([lichess])
    await repo.setGameNote('3', 'Missed the fork on move 12')
    await repo.setGameNote('lichess:note', 'Flagged')
    // A re-sync sends the game without a note; Lichess games take the conflict-update path.
    await repo.upsertGames([game('3', 'fverona', 'veronica', 'white'), lichess])
    expect((await repo.getGame('3'))?.note).toBe('Missed the fork on move 12')
    expect((await repo.getGame('lichess:note'))?.note).toBe('Flagged')
    expect((await repo.getGame('4'))?.note).toBeUndefined()

    await repo.setGameNote('3', null)
    expect((await repo.getGame('3'))?.note).toBeUndefined()
    await repo.deleteGame('lichess:note')
  })

  it('finds games by note text and filters to games with a note', async () => {
    await repo.setGameNote('2', 'Lost on time in a won ending (100%_sure)')
    await repo.setGameNote('4', 'Flagged')
    expect((await repo.listGames({ search: 'WON ENDING' })).games.map((g) => g.id)).toEqual(['2'])
    expect((await repo.listGames({ search: '%_sure' })).games.map((g) => g.id)).toEqual(['2'])
    expect((await repo.listGames({ search: 'x%e' })).total).toBe(0)
    await repo.setGameNote('4', 'Árbol de ÉXITO')
    expect((await repo.listGames({ search: 'árbol' })).games.map((g) => g.id)).toEqual(['4'])
    expect((await repo.listGames({ search: 'ÉxItO' })).games.map((g) => g.id)).toEqual(['4'])
    await repo.setGameNote('4', 'Flagged')
    expect((await repo.listGames({ search: 'árbol' })).total).toBe(0)
    const ids = (await repo.listGames({ hasNote: true })).games.map((g) => g.id)
    expect(ids.sort()).toEqual(['2', '4'])
    expect((await repo.listGames({ hasNote: true, search: 'bob' })).games.map((g) => g.id)).toEqual(
      ['2'],
    )
    await repo.setGameNote('2', null)
    await repo.setGameNote('4', null)
  })
})

describe('SqliteGameRepository puzzle reveals', () => {
  it('lists reveals oldest first, keeping a puzzle in place when revealed again', async () => {
    // Date only: faking every timer would hang the libSQL client's fetch.
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-10-20T10:00:00Z'))
      await repo.markPuzzleRevealed(7)
      vi.setSystemTime(new Date('2026-10-21T10:00:00Z'))
      await repo.markPuzzleRevealed(3)
      vi.setSystemTime(new Date('2026-10-22T10:00:00Z'))
      await repo.markPuzzleRevealed(7)
    } finally {
      vi.useRealTimers()
    }
    expect(await repo.listRevealedPuzzleIds()).toEqual([7, 3])
  })
})

describe('SqliteGameRepository puzzle points', () => {
  it('pays a solve once and floors penalties at 0', async () => {
    expect(await repo.getPuzzlePoints()).toBe(0)
    expect(await repo.recordPuzzleFail(1)).toEqual({ delta: 0, total: 0 })
    expect(await repo.hasPuzzlePointsEntries()).toBe(false)
    expect(await repo.markPuzzleSolved(1, 20)).toEqual({ delta: 20, total: 20 })
    expect(await repo.markPuzzleSolved(1, 20)).toEqual({ delta: 0, total: 20 })
    expect(await repo.recordPuzzleFail(1)).toEqual({ delta: -5, total: 15 })
    expect(await repo.markPuzzleSolved(2, 10)).toEqual({ delta: 10, total: 25 })
    for (let i = 0; i < 5; i++) await repo.recordPuzzleFail(2)
    expect(await repo.recordPuzzleFail(2)).toEqual({ delta: 0, total: 0 })
    expect(await repo.getPuzzlePoints()).toBe(0)
    expect(await repo.listSolvedPuzzleIds()).toEqual([1, 2])
    expect((await repo.listPuzzlePointsEntries()).map((e) => e.delta)).toEqual([
      20, -5, 10, -5, -5, -5, -5, -5,
    ])
    expect(await repo.hasPuzzlePointsEntries()).toBe(true)
  })
})

describe('SqliteGameRepository.resetPuzzleProgress', () => {
  it('clears solves, reveals and points', async () => {
    await repo.markPuzzleSolved(1, 20)
    await repo.markPuzzleSolved(2, 10)
    await repo.markPuzzleRevealed(5)
    await repo.resetPuzzleProgress()
    expect(await repo.listSolvedPuzzleIds()).toEqual([])
    expect(await repo.listRevealedPuzzleIds()).toEqual([])
    expect(await repo.getPuzzlePoints()).toBe(0)
    expect(await repo.listPuzzlePointsEntries()).toEqual([])
    expect(await repo.hasPuzzlePointsEntries()).toBe(false)
    expect(await repo.markPuzzleSolved(1, 20)).toEqual({ delta: 20, total: 20 })
  })
})

describe('SqliteGameRepository drill answers', () => {
  const card = {
    gameId: '3',
    sourceType: 'punish' as const,
    ply: 4,
    dueAt: '2026-10-18T00:00:00.000Z',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lastReviewedAt: null,
    createdAt: 'x',
  }
  const schedule = (reviewedAt: string, repetitions: number) => ({
    dueAt: '2026-10-25T00:00:00.000Z',
    intervalDays: 1,
    easeFactor: 2.6,
    repetitions,
    lastReviewedAt: reviewedAt,
  })
  const first = schedule('2026-10-18T09:00:00.000Z', 1)
  const second = schedule('2026-10-19T09:00:00.000Z', 2)
  const third = schedule('2026-10-19T09:05:00.000Z', 3)
  const undoOf = (previous: DrillSchedule, answer: typeof first, reviewId: number) => ({
    previous,
    reviewedAt: answer.lastReviewedAt,
    reviewId,
  })
  const row = (day: string, previousDay: string | null, correct: boolean) => ({
    day,
    previousDay,
    sourceType: 'punish',
    correct,
  })

  it('saves the schedule, review and day, and undoes exactly the latest answer', async () => {
    await repo.upsertDrillCard(card)
    const a = { day: '2026-10-18', previousDay: null, correct: true }
    const b = { day: '2026-10-19', previousDay: '2026-10-18', correct: false }
    const c = { day: '2026-10-19', previousDay: '2026-10-19', correct: true }
    const idA = (await repo.recordDrillAnswer(card, first, a))!
    const idB = (await repo.recordDrillAnswer(card, second, b))!
    const idC = (await repo.recordDrillAnswer(card, third, c))!

    expect(await repo.getDrillCard('3', 'punish', 4)).toEqual({ ...card, ...third })
    expect((await repo.listDrillReviewDays()).sort()).toEqual(['2026-10-18', '2026-10-19'])
    expect(await repo.listDrillReviews('2026-10-19')).toEqual([
      row('2026-10-19', '2026-10-18', false),
      row('2026-10-19', '2026-10-19', true),
    ])

    // Not the latest answer: nothing changes.
    expect(await repo.undoDrillAnswer(card, undoOf(card, first, idA))).toBe(false)
    expect(await repo.listDrillReviews('2026-10-01')).toHaveLength(3)

    expect(await repo.undoDrillAnswer(card, undoOf(second, third, idC))).toBe(true)
    expect(await repo.getDrillCard('3', 'punish', 4)).toEqual({ ...card, ...second })
    expect(await repo.undoDrillAnswer(card, undoOf(second, third, idC))).toBe(false)
    expect(await repo.undoDrillAnswer(card, undoOf(first, second, idB))).toBe(true)
    expect(await repo.listDrillReviews('2026-10-01')).toEqual([row('2026-10-18', null, true)])
    expect((await repo.listDrillReviewDays()).sort()).toEqual(['2026-10-18', '2026-10-19'])
  })

  it('writes nothing for a card that is gone', async () => {
    await repo.deleteDrillCards([card])
    const before = await repo.listDrillReviews('2026-10-01')
    const review = { day: '2026-10-20', previousDay: null, correct: true }
    expect(await repo.recordDrillAnswer(card, first, review)).toBeNull()
    expect(await repo.getDrillCard('3', 'punish', 4)).toBeUndefined()
    // The earlier review outlived its card.
    expect(before).toHaveLength(1)
    expect(await repo.listDrillReviews('2026-10-01')).toEqual(before)
    expect(await repo.listDrillReviewDays()).not.toContain('2026-10-20')
  })
})

// VACUUM INTO writes a temp file: slow on a busy CI runner's disk (see migrate.test.ts). On libSQL
// it's copyLibsqlDatabase() instead.
describe('SqliteGameRepository.exportBackup', { timeout: 60_000 }, () => {
  it('returns a SQLite file holding the same schema and data', async () => {
    const data = await repo.exportBackup()
    expect(Buffer.from(data.subarray(0, 15)).toString()).toBe('SQLite format 3')

    const restored = new Database(Buffer.from(data), { readonly: true })
    const query = <T>(text: string) => restored.prepare(text).all() as T[]
    const { rows: schema } = await sql<{ type: string; name: string; sql: string }>`
      SELECT type, name, sql FROM sqlite_master WHERE name NOT GLOB 'libsql_*'
      ORDER BY type, name
    `.execute(db)
    expect(query('SELECT type, name, sql FROM sqlite_master ORDER BY type, name')).toEqual(schema)

    for (const { name } of schema.filter((s) => s.type === 'table')) {
      const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM ${sql.id(name)}`.execute(
        db,
      )
      expect(query<{ n: number }>(`SELECT count(*) AS n FROM "${name}"`), name).toEqual(rows)
    }
    expect(query<{ n: number }>('SELECT count(*) AS n FROM games')[0].n).toBeGreaterThan(0)
    const { rows: sequence } =
      await sql`SELECT name, seq FROM sqlite_sequence ORDER BY name`.execute(db)
    expect(query('SELECT name, seq FROM sqlite_sequence ORDER BY name')).toEqual(sequence)
    expect(query('PRAGMA foreign_key_check')).toEqual([])
    restored.close()
  })
})

describe('SqliteGameRepository practice games', () => {
  const practice: Game = {
    ...game('p1', 'fverona', 'Stockfish 1600', 'white'),
    archiveYm: 'practice',
    endTime: 2,
    practiceOf: { gameId: 'src', ply: 4 },
  }
  let totalBefore = 0

  beforeAll(async () => {
    await repo.upsertGames([{ ...game('src', 'fverona', 'alice', 'white'), archiveYm: 'manual' }])
    totalBefore = (await repo.listGames()).total
    await repo.upsertGames([practice])
  })

  it('keeps them out of listAllGames() and listGames()', async () => {
    expect((await repo.listAllGames()).map((g) => g.id)).not.toContain('p1')
    const { games, total } = await repo.listGames()
    expect(games.map((g) => g.id)).not.toContain('p1')
    expect(total).toBe(totalBefore)
  })

  it('keeps them out of listVisionSourceGames()', async () => {
    const games = await repo.listVisionSourceGames()
    expect(games.find((g) => g.id === 'src')?.myColor).toBe((await repo.getGame('src'))?.myColor)
    const ids = games.map((g) => g.id)
    expect(ids).toContain('src')
    expect(ids).not.toContain('p1')
  })

  it('lists only them with practice: true', async () => {
    const { games, total } = await repo.listGames({ practice: true })
    expect(games.map((g) => g.id)).toEqual(['p1'])
    expect(total).toBe(1)
  })

  it('still finds them by id and by source', async () => {
    expect(await repo.getGame('p1')).toEqual(practice)
    expect((await repo.listPracticeGames('src')).map((g) => g.id)).toEqual(['p1'])
    expect((await repo.getGame('src'))?.practiceOf).toBeUndefined()
  })

  it('deletes them with their source game', async () => {
    await repo.deleteGame('src')
    expect(await repo.getGame('p1')).toBeUndefined()
  })
})

// Last, since it adds a game the other suites' counts don't expect.
describe('SqliteGameRepository.listGames site filter', () => {
  it('lists only the asked site', async () => {
    await repo.upsertGames([{ ...game('lichess-1', 'fverona', 'zed', 'white'), site: 'lichess' }])
    expect((await repo.listGames({ site: 'lichess' })).games.map((g) => g.id)).toEqual([
      'lichess-1',
    ])
    const chesscom = (await repo.listGames({ site: 'chesscom' })).games.map((g) => g.id)
    expect(chesscom).toContain('1')
    expect(chesscom).not.toContain('lichess-1')
  })
})

describe('SqliteGameRepository.listGames time class filter', () => {
  it('lists only the asked time class', async () => {
    await repo.upsertGames([{ ...game('rapid-1', 'fverona', 'zed', 'white'), timeClass: 'rapid' }])
    const { games, total } = await repo.listGames({ timeClass: 'rapid' })
    expect(games.map((g) => g.id)).toEqual(['rapid-1'])
    expect(total).toBe(1)
    expect((await repo.listGames({ timeClass: 'blitz' })).games.map((g) => g.id)).not.toContain(
      'rapid-1',
    )
  })
})

describe('SqliteGameRepository.upsertGames on an existing id', () => {
  it("refreshes a Lichess game's PGN and opening, and counts only new games", async () => {
    const stale = { ...game('lichess:abc', 'fverona', 'yan', 'white'), site: 'lichess' as const }
    expect(await repo.upsertGames([stale])).toBe(1)
    const fresh = { ...stale, pgn: '[%clk 0:03:00]', ecoCode: 'C50', ecoName: 'Italian Game' }
    expect(await repo.upsertGames([fresh])).toBe(0)
    expect(await repo.getGame('lichess:abc')).toMatchObject({
      pgn: '[%clk 0:03:00]',
      ecoName: 'Italian Game',
    })
    await repo.deleteGame('lichess:abc')
  })

  it('leaves other games as stored', async () => {
    expect(await repo.upsertGames([{ ...game('1', 'fverona', 'alice', 'white'), pgn: 'x' }])).toBe(
      0,
    )
    expect((await repo.getGame('1'))?.pgn).toBe('')
  })
})

describe('SqliteGameRepository.listGames sort', () => {
  const sortGame = (
    id: string,
    endTime: number,
    rating: number | null,
    extra: Partial<Game> = {},
  ) => ({ ...game(id, 'fverona', `sorter-${id}`, 'white'), endTime, whiteRating: rating, ...extra })

  beforeAll(async () => {
    await repo.upsertGames([
      sortGame('s1', 10, 1500),
      sortGame('s2', 20, 1700),
      sortGame('s3', 30, null),
      // Black, so its rating is blackRating; and an unrated game, whose rating isn't shown.
      sortGame('s4', 40, 9999, {
        whiteUsername: 'sorter-s4',
        blackUsername: 'fverona',
        myColor: 'black',
        blackRating: 1600,
      }),
      sortGame('s5', 50, 2000, { rated: false }),
    ])
  })

  const ids = async (params: Parameters<typeof repo.listGames>[0]) =>
    (await repo.listGames({ search: 'sorter', ...params })).games.map((g) => g.id)

  it('sorts by date, newest first by default', async () => {
    expect(await ids({})).toEqual(['s5', 's4', 's3', 's2', 's1'])
    expect(await ids({ sort: 'date', dir: 'asc' })).toEqual(['s1', 's2', 's3', 's4', 's5'])
  })

  it('sorts by my rating, games without one last both ways', async () => {
    expect(await ids({ sort: 'rating', dir: 'desc' })).toEqual(['s2', 's4', 's1', 's5', 's3'])
    expect(await ids({ sort: 'rating', dir: 'asc' })).toEqual(['s1', 's4', 's2', 's5', 's3'])
  })

  it('pages the sorted order and keeps the total', async () => {
    const page = await repo.listGames({ search: 'sorter', sort: 'rating', limit: 2, offset: 2 })
    expect(page.games.map((g) => g.id)).toEqual(['s1', 's5'])
    expect(page.total).toBe(5)
  })

  it('lists every matching id, newest first', async () => {
    expect(await repo.listGameIds({ search: 'sorter' })).toEqual(['s5', 's4', 's3', 's2', 's1'])
    expect(await repo.listGameIds({ gameIds: [] })).toEqual([])
  })
})

describe('SqliteGameRepository lesson progress', () => {
  it('records a quiz completion once', async () => {
    await repo.markLessonQuizCompleted('quiz-lesson')
    await repo.markLessonQuizCompleted('quiz-lesson')
    expect((await repo.listLessonProgress())['quiz-lesson']).toEqual({
      quizCompleted: true,
      playWon: null,
    })
  })

  it('keeps the strongest Play win, full strength above any Elo', async () => {
    const best = async () => (await repo.listLessonProgress())['play-lesson'].playWon
    await repo.recordLessonPlayWin('play-lesson', 1400)
    await repo.recordLessonPlayWin('play-lesson', 1000)
    expect(await best()).toEqual({ elo: 1400 })
    await repo.recordLessonPlayWin('play-lesson', 1800)
    expect(await best()).toEqual({ elo: 1800 })
    await repo.recordLessonPlayWin('play-lesson', null)
    await repo.recordLessonPlayWin('play-lesson', 2500)
    expect(await best()).toEqual({ elo: null })
    expect((await repo.listLessonProgress())['play-lesson'].quizCompleted).toBe(false)
  })
})

describe('SqliteGameRepository vision runs', () => {
  it('stores runs and lists them oldest first', async () => {
    await repo.addVisionRun({
      mode: 'squares',
      answer: 'click',
      side: 'both',
      timeMode: 'time',
      score: 12,
      mistakes: 2,
      durationMs: 30000,
      missedSquares: [
        { square: 'e4', color: 'white' },
        { square: 'a1', color: 'black' },
      ],
    })
    await repo.addVisionRun({
      mode: 'game',
      answer: 'type',
      side: 'black',
      timeMode: 'streak',
      score: 7,
      mistakes: 1,
      durationMs: 41000,
      missedSquares: [{ square: 'f3', color: 'black' }],
    })
    const runs = await repo.listVisionRuns()
    expect(runs).toMatchObject([
      {
        mode: 'squares',
        answer: 'click',
        side: 'both',
        timeMode: 'time',
        score: 12,
        mistakes: 2,
        durationMs: 30000,
      },
      {
        mode: 'game',
        answer: 'type',
        side: 'black',
        timeMode: 'streak',
        score: 7,
        mistakes: 1,
        durationMs: 41000,
      },
    ])
    expect(Date.parse(runs[0].createdAt)).not.toBeNaN()
    expect(await repo.listVisionMisses()).toEqual([
      { mode: 'squares', answer: 'click', square: 'e4', color: 'white' },
      { mode: 'squares', answer: 'click', square: 'a1', color: 'black' },
      { mode: 'game', answer: 'type', square: 'f3', color: 'black' },
    ])
  })

  it('lists the recent runs whose misses are squares, newest first, up to a limit', async () => {
    const base = { timeMode: 'streak', score: 4, mistakes: 1, durationMs: 5000 } as const
    // Neither counts, nor uses up the limit.
    await repo.addVisionRun({
      ...base,
      mode: 'color',
      answer: 'click',
      side: 'white',
      missedSquares: [{ square: 'h1', color: 'white' }],
    })
    for (const mode of ['attacks', 'forcing'] as const) {
      await repo.addVisionRun({
        ...base,
        mode,
        answer: 'click',
        side: 'white',
        missedSquares: [],
      })
    }
    await repo.addVisionRun({
      ...base,
      mode: 'game',
      answer: 'click',
      side: 'white',
      missedSquares: [],
    })
    await repo.addVisionRun({
      ...base,
      mode: 'weak',
      answer: 'click',
      side: 'white',
      mistakes: 0,
      missedSquares: [],
    })
    const weak = { answer: 'click', side: 'white', prompts: 4, misses: [] }
    const game = {
      answer: 'type',
      side: 'black',
      prompts: 8,
      misses: [{ square: 'f3', color: 'black' }],
    }
    expect(await repo.listRecentMissRuns(2)).toEqual([weak, game])
    const all = await repo.listRecentMissRuns(10)
    expect(all).toHaveLength(3)
    expect(all[2]).toMatchObject({ side: 'both', prompts: 14 })
    expect(all[2].misses).toHaveLength(2)
  })
})

describe('SqliteGameRepository symbol runs', () => {
  it('stores runs oldest first with their answers, and resets both', async () => {
    await repo.addSymbolRun({
      mode: 'rate',
      format: 'set',
      setSize: 10,
      score: 12,
      answered: 10,
      correct: 6,
      answers: [
        { asked: 'blunder', given: 'inaccuracy' },
        { asked: 'fine', given: 'fine' },
      ],
    })
    await repo.addSymbolRun({
      mode: 'eval',
      format: 'streak',
      setSize: null,
      score: 9,
      answered: 6,
      correct: 4,
      answers: [{ asked: '=', given: '⩲' }],
    })
    const runs = await repo.listSymbolRuns()
    expect(runs).toMatchObject([
      { mode: 'rate', format: 'set', setSize: 10, score: 12, answered: 10, correct: 6 },
      { mode: 'eval', format: 'streak', setSize: null, score: 9, answered: 6, correct: 4 },
    ])
    expect(Date.parse(runs[0].createdAt)).not.toBeNaN()
    expect(await repo.listSymbolAnswers()).toEqual([
      { mode: 'rate', asked: 'blunder', given: 'inaccuracy' },
      { mode: 'rate', asked: 'fine', given: 'fine' },
      { mode: 'eval', asked: '=', given: '⩲' },
    ])
    await repo.resetSymbolRuns()
    expect(await repo.listSymbolRuns()).toEqual([])
    expect(await repo.listSymbolAnswers()).toEqual([])
  })
})

describe('SqliteGameRepository.resetVisionRuns', () => {
  it('deletes every run and its misses', async () => {
    await repo.addVisionRun({
      mode: 'piece',
      answer: 'click',
      side: 'white',
      timeMode: 'streak',
      score: 3,
      mistakes: 1,
      durationMs: 9000,
      missedSquares: [{ square: 'h8', color: 'white' }],
    })
    await repo.resetVisionRuns()
    expect(await repo.listVisionRuns()).toEqual([])
    expect(await repo.listVisionMisses()).toEqual([])
  })
})

describe('SqliteGameRepository accounts', () => {
  it("saves, replaces and backfills a site's account", async () => {
    expect(await repo.getAccount('chesscom')).toBeUndefined()
    const account = {
      site: 'chesscom' as const,
      username: 'FVerona',
      playerId: null,
      syncFrom: '2026-06',
      addedAt: '2026-12-01T00:00:00.000Z',
    }
    await repo.saveAccount(account)
    await repo.saveAccount({ ...account, site: 'lichess', username: 'fv', syncFrom: null })
    expect(await repo.getAccount('chesscom')).toEqual(account)

    // Only for the same name, and only while unknown.
    await repo.setAccountPlayerId('chesscom', 'someone-else', 7)
    expect((await repo.getAccount('chesscom'))?.playerId).toBeNull()
    await repo.setAccountPlayerId('chesscom', 'FVerona', 42)
    await repo.setAccountPlayerId('chesscom', 'FVerona', 43)
    expect((await repo.getAccount('chesscom'))?.playerId).toBe(42)

    await repo.saveAccount({ ...account, username: 'Other', playerId: 9, syncFrom: null })
    expect(await repo.listAccounts()).toEqual([
      { ...account, username: 'Other', playerId: 9, syncFrom: null },
      { ...account, site: 'lichess', username: 'fv', syncFrom: null },
    ])
  })
})

describe('SqliteGameRepository app state', () => {
  it('reads back what was set, and replaces it', async () => {
    expect(await repo.getAppState('onboarding_step')).toBeUndefined()
    await repo.setAppState('onboarding_step', 'sync')
    await repo.setAppState('onboarding_step', 'next')
    expect(await repo.getAppState('onboarding_step')).toBe('next')
  })

  it('lists one prefix, and adds without replacing', async () => {
    await repo.setAppState('setting.theme', 'light')
    await repo.addAppState('setting.', { theme: 'dark', pieceSet: 'merida' })
    await repo.addAppState('setting.', {})
    expect(await repo.listAppState('setting.')).toEqual({ theme: 'light', pieceSet: 'merida' })
  })
})

describe('SqliteGameRepository account changes', () => {
  // Its own database, with the foreign keys the app turns on, so deletes cascade as they do there.
  // A fresh module too: ensureSchema() runs once per module, for whichever database came first.
  async function freshRepo() {
    vi.resetModules()
    const { SqliteGameRepository } = await import('@/lib/db/sqlite/repository')
    return new SqliteGameRepository(await testDb())
  }
  const card = (gameId: string) => ({
    gameId,
    sourceType: 'blunder' as const,
    ply: 1,
    dueAt: 'x',
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lastReviewedAt: null,
    createdAt: 'x',
  })
  const account = {
    site: 'chesscom' as const,
    username: 'Old',
    playerId: 1,
    syncFrom: null,
    addedAt: 'x',
  }

  // Without its account row, the site's games were synced before accounts were stored.
  async function seed({ withAccount = true } = {}) {
    const r = await freshRepo()
    const practice = (id: string, source: string) => ({
      ...game(id, 'old', 'bot', 'white'),
      archiveYm: 'practice',
      practiceOf: { gameId: source, ply: 0 },
    })
    await r.upsertGames([
      { ...game('synced', 'OLD', 'x', 'white'), favorite: true, note: 'n' },
      game('synced2', 'y', 'old', 'black'),
      { ...game('pasted', 'old', 'z', 'white'), archiveYm: 'manual' },
      { ...game('lichess', 'old', 'w', 'white'), site: 'lichess', archiveYm: 'lichess:2026-09' },
    ])
    await r.upsertGames([practice('p-synced', 'synced'), practice('p-pasted', 'pasted')])
    for (const id of ['synced', 'p-synced', 'pasted']) {
      await r.saveGameAnalysis({ gameId: id, evals: [], analyzedAt: 'a' })
    }
    await r.upsertDrillCard(card('synced'))
    await r.upsertDrillCard(card('pasted'))
    for (const id of ['synced', 'pasted']) {
      await r.recordDrillAnswer(card(id), card(id), {
        day: '2026-12-01',
        previousDay: null,
        correct: true,
      })
    }
    await r.addRepertoireNode({
      id: 'n',
      color: 'white',
      parentId: null,
      ply: 1,
      moveSan: 'e4',
      fen: 'f',
      createdAt: 'x',
    })
    await r.markArchiveSynced('2026-09', 'complete', 2)
    await r.markArchiveSynced('lichess:2026-09', 'complete', 1)
    if (withAccount) await r.saveAccount(account)
    return r
  }

  it("counts what a site's synced games take with them", async () => {
    const r = await seed()
    expect(await r.countSiteSyncedGameData('chesscom')).toEqual({
      games: 2,
      analyses: 2,
      drillCards: 1,
      favorites: 1,
      notes: 1,
      practiceGames: 1,
    })
    expect(await r.countManualGameData(['chesscom', 'lichess'])).toMatchObject({
      games: 1,
      analyses: 1,
      drillCards: 1,
      practiceGames: 1,
    })
    expect((await r.countManualGameData([])).games).toBe(0)
  })

  it("deletes only the site's synced games and sync state, then saves the new account", async () => {
    const r = await seed()
    const next = { ...account, username: 'New', playerId: 2, syncFrom: '2026-06' }
    await r.replaceSiteAccount('chesscom', next)

    const ids = (await r.listAllGames()).map((g) => g.id).sort()
    expect(ids).toEqual(['lichess', 'pasted'])
    expect((await r.listPracticeGames('pasted')).map((g) => g.id)).toEqual(['p-pasted'])
    expect(await r.getGame('p-synced')).toBeUndefined()
    expect(await r.getGameAnalysis('synced')).toBeUndefined()
    expect(await r.getGameAnalysis('pasted')).toBeDefined()
    expect((await r.listDrillCards()).map((c) => c.gameId)).toEqual(['pasted'])
    expect(await r.listDrillReviewDays()).toEqual(['2026-12-01'])
    expect(await r.listDrillReviews('2026-12-01')).toHaveLength(2)
    expect(await r.listRepertoireNodes('white')).toHaveLength(1)
    expect((await r.getArchiveSyncStatus()).map((s) => s.archiveYm)).toEqual(['lichess:2026-09'])
    expect(await r.getAccount('chesscom')).toEqual(next)
  })

  it("removes a site's account and Lichess's sync state by its prefix", async () => {
    const r = await seed()
    await r.saveAccount({ ...account, site: 'lichess', username: 'old' })
    await r.replaceSiteAccount('lichess', null)
    expect(await r.getAccount('lichess')).toBeUndefined()
    expect(await r.getGame('lichess')).toBeUndefined()
    expect((await r.getArchiveSyncStatus()).map((s) => s.archiveYm)).toEqual(['2026-09'])
  })

  it('renames the user in every game of the site, whatever the casing', async () => {
    const r = await seed()
    await r.upsertGames([
      { ...game('nm-r', 'Old', 'z', 'white'), isMine: false, archiveYm: 'manual' },
    ])
    await r.renameSiteAccount('chesscom', 'Old', { ...account, username: 'Renamed' })
    expect((await r.listGames({ search: 'RENAMED' })).games.map((g) => g.id)).toEqual(['nm-r'])
    expect((await r.listGames({ search: 'old' })).total).toBe(0)
    expect((await r.getGame('synced'))?.whiteUsername).toBe('Renamed')
    expect((await r.getGame('synced2'))?.blackUsername).toBe('Renamed')
    expect((await r.getGame('pasted'))?.whiteUsername).toBe('Renamed')
    expect((await r.getGame('synced2'))?.whiteUsername).toBe('y')
    expect((await r.getGame('lichess'))?.whiteUsername).toBe('old')
    expect((await r.getAccount('chesscom'))?.username).toBe('Renamed')
    expect(await r.countSiteSyncedGameData('chesscom')).toMatchObject({ games: 2 })
  })

  it('deletes manual games of the chosen sites only', async () => {
    const r = await seed()
    await r.upsertGames([
      { ...game('pasted-l', 'old', 'z', 'white'), site: 'lichess', archiveYm: 'manual' },
    ])
    expect(await r.deleteManualGames(['chesscom'])).toBe(1)
    expect(await r.getGame('pasted')).toBeUndefined()
    expect(await r.getGame('p-pasted')).toBeUndefined()
    expect(await r.getGame('pasted-l')).toBeDefined()
    expect(await r.listDrillReviews('2026-12-01')).toHaveLength(2)
    expect(await r.getGame('synced')).toBeDefined()
  })

  const step = { key: 'onboarding_step', value: 'preferences' }

  it("onboarding keeps and renames the site's games for the same account", async () => {
    const r = await seed({ withAccount: false })
    const renamed = { ...account, username: 'Renamed' }
    expect(
      await r.saveOnboardingAccounts(
        [{ account: renamed, previous: { username: 'old', keep: true } }],
        step,
      ),
    ).toBe(true)
    expect((await r.getGame('synced'))?.whiteUsername).toBe('Renamed')
    expect((await r.getArchiveSyncStatus()).map((s) => s.archiveYm)).toContain('2026-09')
    expect(await r.getAccount('chesscom')).toEqual(renamed)
    expect(await r.getAppState('onboarding_step')).toBe('preferences')
  })

  it("onboarding deletes the site's synced games and sync state for another account", async () => {
    const r = await seed({ withAccount: false })
    const other = { ...account, username: 'Other', syncFrom: '2026-06' }
    await r.saveOnboardingAccounts(
      [{ account: other, previous: { username: 'old', keep: false } }],
      step,
    )
    expect((await r.listAllGames()).map((g) => g.id).sort()).toEqual(['lichess', 'pasted'])
    expect((await r.getArchiveSyncStatus()).map((s) => s.archiveYm)).toEqual(['lichess:2026-09'])
    expect(await r.getAccount('chesscom')).toEqual(other)
  })

  it('onboarding saves nothing once an account is set', async () => {
    const r = await seed()
    const other = { ...account, site: 'lichess' as const, username: 'other' }
    expect(await r.saveOnboardingAccounts([{ account: other, previous: null }], step)).toBe(false)
    expect(await r.getAccount('lichess')).toBeUndefined()
    expect(await r.getAppState('onboarding_step')).toBeUndefined()
  })

  it("finds the user's name in the site's newest synced game", async () => {
    const r = await seed()
    await r.upsertGames([{ ...game('newest', 'x', 'Latest', 'black'), endTime: 99 }])
    expect(await r.latestSyncedUsername('chesscom')).toBe('Latest')
    expect(await (await freshRepo()).latestSyncedUsername('chesscom')).toBeUndefined()
  })
})

describe('SqliteGameRepository.saveOnboardingAccounts', () => {
  const base = { playerId: null, syncFrom: '2026-06', addedAt: 'x' }
  const step = { key: 'onboarding_step', value: 'preferences' }
  // Its own database: other tests here set accounts and the step on the shared one.
  let repo: SqliteGameRepository
  beforeEach(async () => {
    // A fresh module too: the schema is created once per module.
    vi.resetModules()
    const { SqliteGameRepository } = await import('@/lib/db/sqlite/repository')
    repo = new SqliteGameRepository(await testDb())
  })

  it('saves every account and the step, or nothing when one fails', async () => {
    await expect(
      repo.saveOnboardingAccounts(
        [
          { account: { ...base, site: 'chesscom', username: 'half' }, previous: null },
          // NOT NULL username: the second insert fails, so the first rolls back.
          {
            account: { ...base, site: 'lichess', username: null as unknown as string },
            previous: null,
          },
        ],
        step,
      ),
    ).rejects.toThrow()
    expect(await repo.getAccount('chesscom')).toBeUndefined()
    expect(await repo.getAppState('onboarding_step')).toBeUndefined()
    expect(
      await repo.saveOnboardingAccounts(
        [
          { account: { ...base, site: 'chesscom', username: 'both-c' }, previous: null },
          { account: { ...base, site: 'lichess', username: 'both-l' }, previous: null },
        ],
        step,
      ),
    ).toBe(true)
    expect((await repo.getAccount('lichess'))?.username).toBe('both-l')
    expect(await repo.getAppState('onboarding_step')).toBe('preferences')
  })

  it('leaves a stored step alone, so a finished onboarding stays done', async () => {
    await repo.setAppState('onboarding_step', 'done')
    await repo.saveOnboardingAccounts(
      [{ account: { ...base, site: 'chesscom', username: 'again' }, previous: null }],
      step,
    )
    expect(await repo.getAppState('onboarding_step')).toBe('done')
  })
})
