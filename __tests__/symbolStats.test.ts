import { describe, expect, it } from 'vitest'
import {
  buildSymbolConfusion,
  buildSymbolStats,
  symbolCategoryKey,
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
      ['rate:set:10', 'rate:set:20', 'rate:streak', 'eval:set:10', 'eval:set:20', 'eval:streak'],
    )
  })

  it('keeps set lengths apart and sums each category oldest first', () => {
    const stats = buildSymbolStats([
      run({ score: 14, createdAt: '2026-12-02T10:00:00.000Z' }),
      run({ score: 8, createdAt: '2026-12-01T10:00:00.000Z' }),
      run({ setSize: 20, answered: 20, score: 30 }),
      run({ mode: 'eval', format: 'streak', setSize: null, score: 9, answered: 6, correct: 4 }),
    ])
    const byKey = Object.fromEntries(
      stats.map((c) => [symbolCategoryKey(c.mode, c.format, c.setSize), c]),
    )
    expect(byKey['rate:set:10']).toMatchObject({ runs: 2, best: 14, last: 14, recentAverage: 11 })
    expect(byKey['rate:set:10'].series.map((p) => p.score)).toEqual([8, 14])
    expect(byKey['rate:set:20']).toMatchObject({ runs: 1, best: 30 })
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
      { mode: 'eval', total: 0, rows: [] },
    ])
  })

  it("counts what each answer was mistaken for, most often first, in the mode's order", () => {
    const [rate, evaluation] = buildSymbolConfusion([
      ...answers('rate', 'blunder', 'inaccuracy', 4),
      ...answers('rate', 'blunder', 'blunder', 3),
      ...answers('rate', 'blunder', 'fine', 1),
      ...answers('rate', 'blunder', 'mistake', 2),
      ...answers('rate', 'fine', 'fine', 2),
      ...answers('eval', '=', '⩲', 1),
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
