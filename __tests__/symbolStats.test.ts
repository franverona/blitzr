import { describe, expect, it } from 'vitest'
import {
  buildSymbolConfusion,
  buildSymbolStats,
  symbolCategoryKey,
  symbolSummary,
  topConfusion,
} from '@/lib/symbolStats'
import type { SymbolAnswerRow, SymbolRun } from '@/lib/types'

let id = 0
const run = (overrides: Partial<SymbolRun>): SymbolRun => ({
  id: ++id,
  mode: 'rate',
  format: 'set',
  setSize: 10,
  score: 10,
  answered: 10,
  correct: 5,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
})

describe('buildSymbolStats', () => {
  it('lists every mode × set length and streak, in order, empty ones included', () => {
    expect(buildSymbolStats([]).map((c) => symbolCategoryKey(c.mode, c.format, c.setSize))).toEqual(
      ['rate', 'side', 'eval'].flatMap((m) => [`${m}:set:10`, `${m}:set:20`, `${m}:streak`]),
    )
  })

  it('keeps set lengths apart and sums each category oldest first', () => {
    const stats = buildSymbolStats([
      run({ score: 14, createdAt: '2026-12-02T10:00:00.000Z' }),
      run({ score: 8, createdAt: '2026-12-01T10:00:00.000Z' }),
      run({ setSize: 20, answered: 20, score: 30 }),
      run({ mode: 'eval', format: 'streak', setSize: null, score: 9, answered: 6, correct: 4 }),
      run({ mode: 'side', format: 'streak', setSize: null, score: 12, answered: 7, correct: 6 }),
    ])
    const byKey = Object.fromEntries(
      stats.map((c) => [symbolCategoryKey(c.mode, c.format, c.setSize), c]),
    )
    expect(byKey['rate:set:10']).toMatchObject({ runs: 2, best: 14, last: 14, recentAverage: 11 })
    expect(byKey['rate:set:10'].series.map((p) => p.score)).toEqual([8, 14])
    expect(byKey['rate:set:20']).toMatchObject({ runs: 1, best: 30 })
    expect(byKey['side:streak']).toMatchObject({ runs: 1, best: 12 })
    expect(byKey['eval:streak']).toMatchObject({ runs: 1, best: 9 })
    expect(byKey['eval:set:10']).toMatchObject({ runs: 0, best: null, recentAverage: null })
  })
})

const answers = (
  mode: SymbolAnswerRow['mode'],
  asked: SymbolAnswerRow['asked'],
  given: SymbolAnswerRow['given'],
  n: number,
): SymbolAnswerRow[] => Array.from({ length: n }, () => ({ mode, asked, given }))

describe('buildSymbolConfusion', () => {
  it('gives each mode, with no rows when nothing was answered', () => {
    expect(buildSymbolConfusion([])).toEqual([
      { mode: 'rate', total: 0, rows: [] },
      { mode: 'side', total: 0, rows: [] },
      { mode: 'eval', total: 0, rows: [] },
    ])
  })

  it("counts what each answer was mistaken for, most often first, in the mode's order", () => {
    const [rate, side, evaluation] = buildSymbolConfusion([
      ...answers('rate', 'blunder', 'inaccuracy', 4),
      ...answers('rate', 'blunder', 'blunder', 3),
      ...answers('rate', 'blunder', 'fine', 1),
      ...answers('rate', 'blunder', 'mistake', 2),
      ...answers('rate', 'fine', 'fine', 2),
      ...answers('eval', '=', '⩲', 1),
      ...answers('side', 'white', 'equal', 1),
      ...answers('side', 'white', 'white', 3),
    ])
    expect(rate.total).toBe(12)
    expect(rate.rows).toEqual([
      { asked: 'fine', total: 2, correct: 2, wrong: [] },
      {
        asked: 'blunder',
        total: 10,
        correct: 3,
        wrong: [
          { given: 'inaccuracy', count: 4, share: 40 },
          { given: 'mistake', count: 2, share: 20 },
          { given: 'fine', count: 1, share: 10 },
        ],
      },
    ])
    expect(side.rows).toEqual([
      { asked: 'white', total: 4, correct: 3, wrong: [{ given: 'equal', count: 1, share: 25 }] },
    ])
    expect(evaluation.rows).toEqual([
      { asked: '=', total: 1, correct: 0, wrong: [{ given: '⩲', count: 1, share: 100 }] },
    ])
  })

  it('breaks ties between mix-ups in display order', () => {
    const [rate] = buildSymbolConfusion([
      ...answers('rate', 'mistake', 'blunder', 1),
      ...answers('rate', 'mistake', 'inaccuracy', 1),
    ])
    expect(rate.rows[0].wrong.map((w) => w.given)).toEqual(['inaccuracy', 'blunder'])
  })
})

describe('topConfusion', () => {
  it('picks the largest share among answers asked often enough', () => {
    const [rate] = buildSymbolConfusion([
      ...answers('rate', 'blunder', 'inaccuracy', 2),
      ...answers('rate', 'blunder', 'blunder', 3),
      ...answers('rate', 'good', 'fine', 2),
      ...answers('rate', 'mistake', 'mistake', 4),
    ])
    expect(topConfusion(rate)).toEqual({ asked: 'blunder', given: 'inaccuracy', share: 40 })
  })

  it('is null with no mix-ups or too few answers', () => {
    const [rate] = buildSymbolConfusion([
      ...answers('rate', 'good', 'fine', 2),
      ...answers('rate', 'mistake', 'mistake', 4),
    ])
    expect(topConfusion(rate)).toBeNull()
  })
})

describe('symbolSummary', () => {
  const now = new Date(2026, 11, 20, 9, 0)
  const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString()

  it('is null before the first run', () => {
    expect(symbolSummary([], now)).toBeNull()
  })

  it('counts local calendar days since the latest run', () => {
    expect(symbolSummary([run({ createdAt: at(20, 0) })], now)?.daysSinceLastRun).toBe(0)
    expect(symbolSummary([run({ createdAt: at(19, 23) })], now)?.daysSinceLastRun).toBe(1)
    expect(
      symbolSummary([run({ createdAt: at(10) }), run({ mode: 'eval', createdAt: at(18) })], now)
        ?.daysSinceLastRun,
    ).toBe(2)
  })

  it('picks the category with the most runs, with its best score', () => {
    const summary = symbolSummary(
      [
        run({ score: 9, createdAt: at(1) }),
        run({ score: 14, createdAt: at(2) }),
        run({ mode: 'eval', format: 'streak', setSize: null, score: 40, createdAt: at(3) }),
      ],
      now,
    )
    expect(summary?.mostPlayed).toMatchObject({
      mode: 'rate',
      format: 'set',
      setSize: 10,
      runs: 2,
      best: 14,
    })
  })

  it('keeps set lengths apart and breaks ties by the latest run', () => {
    const summary = symbolSummary(
      [
        run({ score: 9, createdAt: at(1) }),
        run({ setSize: 20, answered: 20, score: 30, createdAt: at(2) }),
      ],
      now,
    )
    expect(summary?.mostPlayed).toMatchObject({ setSize: 20, runs: 1, best: 30 })
  })
})
