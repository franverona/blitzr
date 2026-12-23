import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyPoints, cumulativePointsByDay, FAIL_POINTS, solvePoints } from '../lib/puzzlePoints'

describe('solvePoints', () => {
  it('scales with the mate length', () => {
    expect(solvePoints({ mateIn: 1 })).toBe(10)
    expect(solvePoints({ mateIn: 3 })).toBe(30)
  })
})

describe('applyPoints', () => {
  it('keeps gains and penalties that leave the total at 0 or above', () => {
    expect(applyPoints(0, 20)).toBe(20)
    expect(applyPoints(12, -FAIL_POINTS)).toBe(-5)
    expect(applyPoints(5, -FAIL_POINTS)).toBe(-5)
  })

  it('clamps a penalty at the floor', () => {
    expect(applyPoints(2, -FAIL_POINTS)).toBe(-2)
    expect(applyPoints(0, -FAIL_POINTS)).toBe(0)
  })
})

describe('cumulativePointsByDay', () => {
  it('is empty with no entries, as after a reset', () => {
    expect(cumulativePointsByDay([])).toEqual([])
  })

  afterEach(() => vi.unstubAllEnvs())

  it('keeps the running total at the end of each day', () => {
    vi.stubEnv('BLITZR_TIME_ZONE', 'UTC')
    expect(
      cumulativePointsByDay([
        { delta: 20, createdAt: '2026-12-01T10:00:00.000Z' },
        { delta: -5, createdAt: '2026-12-01T11:00:00.000Z' },
        { delta: 30, createdAt: '2026-12-01T12:00:00.000Z' },
        { delta: -5, createdAt: '2026-12-03T12:00:00.000Z' },
      ]),
    ).toEqual([
      { total: 45, createdAt: '2026-12-01T12:00:00.000Z' },
      { total: 40, createdAt: '2026-12-03T12:00:00.000Z' },
    ])
  })

  it("splits days at BLITZR_TIME_ZONE's midnight", () => {
    vi.stubEnv('BLITZR_TIME_ZONE', 'Europe/Madrid')
    expect(
      cumulativePointsByDay([
        { delta: 20, createdAt: '2026-12-01T22:30:00.000Z' },
        { delta: 10, createdAt: '2026-12-01T23:30:00.000Z' },
      ]),
    ).toEqual([
      { total: 20, createdAt: '2026-12-01T22:30:00.000Z' },
      { total: 30, createdAt: '2026-12-01T23:30:00.000Z' },
    ])
  })

  it('sums clamped deltas as stored, so a day can end at 0', () => {
    expect(
      cumulativePointsByDay([
        { delta: 10, createdAt: '2026-12-01T12:00:00.000Z' },
        { delta: -5, createdAt: '2026-12-02T12:00:00.000Z' },
        { delta: -5, createdAt: '2026-12-02T12:30:00.000Z' },
      ]).map((d) => d.total),
    ).toEqual([10, 0])
  })
})
