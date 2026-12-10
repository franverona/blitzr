import type { VisionMode, VisionRun, VisionTimeMode } from './types'
import { VISION_MODES, VISION_TIME_MODES } from './vision'

const RECENT_RUNS = 10

export interface VisionCategoryStats {
  mode: VisionMode
  timeMode: VisionTimeMode
  runs: number
  best: number | null
  last: number | null
  /** Mean of the last `RECENT_RUNS` scores, one decimal. */
  recentAverage: number | null
  /** Oldest first. */
  series: { score: number; createdAt: string }[]
}

export function visionCategoryKey(mode: VisionMode, timeMode: VisionTimeMode): string {
  return `${mode}:${timeMode}`
}

/** One entry per mode × time mode, in display order, empty categories included. */
export function buildVisionStats(runs: readonly VisionRun[]): VisionCategoryStats[] {
  return VISION_MODES.flatMap((mode) =>
    VISION_TIME_MODES.map((timeMode) => {
      const own = runs
        .filter((r) => r.mode === mode && r.timeMode === timeMode)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      const recent = own.slice(-RECENT_RUNS)
      return {
        mode,
        timeMode,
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
