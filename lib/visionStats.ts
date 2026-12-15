import type { VisionMiss, VisionMode, VisionRun, VisionTimeMode } from './types'
import { VISION_MODES, VISION_TIME_LIMITS_MS } from './vision'

const RECENT_RUNS = 10

export interface VisionCategoryStats {
  mode: VisionMode
  timeMode: VisionTimeMode
  /** A time trial's length; null for a streak. */
  timeLimitMs: number | null
  runs: number
  best: number | null
  last: number | null
  /** Mean of the last `RECENT_RUNS` scores, one decimal. */
  recentAverage: number | null
  /** Oldest first. */
  series: { score: number; createdAt: string }[]
}

export function visionCategoryKey(
  mode: VisionMode,
  timeMode: VisionTimeMode,
  timeLimitMs: number | null,
): string {
  return timeMode === 'time' ? `${mode}:time:${timeLimitMs}` : `${mode}:streak`
}

const CATEGORIES: { timeMode: VisionTimeMode; timeLimitMs: number | null }[] = [
  ...VISION_TIME_LIMITS_MS.map((timeLimitMs) => ({ timeMode: 'time' as const, timeLimitMs })),
  { timeMode: 'streak', timeLimitMs: null },
]

/** One entry per mode × time trial length or streak, in display order, empty ones included.
 *  Time trials of different lengths aren't comparable, so each length is its own category. */
export function buildVisionStats(runs: readonly VisionRun[]): VisionCategoryStats[] {
  return VISION_MODES.flatMap((mode) =>
    CATEGORIES.map(({ timeMode, timeLimitMs }) => {
      const own = runs
        .filter(
          (r) =>
            r.mode === mode &&
            r.timeMode === timeMode &&
            (timeMode === 'streak' || r.durationMs === timeLimitMs),
        )
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      const recent = own.slice(-RECENT_RUNS)
      return {
        mode,
        timeMode,
        timeLimitMs,
        runs: own.length,
        best: own.length > 0 ? Math.max(...own.map((r) => r.score)) : null,
        last: own.at(-1)?.score ?? null,
        recentAverage:
          recent.length > 0
            ? Math.round((recent.reduce((sum, r) => sum + r.score, 0) / recent.length) * 10) / 10
            : null,
        series: own.map((r) => ({ score: r.score, createdAt: r.createdAt })),
      }
    }),
  )
}

export interface VisionSummary {
  /** Local calendar days since the latest run: 0 today, 1 yesterday. */
  daysSinceLastRun: number
  /** The category with the most runs (ties go to the one played last). */
  mostPlayed: VisionCategoryStats
}

/** What Today shows of board vision, or null before the first run. */
export function visionSummary(runs: readonly VisionRun[], now: Date): VisionSummary | null {
  const stats = buildVisionStats(runs).filter((c) => c.runs > 0)
  if (stats.length === 0) return null
  const lastPlayed = (c: VisionCategoryStats) => c.series.at(-1)!.createdAt
  const mostPlayed = stats.reduce((best, c) =>
    c.runs > best.runs || (c.runs === best.runs && lastPlayed(c) > lastPlayed(best)) ? c : best,
  )
  const latest = runs.reduce((a, r) => (r.createdAt > a ? r.createdAt : a), runs[0].createdAt)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  // Rounded: a day across a DST change isn't 24 hours.
  const daysSinceLastRun = Math.round(
    (midnight(now) - midnight(new Date(latest))) / (24 * 60 * 60 * 1000),
  )
  return { daysSinceLastRun, mostPlayed }
}

/** Modes whose misses are squares; a game mode's miss is a move. */
export const SQUARE_MISS_MODES = ['squares', 'piece'] as const satisfies readonly VisionMode[]
export type SquareMissMode = (typeof SQUARE_MISS_MODES)[number]
const MOST_MISSED_LIMIT = 5

export interface MissedSquareStats {
  mode: SquareMissMode
  /** The side the board was seen from; the squares sit elsewhere on a flipped board. */
  color: VisionMiss['color']
  total: number
  /** Misses per square; squares never missed are absent. */
  counts: Record<string, number>
  max: number
  /** Most missed first, ties by square name, at most `MOST_MISSED_LIMIT`. */
  mostMissed: { square: string; count: number }[]
}

/** One entry per square-miss mode and side, in display order, empty ones included. */
export function buildMissedSquares(misses: readonly VisionMiss[]): MissedSquareStats[] {
  return SQUARE_MISS_MODES.flatMap((mode) =>
    (['white', 'black'] as const).map((color) => missedSquaresOf(misses, mode, color)),
  )
}

function missedSquaresOf(
  misses: readonly VisionMiss[],
  mode: SquareMissMode,
  color: VisionMiss['color'],
): MissedSquareStats {
  const counts: Record<string, number> = {}
  for (const m of misses)
    if (m.mode === mode && m.color === color) counts[m.square] = (counts[m.square] ?? 0) + 1
  const ranked = Object.entries(counts)
    .map(([square, count]) => ({ square, count }))
    .sort((a, b) => b.count - a.count || a.square.localeCompare(b.square))
  return {
    mode,
    color,
    total: ranked.reduce((sum, r) => sum + r.count, 0),
    counts,
    max: ranked[0]?.count ?? 0,
    mostMissed: ranked.slice(0, MOST_MISSED_LIMIT),
  }
}
