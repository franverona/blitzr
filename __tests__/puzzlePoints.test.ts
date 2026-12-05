import { describe, expect, it } from 'vitest'
import { applyPoints, FAIL_POINTS, solvePoints } from '../lib/puzzlePoints'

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
