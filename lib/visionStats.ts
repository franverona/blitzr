import { getStrings } from './i18n/strings'
import type { VisionAnswer, VisionMiss, VisionMode, VisionRun, VisionTimeMode } from './types'
import { VISION_ANSWERS, VISION_MODES, VISION_TIME_LIMITS_MS, missesAreSquares } from './vision'

const RECENT_RUNS = 10

/** A mode's name: typing the square has its own, since the board shows what clicking asks for. */
export function visionModeName(mode: VisionMode, answer: VisionAnswer): string {
  const t = getStrings().vision
  return (answer === 'type' ? t.typeModes : t.modes)[mode]
}

export interface VisionCategoryStats {
  mode: VisionMode
  answer: VisionAnswer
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
  answer: VisionAnswer,
  timeMode: VisionTimeMode,
  timeLimitMs: number | null,
): string {
  return timeMode === 'time' ? `${mode}:${answer}:time:${timeLimitMs}` : `${mode}:${answer}:streak`
}

const CATEGORIES: { timeMode: VisionTimeMode; timeLimitMs: number | null }[] = [
  ...VISION_TIME_LIMITS_MS.map((timeLimitMs) => ({ timeMode: 'time' as const, timeLimitMs })),
  { timeMode: 'streak', timeLimitMs: null },
]

/** One entry per mode × answer × time trial length or streak, in display order, empty ones
 *  included. Time trials of different lengths aren't comparable, so each length is its own
 *  category. */
export function buildVisionStats(runs: readonly VisionRun[]): VisionCategoryStats[] {
  return VISION_MODES.flatMap((mode) =>
    VISION_ANSWERS.flatMap((answer) =>
      CATEGORIES.map(({ timeMode, timeLimitMs }) =>
        categoryStats(runs, mode, answer, timeMode, timeLimitMs),
      ),
    ),
  )
}

function categoryStats(
  runs: readonly VisionRun[],
  mode: VisionMode,
  answer: VisionAnswer,
  timeMode: VisionTimeMode,
  timeLimitMs: number | null,
): VisionCategoryStats {
  const own = runs
    .filter(
      (r) =>
        r.mode === mode &&
        r.answer === answer &&
        r.timeMode === timeMode &&
        (timeMode === 'streak' || r.durationMs === timeLimitMs),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const recent = own.slice(-RECENT_RUNS)
  return {
    mode,
    answer,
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

const MOST_MISSED_LIMIT = 5

export interface MissedSquareStats {
  mode: VisionMode
  answer: VisionAnswer
  /** The side the board was seen from; the squares sit elsewhere on a flipped board. */
  color: VisionMiss['color']
  total: number
  /** Misses per square; squares never missed are absent. */
  counts: Record<string, number>
  max: number
  /** Most missed first, ties by square name, at most `MOST_MISSED_LIMIT`. */
  mostMissed: { square: string; count: number }[]
}

/** Every mode × answer whose misses are squares, in display order. */
export const SQUARE_MISS_CATEGORIES: readonly { mode: VisionMode; answer: VisionAnswer }[] =
  VISION_MODES.flatMap((mode) =>
    VISION_ANSWERS.filter((answer) => missesAreSquares(mode, answer)).map((answer) => ({
      mode,
      answer,
    })),
  )

/** One entry per square-miss category and side, in display order, empty ones included. */
export function buildMissedSquares(misses: readonly VisionMiss[]): MissedSquareStats[] {
  return SQUARE_MISS_CATEGORIES.flatMap(({ mode, answer }) =>
    (['white', 'black'] as const).map((color) => missedSquaresOf(misses, mode, answer, color)),
  )
}

function missedSquaresOf(
  misses: readonly VisionMiss[],
  mode: VisionMode,
  answer: VisionAnswer,
  color: VisionMiss['color'],
): MissedSquareStats {
  const counts: Record<string, number> = {}
  for (const m of misses)
    if (m.mode === mode && m.answer === answer && m.color === color)
      counts[m.square] = (counts[m.square] ?? 0) + 1
  const ranked = Object.entries(counts)
    .map(([square, count]) => ({ square, count }))
    .sort((a, b) => b.count - a.count || a.square.localeCompare(b.square))
  return {
    mode,
    answer,
    color,
    total: ranked.reduce((sum, r) => sum + r.count, 0),
    counts,
    max: ranked[0]?.count ?? 0,
    mostMissed: ranked.slice(0, MOST_MISSED_LIMIT),
  }
}
