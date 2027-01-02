import { describe, expect, it } from 'vitest'
import { buildAccuracyTrend, recentAccuracy, rollingAverage } from '@/lib/accuracyTrend'
import type { AccuracyTrendPoint, Game, GameAccuracy } from '@/lib/types'

function makeGame(overrides: Partial<Game>): Game {
  return {
    id: Math.random().toString(36).slice(2),
    url: '',
    pgn: '',
    movesSan: ['e4', 'e5'],
    initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    finalFen: null,
    timeControl: '180',
    timeClass: 'blitz',
    rules: 'chess',
    rated: true,
    endTime: 0,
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

function point(overrides: Partial<AccuracyTrendPoint>): AccuracyTrendPoint {
  return { gameId: 'g', endTime: 0, accuracy: 100, blunders: 0, gameLabel: '', ...overrides }
}

function accuracy(value: number): GameAccuracy {
  return { accuracy: value, mistakes: 0, blunders: 0 }
}

describe('buildAccuracyTrend', () => {
  it('sorts by endTime oldest first regardless of input order', () => {
    const newer = makeGame({ endTime: 200 })
    const older = makeGame({ endTime: 100 })
    const trend = buildAccuracyTrend([newer, older], {
      [newer.id]: accuracy(90),
      [older.id]: accuracy(80),
    })
    expect(trend.map((p) => [p.gameId, p.accuracy])).toEqual([
      [older.id, 80],
      [newer.id, 90],
    ])
  })

  it("carries each game's blunder count", () => {
    const game = makeGame({})
    const trend = buildAccuracyTrend([game], {
      [game.id]: { accuracy: 75, mistakes: 1, blunders: 3 },
    })
    expect(trend[0].blunders).toBe(3)
  })

  it('skips games without an accuracy', () => {
    const unanalyzed = makeGame({})
    const analyzed = makeGame({})
    const trend = buildAccuracyTrend([unanalyzed, analyzed], { [analyzed.id]: accuracy(70) })
    expect(trend.map((p) => p.gameId)).toEqual([analyzed.id])
  })
})

describe('rollingAverage', () => {
  it('averages exactly the trailing window once enough points exist', () => {
    const points = [10, 20, 30, 40].map((accuracy) => point({ accuracy }))
    expect(rollingAverage(points, 'accuracy', 2)).toEqual([10, 15, 25, 35])
  })

  it('shrinks the window for the first points instead of leaving them undefined', () => {
    const points = [point({ accuracy: 50 })]
    expect(rollingAverage(points, 'accuracy', 10)).toEqual([50])
  })

  it('averages blunder counts to one decimal', () => {
    const points = [0, 1, 1, 3].map((blunders) => point({ blunders }))
    expect(rollingAverage(points, 'blunders', 3)).toEqual([0, 0.5, 0.7, 1.7])
  })
})

describe('recentAccuracy', () => {
  const now = new Date('2026-10-19T12:00:00Z')
  const at = (daysAgo: number, accuracy: number) => ({
    gameId: `${daysAgo}`,
    endTime: now.getTime() / 1000 - daysAgo * 86400,
    accuracy,
    blunders: 0,
    gameLabel: '',
  })

  it('compares the last 7 days with every game', () => {
    expect(recentAccuracy([at(30, 60), at(10, 70), at(2, 80), at(1, 85)], now)).toEqual({
      recent: 82.5,
      recentGames: 2,
      overall: 73.8,
    })
  })

  it('is null without games', () => {
    expect(recentAccuracy([at(30, 60)], now)).toEqual({ recent: null, recentGames: 0, overall: 60 })
    expect(recentAccuracy([], now).overall).toBeNull()
  })
})
