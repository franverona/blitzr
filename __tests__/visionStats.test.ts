import { describe, expect, it } from 'vitest'
import type { VisionMiss, VisionRun } from '@/lib/types'
import {
  buildMissedSquares,
  buildVisionStats,
  visionModeName,
  visionSummary,
} from '@/lib/visionStats'

let nextId = 1
function run(partial: Partial<VisionRun>): VisionRun {
  const id = nextId++
  return {
    id,
    mode: 'squares',
    answer: 'click',
    side: 'white',
    timeMode: 'time',
    score: 0,
    mistakes: 0,
    durationMs: 30000,
    createdAt: new Date(Date.UTC(2026, 0, id)).toISOString(),
    ...partial,
  }
}

describe('buildVisionStats', () => {
  it('lists every mode × answer × time mode, empty ones included', () => {
    const stats = buildVisionStats([])
    // Five modes × two answers, plus color, attacks and forcing modes' one × (three time trial lengths + streak).
    expect(stats).toHaveLength(52)
    expect(stats[0]).toMatchObject({
      mode: 'squares',
      answer: 'click',
      timeMode: 'time',
      timeLimitMs: 30000,
      runs: 0,
      best: null,
    })
  })

  it('groups by mode and time mode, whatever the side', () => {
    const stats = buildVisionStats([
      run({ score: 10 }),
      run({ score: 14, side: 'black' }),
      run({ score: 12 }),
      run({ score: 30, timeMode: 'streak' }),
    ])
    const time = stats.find(
      (c) => c.mode === 'squares' && c.answer === 'click' && c.timeMode === 'time',
    )
    expect(time).toMatchObject({ runs: 3, best: 14, last: 12, recentAverage: 12 })
    expect(time?.series.map((p) => p.score)).toEqual([10, 14, 12])
    expect(
      stats.find((c) => c.mode === 'squares' && c.answer === 'click' && c.timeMode === 'streak')
        ?.best,
    ).toBe(30)
  })

  it('keeps clicking and typing apart', () => {
    const stats = buildVisionStats([run({ score: 9 }), run({ score: 4, answer: 'type' })])
    const best = (answer: string) =>
      stats.find((c) => c.mode === 'squares' && c.answer === answer && c.timeLimitMs === 30000)
        ?.best
    expect(best('click')).toBe(9)
    expect(best('type')).toBe(4)
  })

  it('keeps each time trial length apart', () => {
    const stats = buildVisionStats([run({ score: 9 }), run({ score: 25, durationMs: 180000 })])
    const best = (ms: number) =>
      stats.find((c) => c.mode === 'squares' && c.answer === 'click' && c.timeLimitMs === ms)?.best
    expect(best(30000)).toBe(9)
    expect(best(60000)).toBeNull()
    expect(best(180000)).toBe(25)
  })

  it('groups color runs on their own, by length and streak', () => {
    const color = buildVisionStats([
      run({ score: 9 }),
      run({ mode: 'color', score: 20 }),
      run({ mode: 'color', score: 31, durationMs: 60000 }),
      run({ mode: 'color', score: 7, timeMode: 'streak', durationMs: 5000 }),
    ]).filter((c) => c.mode === 'color')
    expect(color.map((c) => [c.answer, c.timeMode, c.timeLimitMs, c.best])).toEqual([
      ['click', 'time', 30000, 20],
      ['click', 'time', 60000, 31],
      ['click', 'time', 180000, null],
      ['click', 'streak', null, 7],
    ])
  })

  it('averages only the last ten runs', () => {
    const runs = [run({ score: 100 }), ...Array.from({ length: 10 }, () => run({ score: 5 }))]
    expect(buildVisionStats(runs)[0].recentAverage).toBe(5)
  })
})

describe('weak-squares runs', () => {
  it("keep their own bests and heatmaps, apart from Find the square's", () => {
    const stats = buildVisionStats([run({ score: 18 }), run({ mode: 'weak', score: 25 })])
    expect(stats.filter((c) => c.runs > 0).map((c) => [c.mode, c.best])).toEqual([
      ['squares', 18],
      ['weak', 25],
    ])
    const missed = buildMissedSquares([
      { mode: 'weak', answer: 'click', square: 'c6', color: 'white' },
    ])
    expect(missed.filter((m) => m.total > 0).map((m) => m.mode)).toEqual(['weak'])
  })
})

