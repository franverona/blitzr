import {
  findBlunderCandidates,
  findMissedMateCandidates,
  findPunishCandidates,
  type DrillCandidate,
} from './drill'
import { summarizeMoveQuality } from './moveQuality'
import type { Game, GameAccuracy, GameAnalysis, MyColor } from './types'

/** Bump when `summarizeMoveQuality()` or a drill candidate finder changes what it returns, so
 *  every stored summary is recomputed. */
export const ANALYSIS_SUMMARY_VERSION = 1

/** What the lists need from one analysis, stored so they never download every `evals`. */
export interface AnalysisSummary {
  gameId: string
  analyzedAt: string
  movesCount: number
  myColor: MyColor
  version: number
  /** Own side; null when the user never moved. */
  accuracy: number | null
  mistakes: number
  blunders: number
  /** Own-side drill candidates' plies, as the `lib/drill.ts` finders return them. */
  drillPlies: { blunder: number[]; punish: number[]; mate: number[] }
}

export function summarizeAnalysis(game: Game, analysis: GameAnalysis): AnalysisSummary {
  const movesSan = game.movesSan ?? []
  const quality = summarizeMoveQuality(analysis.evals, movesSan, game.initialFen)
  const mine = game.myColor === 'white' ? quality.white : quality.black
  const byId = new Map([[game.id, analysis]])
  const plies = (candidates: DrillCandidate[]) => candidates.map((c) => c.ply)
  return {
    gameId: game.id,
    analyzedAt: analysis.analyzedAt,
    movesCount: movesSan.length,
    myColor: game.myColor,
    version: ANALYSIS_SUMMARY_VERSION,
    accuracy: mine.accuracy,
    mistakes: mine.counts.mistake,
    blunders: mine.counts.blunder,
    drillPlies: {
      blunder: plies(findBlunderCandidates([game], byId)),
      punish: plies(findPunishCandidates([game], byId)),
      mate: plies(findMissedMateCandidates([game], byId)),
    },
  }
}

/** Whether `summary` still describes `game`'s analysis saved at `analyzedAt`. */
export function isSummaryFresh(summary: AnalysisSummary, game: Game, analyzedAt: string): boolean {
  return (
    summary.analyzedAt === analyzedAt &&
    summary.movesCount === (game.movesSan?.length ?? 0) &&
    summary.myColor === game.myColor &&
    summary.version === ANALYSIS_SUMMARY_VERSION
  )
}

/** As `accuracyById()` gives it; null when the user never moved. */
export function summaryAccuracy(summary: AnalysisSummary): GameAccuracy | null {
  if (summary.accuracy === null) return null
  return { accuracy: summary.accuracy, mistakes: summary.mistakes, blunders: summary.blunders }
}

/** The blunder, punish and missed-mate candidates of `games`, in the order the finders give
 *  them for the same games. */
export function summaryDrillCandidates(
  games: Game[],
  summaries: Map<string, AnalysisSummary>,
): DrillCandidate[] {
  const bySource = { blunder: [], punish: [], mate: [] } as Record<
    keyof AnalysisSummary['drillPlies'],
    DrillCandidate[]
  >
  for (const game of games) {
    const summary = summaries.get(game.id)
    if (!summary) continue
    for (const sourceType of ['blunder', 'punish', 'mate'] as const) {
      for (const ply of summary.drillPlies[sourceType])
        bySource[sourceType].push({ gameId: game.id, sourceType, ply })
    }
  }
  return [...bySource.blunder, ...bySource.punish, ...bySource.mate]
}
