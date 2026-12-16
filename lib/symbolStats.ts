import { SYMBOL_MODES, SYMBOL_SET_SIZES } from './symbols'
import type { SymbolFormat, SymbolMode, SymbolRun } from './types'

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
