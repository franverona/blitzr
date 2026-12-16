import { SYMBOL_MODES, SYMBOL_SET_SIZES, symbolAnswersFor, type SymbolAnswer } from './symbols'
import type { SymbolAnswerRow, SymbolFormat, SymbolMode, SymbolRun } from './types'

const RECENT_RUNS = 10

export interface SymbolCategoryStats {
  mode: SymbolMode
  format: SymbolFormat
  /** A set's length; null for a streak. */
  setSize: number | null
  runs: number
  best: number | null
  last: number | null
  /** Mean of the last `RECENT_RUNS` scores, one decimal. */
  recentAverage: number | null
  /** Oldest first. */
  series: { score: number; createdAt: string }[]
}

export function symbolCategoryKey(
  mode: SymbolMode,
  format: SymbolFormat,
  setSize: number | null,
): string {
  return format === 'set' ? `${mode}:set:${setSize}` : `${mode}:streak`
}

const CATEGORIES: { format: SymbolFormat; setSize: number | null }[] = [
  ...SYMBOL_SET_SIZES.map((setSize) => ({ format: 'set' as const, setSize })),
  { format: 'streak', setSize: null },
]

/** One entry per mode × set length or streak, in display order, empty ones included. */
export function buildSymbolStats(runs: readonly SymbolRun[]): SymbolCategoryStats[] {
  return SYMBOL_MODES.flatMap((mode) =>
    CATEGORIES.map(({ format, setSize }) => {
      const own = runs
        .filter((r) => r.mode === mode && r.format === format && r.setSize === setSize)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      const recent = own.slice(-RECENT_RUNS)
      return {
        mode,
        format,
        setSize,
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

export interface SymbolConfusionRow {
  /** The right answer. */
  asked: SymbolAnswer
  /** Times it was the answer. */
  total: number
  correct: number
  /** Wrong answers given for it, most frequent first; `share` is a whole percent of `total`. */
  wrong: { given: SymbolAnswer; count: number; share: number }[]
}

export interface SymbolConfusion {
  mode: SymbolMode
  total: number
  /** In the mode's display order; answers never asked are absent. */
  rows: SymbolConfusionRow[]
}

/** Per mode, what each right answer was mistaken for, from every saved answer. */
export function buildSymbolConfusion(answers: readonly SymbolAnswerRow[]): SymbolConfusion[] {
  return SYMBOL_MODES.map((mode) => {
    const order = symbolAnswersFor(mode)
    const own = answers.filter((a) => a.mode === mode)
    const rows = order.flatMap((asked) => {
      const forAsked = own.filter((a) => a.asked === asked)
      if (forAsked.length === 0) return []
      const counts = new Map<SymbolAnswer, number>()
      for (const { given } of forAsked) {
        if (given !== asked) counts.set(given, (counts.get(given) ?? 0) + 1)
      }
      const wrong = [...counts]
        .sort(([a, x], [b, y]) => y - x || order.indexOf(a) - order.indexOf(b))
        .map(([given, count]) => ({
          given,
          count,
          share: Math.round((count / forAsked.length) * 100),
        }))
      const misses = wrong.reduce((sum, w) => sum + w.count, 0)
      return [{ asked, total: forAsked.length, correct: forAsked.length - misses, wrong }]
    })
    return { mode, total: own.length, rows }
  })
}

/** Below this many questions a share is noise. */
const TOP_CONFUSION_MIN_ASKED = 3

/** A mode's most frequent mix-up, as a share of the times its answer came up. */
export function topConfusion(
  confusion: SymbolConfusion,
): { asked: SymbolAnswer; given: SymbolAnswer; share: number } | null {
  let top: { asked: SymbolAnswer; given: SymbolAnswer; share: number } | null = null
  for (const row of confusion.rows) {
    const first = row.wrong[0]
    if (row.total < TOP_CONFUSION_MIN_ASKED || !first) continue
    if (!top || first.share > top.share)
      top = { asked: row.asked, given: first.given, share: first.share }
  }
  return top
}

export interface SymbolSummary {
  /** Local calendar days since the latest run: 0 today, 1 yesterday. */
  daysSinceLastRun: number
  /** The category with the most runs (ties go to the one played last). */
  mostPlayed: SymbolCategoryStats
}

/** What Today shows of /symbols, or null before the first run. */
export function symbolSummary(runs: readonly SymbolRun[], now: Date): SymbolSummary | null {
  const stats = buildSymbolStats(runs).filter((c) => c.runs > 0)
  if (stats.length === 0) return null
  const lastPlayed = (c: SymbolCategoryStats) => c.series.at(-1)!.createdAt
  const mostPlayed = stats.reduce((best, c) =>
    c.runs > best.runs || (c.runs === best.runs && lastPlayed(c) > lastPlayed(best)) ? c : best,
  )
  const latest = stats.reduce(
    (a, c) => (lastPlayed(c) > a ? lastPlayed(c) : a),
    lastPlayed(stats[0]),
  )
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  // Rounded: a day across a DST change isn't 24 hours.
  const daysSinceLastRun = Math.round(
    (midnight(now) - midnight(new Date(latest))) / (24 * 60 * 60 * 1000),
  )
  return { daysSinceLastRun, mostPlayed }
}
