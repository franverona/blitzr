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

export interface PuzzlePointsEntry {
  delta: number
  createdAt: string
}

export interface PuzzlePointsDay {
  total: number
  /** The day's last entry, so it formats as that local day. */
  createdAt: string
}

/**
 * The running total at the end of each local day with an entry, oldest first. Deltas are stored
 * as applied (already clamped), so a plain running sum matches `getPuzzlePoints()`.
 */
export function cumulativePointsByDay(entries: PuzzlePointsEntry[]): PuzzlePointsDay[] {
  const days: (PuzzlePointsDay & { key: string })[] = []
  let total = 0
  for (const entry of entries) {
    total += entry.delta
    const d = new Date(entry.createdAt)
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    const last = days.at(-1)
    if (last?.key === key) {
      last.total = total
      last.createdAt = entry.createdAt
    } else {
      days.push({ key, total, createdAt: entry.createdAt })
    }
  }
  return days.map(({ total, createdAt }) => ({ total, createdAt }))
}
