import type { MateProblem } from './mateProblems'

export const SOLVE_POINTS_PER_MOVE = 10
export const FAIL_POINTS = 5

export interface PuzzlePointsChange {
  /** As applied: 0 for a repeat solve, less than the penalty when the total is near 0. */
  delta: number
  total: number
}

export function solvePoints(problem: Pick<MateProblem, 'mateIn'>): number {
  return SOLVE_POINTS_PER_MOVE * problem.mateIn
}

/** `delta` clamped so the total never drops below 0. */
export function applyPoints(total: number, delta: number): number {
  return Math.max(total + delta, 0) - total
}
