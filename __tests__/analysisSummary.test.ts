import { describe, expect, it } from 'vitest'
import {
  ANALYSIS_SUMMARY_VERSION,
  isSummaryFresh,
  summarizeAnalysis,
  summaryAccuracy,
  summaryDrillCandidates,
} from '@/lib/analysisSummary'
import { findBlunderCandidates, findMissedMateCandidates, findPunishCandidates } from '@/lib/drill'
import { summarizeMoveQuality } from '@/lib/moveQuality'
import type { Game, GameAnalysis, PositionEval } from '@/lib/types'

function makeGame(overrides: Partial<Game>): Game {
  return {
    id: 'g1',
    url: '',
    pgn: '',
    movesSan: ['e4', 'e5', 'Nf3', 'Nc6'],
    initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    finalFen: null,
    timeControl: '180',
    timeClass: 'blitz',
    rules: 'chess',
    rated: true,
    endTime: 1_700_000_000,
    whiteUsername: 'me',
    whiteRating: null,
    whiteResult: 'win',
    blackUsername: 'opp',
    blackRating: null,
    blackResult: 'checkmated',
    myColor: 'white',
    myResult: 'win',
    isMine: true,
    ecoCode: null,
    ecoName: null,
    ecoUrl: null,
    archiveYm: '2023-11',
    site: 'chesscom',
    createdAt: '',
    ...overrides,
  }
}

const cp = (value: number): PositionEval => ({ cp: value, mate: null, bestMove: null })
const mate = (moves: number): PositionEval => ({ cp: null, mate: moves, bestMove: null })
const withBest = (evaluation: PositionEval): PositionEval => ({
  ...evaluation,
  bestMove: { from: 'a1', to: 'a2', san: 'Ra2', bestLine: [] },
})
const analysis = (gameId: string, evals: PositionEval[]): GameAnalysis => ({
  gameId,
  evals,
  analyzedAt: '2026-12-20T10:00:00.000Z',
})

// One game per kind of drill card, as in drill.test.ts.
const blunderGame = makeGame({ id: 'blunder', movesSan: ['e4', 'Nf6??', 'Qh5??'] })
const punishGame = makeGame({ id: 'punish', movesSan: ['e4', 'f6', 'd4'] })
const mateGame = makeGame({ id: 'mate' })
const analyses = new Map<string, GameAnalysis>([
  ['blunder', analysis('blunder', [cp(0), withBest(cp(10)), withBest(cp(250)), cp(-50)])],
  ['punish', analysis('punish', [cp(20), cp(30), withBest(cp(400)), cp(250)])],
  ['mate', analysis('mate', [cp(20), mate(3), withBest(mate(2)), cp(800)])],
])
const games = [blunderGame, punishGame, mateGame]

describe('summarizeAnalysis', () => {
  it("stores the own side's accuracy and counts, as summarizeMoveQuality() gives them", () => {
    for (const myColor of ['white', 'black'] as const) {
      const game = { ...blunderGame, myColor }
      const a = analyses.get('blunder')!
      const quality = summarizeMoveQuality(a.evals, game.movesSan!, game.initialFen)[myColor]
      const summary = summarizeAnalysis(game, a)
      expect(summaryAccuracy(summary)).toEqual({
        accuracy: quality.accuracy,
        mistakes: quality.counts.mistake,
        blunders: quality.counts.blunder,
      })
      expect(summary).toMatchObject({
        gameId: 'blunder',
        analyzedAt: a.analyzedAt,
        movesCount: 3,
        myColor,
        version: ANALYSIS_SUMMARY_VERSION,
      })
    }
  })

  it('has no accuracy for a game the user never moved in', () => {
    const timedOut = makeGame({ myColor: 'black', movesSan: ['e4'] })
    const summary = summarizeAnalysis(timedOut, analysis('g1', [cp(0), cp(30)]))
    expect(summary.accuracy).toBeNull()
    expect(summaryAccuracy(summary)).toBeNull()
  })
})

describe('summaryDrillCandidates', () => {
  it('gives the same candidates, in the same order, as the drill finders', () => {
    const summaries = new Map(games.map((g) => [g.id, summarizeAnalysis(g, analyses.get(g.id)!)]))
    const expected = [
      ...findBlunderCandidates(games, analyses),
      ...findPunishCandidates(games, analyses),
      ...findMissedMateCandidates(games, analyses),
    ]
    expect(expected.map((c) => c.sourceType)).toEqual(['blunder', 'punish', 'mate'])
    expect(summaryDrillCandidates(games, summaries)).toEqual(expected)
  })

  it('skips games without a summary', () => {
    const summaries = new Map([['punish', summarizeAnalysis(punishGame, analyses.get('punish')!)]])
    expect(summaryDrillCandidates(games, summaries)).toEqual([
      { gameId: 'punish', sourceType: 'punish', ply: 3 },
    ])
  })
})

describe('isSummaryFresh', () => {
  const a = analyses.get('blunder')!
  const summary = summarizeAnalysis(blunderGame, a)

  it('holds while the analysis, moves, color and version match', () => {
    expect(isSummaryFresh(summary, blunderGame, a.analyzedAt)).toBe(true)
  })

  it('fails on a newer analysis, a refreshed game, another color or an older version', () => {
    expect(isSummaryFresh(summary, blunderGame, '2026-12-21T10:00:00.000Z')).toBe(false)
    const longer = { ...blunderGame, movesSan: [...blunderGame.movesSan!, 'Nc6'] }
    expect(isSummaryFresh(summary, longer, a.analyzedAt)).toBe(false)
    expect(isSummaryFresh(summary, { ...blunderGame, myColor: 'black' }, a.analyzedAt)).toBe(false)
    expect(isSummaryFresh({ ...summary, version: 0 }, blunderGame, a.analyzedAt)).toBe(false)
  })
})
