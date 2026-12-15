import { describe, expect, it } from 'vitest'
import type { VisionRun } from '@/lib/types'
import { buildMissedSquares, buildVisionStats, visionSummary } from '@/lib/visionStats'

let nextId = 1
function run(partial: Partial<VisionRun>): VisionRun {
  const id = nextId++
  return {
    id,
    mode: 'squares',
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
  it('lists every mode × time mode, empty ones included', () => {
    const stats = buildVisionStats([])
    // Four modes × (three time trial lengths + streak).
    expect(stats).toHaveLength(16)
    expect(stats[0]).toMatchObject({
      mode: 'squares',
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
    const time = stats.find((c) => c.mode === 'squares' && c.timeMode === 'time')
    expect(time).toMatchObject({ runs: 3, best: 14, last: 12, recentAverage: 12 })
    expect(time?.series.map((p) => p.score)).toEqual([10, 14, 12])
    expect(stats.find((c) => c.mode === 'squares' && c.timeMode === 'streak')?.best).toBe(30)
  })

  it('keeps each time trial length apart', () => {
    const stats = buildVisionStats([run({ score: 9 }), run({ score: 25, durationMs: 180000 })])
    const best = (ms: number) =>
      stats.find((c) => c.mode === 'squares' && c.timeLimitMs === ms)?.best
    expect(best(30000)).toBe(9)
    expect(best(60000)).toBeNull()
    expect(best(180000)).toBe(25)
  })

  it('averages only the last ten runs', () => {
    const runs = [run({ score: 100 }), ...Array.from({ length: 10 }, () => run({ score: 5 }))]
    expect(buildVisionStats(runs)[0].recentAverage).toBe(5)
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
  it('has squares and piece modes from each side, empty ones included', () => {
    const empty = { total: 0, counts: {}, max: 0, mostMissed: [] }
    expect(buildMissedSquares([])).toEqual([
      { mode: 'squares', color: 'white', ...empty },
      { mode: 'squares', color: 'black', ...empty },
      { mode: 'piece', color: 'white', ...empty },
      { mode: 'piece', color: 'black', ...empty },
    ])
  })

  it('counts misses per square, mode and side, most missed first', () => {
    const [squares, squaresBlack, piece] = buildMissedSquares([
      { mode: 'squares', square: 'e4', color: 'white' },
      { mode: 'squares', square: 'b7', color: 'white' },
      { mode: 'squares', square: 'e4', color: 'white' },
      { mode: 'squares', square: 'a2', color: 'white' },
      { mode: 'squares', square: 'e4', color: 'black' },
      { mode: 'piece', square: 'h1', color: 'white' },
      { mode: 'game', square: 'd4', color: 'white' },
    ])
    expect(squares.total).toBe(4)
    expect(squares.max).toBe(2)
    expect(squares.counts).toEqual({ e4: 2, b7: 1, a2: 1 })
    expect(squares.mostMissed).toEqual([
      { square: 'e4', count: 2 },
      { square: 'a2', count: 1 },
      { square: 'b7', count: 1 },
    ])
    expect(squaresBlack.counts).toEqual({ e4: 1 })
    expect(piece.counts).toEqual({ h1: 1 })
  })

  it('lists at most five squares', () => {
    const misses = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6'].map((square) => ({
      mode: 'squares' as const,
      square,
      color: 'white' as const,
    }))
    expect(buildMissedSquares(misses)[0].mostMissed).toHaveLength(5)
  })
})