describe('visionModeName', () => {
  it('has a name for color mode whichever answer is picked', () => {
    expect(visionModeName('color', 'type')).toBe(visionModeName('color', 'click'))
    expect(visionModeName('squares', 'type')).not.toBe(visionModeName('squares', 'click'))
  })
})

describe('visionSummary', () => {
  const now = new Date(2026, 0, 20, 9, 0)
  const at = (day: number, hour = 12) => new Date(2026, 0, day, hour).toISOString()

  it('is null before the first run', () => {
    expect(visionSummary([], now)).toBeNull()
  })

  it('counts local calendar days since the latest run', () => {
    expect(visionSummary([run({ createdAt: at(20, 0) })], now)?.daysSinceLastRun).toBe(0)
    expect(visionSummary([run({ createdAt: at(19, 23) })], now)?.daysSinceLastRun).toBe(1)
    expect(
      visionSummary([run({ createdAt: at(18) }), run({ createdAt: at(10) })], now)
        ?.daysSinceLastRun,
    ).toBe(2)
  })

  it('picks the category with the most runs, with its best score', () => {
    const summary = visionSummary(
      [
        run({ score: 9, createdAt: at(1) }),
        run({ score: 14, createdAt: at(2) }),
        run({ mode: 'game', timeMode: 'streak', score: 40, createdAt: at(3) }),
      ],
      now,
    )
    expect(summary?.mostPlayed).toMatchObject({
      mode: 'squares',
      timeMode: 'time',
      timeLimitMs: 30000,
      runs: 2,
      best: 14,
    })
  })

  it('keeps time trial lengths apart and breaks ties by the latest run', () => {
    const summary = visionSummary(
      [
        run({ score: 9, createdAt: at(1) }),
        run({ score: 30, durationMs: 60000, createdAt: at(2) }),
      ],
      now,
    )
    expect(summary?.mostPlayed).toMatchObject({ timeLimitMs: 60000, runs: 1, best: 30 })
  })
})

describe('buildMissedSquares', () => {
  const miss = (
    mode: VisionMiss['mode'],
    square: string,
    color: VisionMiss['color'] = 'white',
    answer: VisionMiss['answer'] = 'click',
  ): VisionMiss => ({ mode, answer, square, color })

  it('has every mode and answer whose misses are squares, from each side', () => {
    const empty = { total: 0, counts: {}, max: 0, mostMissed: [] }
    const both = (mode: string, answer: string) => [
      { mode, answer, color: 'white', ...empty },
      { mode, answer, color: 'black', ...empty },
    ]
    // Clicking in a game mode misses a move, and an attacks one a piece's reach, not a square.
    expect(buildMissedSquares([])).toEqual([
      ...both('squares', 'click'),
      ...both('squares', 'type'),
      ...both('weak', 'click'),
      ...both('weak', 'type'),
      ...both('piece', 'click'),
      ...both('piece', 'type'),
      ...both('game', 'type'),
      ...both('middlegame', 'type'),
      ...both('color', 'click'),
    ])
  })

  it('counts misses per square, mode, answer and side, most missed first', () => {
    const stats = buildMissedSquares([
      miss('squares', 'e4'),
      miss('squares', 'b7'),
      miss('squares', 'e4'),
      miss('squares', 'a2'),
      miss('squares', 'e4', 'black'),
      miss('squares', 'c3', 'white', 'type'),
      miss('piece', 'h1'),
      miss('game', 'd4', 'black', 'type'),
    ])
    const of = (mode: string, answer: string, color: string) =>
      stats.find((m) => m.mode === mode && m.answer === answer && m.color === color)!
    const squares = of('squares', 'click', 'white')
    expect(squares.total).toBe(4)
    expect(squares.max).toBe(2)
    expect(squares.counts).toEqual({ e4: 2, b7: 1, a2: 1 })
    expect(squares.mostMissed).toEqual([
      { square: 'e4', count: 2 },
      { square: 'a2', count: 1 },
      { square: 'b7', count: 1 },
    ])
    expect(of('squares', 'click', 'black').counts).toEqual({ e4: 1 })
    expect(of('squares', 'type', 'white').counts).toEqual({ c3: 1 })
    expect(of('piece', 'click', 'white').counts).toEqual({ h1: 1 })
    expect(of('game', 'type', 'black').counts).toEqual({ d4: 1 })
  })

  it('lists at most five squares', () => {
    const misses = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'].map((square) => miss('squares', square))
    expect(buildMissedSquares(misses)[0].mostMissed).toHaveLength(5)
  })
})
