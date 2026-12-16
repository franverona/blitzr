import { describe, expect, it } from 'vitest'
import { buildSymbolStats, symbolCategoryKey } from '@/lib/symbolStats'
import type { SymbolRun } from '@/lib/types'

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
