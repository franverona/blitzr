import { formatDate } from './dates'
import { getStrings } from './i18n/strings'
import type { AccuracyTrendPoint, Game, GameAccuracy } from './types'

/** Own-side accuracy and blunder count per analyzed game (`accuracyById`, as `getGameAccuracyById()` gives it),
 *  oldest first. */
export function buildAccuracyTrend(
  games: Game[],
  accuracyById: Record<string, GameAccuracy>,
): AccuracyTrendPoint[] {
  const points: AccuracyTrendPoint[] = []

  for (const game of games) {
    const accuracy = accuracyById[game.id]
    if (!accuracy) continue
    const opponent = game.myColor === 'white' ? game.blackUsername : game.whiteUsername

    points.push({
      gameId: game.id,
      endTime: game.endTime,
      accuracy: accuracy.accuracy,
      blunders: accuracy.blunders,
      gameLabel: getStrings().common.vsOpponent(opponent, formatDate(game.endTime)),
    })
  }

  return points.sort((a, b) => a.endTime - b.endTime)
}

export type TrendMetric = 'accuracy' | 'blunders'

export const ROLLING_AVERAGE_WINDOW = 10

/**
 * Trailing rolling average aligned with `points`. The window shrinks for the
 * first few points so the line starts at the first game.
 */
export function rollingAverage(
  points: AccuracyTrendPoint[],
  metric: TrendMetric,
  window = ROLLING_AVERAGE_WINDOW,
): number[] {
  const out: number[] = []
  let sum = 0

  for (let i = 0; i < points.length; i++) {
    sum += points[i][metric]
    if (i >= window) sum -= points[i - window][metric]
    const count = Math.min(window, i + 1)
    out.push(Math.round((sum / count) * 10) / 10)
  }

  return out
}

const DAY_SECONDS = 24 * 60 * 60

/** Mean accuracy of the last `days` days against all of `points`; null with no games. */
export function recentAccuracy(
  points: AccuracyTrendPoint[],
  now: Date = new Date(),
  days = 7,
): { recent: number | null; recentGames: number; overall: number | null } {
  const since = now.getTime() / 1000 - days * DAY_SECONDS
  const recent = points.filter((p) => p.endTime >= since)
  return { recent: mean(recent), recentGames: recent.length, overall: mean(points) }
}

function mean(points: AccuracyTrendPoint[]): number | null {
  if (points.length === 0) return null
  const sum = points.reduce((acc, p) => acc + p.accuracy, 0)
  return Math.round((sum / points.length) * 10) / 10
}
