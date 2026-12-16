import {
  BLUNDER_THRESHOLD_WIN_DROP,
  evalBarPercent,
  evalSymbol,
  moveWinDrop,
  whiteToMove,
  winDropFromEqual,
} from './analysis'
import { gamePhase, type GamePhase } from './material'
import type { PositionEval } from './types'

export type MoveQualityTier = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

export const MOVE_QUALITY_TIERS: readonly MoveQualityTier[] = [
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
]

const EXCELLENT_WIN_DROP = winDropFromEqual(10)
const GOOD_WIN_DROP = winDropFromEqual(30)
const INACCURACY_WIN_DROP = winDropFromEqual(60)

/**
 * Chess.com-style tier for a move's win-% drop. The blunder cutoff matches
 * findBlunders(); the lower bands are our own.
 */
export function classifyMoveQuality(winDrop: number): MoveQualityTier {
  if (winDrop <= 0) return 'best'
  if (winDrop < EXCELLENT_WIN_DROP) return 'excellent'
  if (winDrop < GOOD_WIN_DROP) return 'good'
  if (winDrop < INACCURACY_WIN_DROP) return 'inaccuracy'
  if (winDrop < BLUNDER_THRESHOLD_WIN_DROP) return 'mistake'
  return 'blunder'
}

export type GoodMoveGlyph = 'good' | 'only'

const WHITE_NOT_BETTER = new Set(['=', '⩱', '∓', '−+'])
const BLACK_NOT_BETTER = new Set(['=', '⩲', '±', '+−'])

function targetSquare(san: string): string | null {
  return san.match(/([a-h][1-8])(?:=[QRBN])?[+#]?$/)?.[1] ?? null
}

/**
 * Plies where the mover found the engine's best move and its runner-up would have been at least a
 * mistake: `only` (□) if it merely held the balance or limited the damage, `good` (!) if it kept
 * an advantage. Skips decided positions and recaptures on the square just captured on, which are
 * "only moves" anyone finds. Needs `secondBest`, so analyses saved before it get none.
 */
export function findGoodMoves(
  evals: PositionEval[],
  movesSan: string[],
  initialFen?: string,
): Map<number, GoodMoveGlyph> {
  const found = new Map<number, GoodMoveGlyph>()
  for (let i = 0; i < movesSan.length; i++) {
    const before = evals[i]
    const after = evals[i + 1]
    if (!before?.secondBest || !after || before.bestMove?.san !== movesSan[i]) continue
    const beforeSymbol = evalSymbol(before)
    if (beforeSymbol === '+−' || beforeSymbol === '−+') continue
    const prev = movesSan[i - 1]
    if (prev?.includes('x') && targetSquare(prev) === targetSquare(movesSan[i])) continue

    const whiteMoved = whiteToMove(i + 1, initialFen)
    const runnerUpDrop = moveWinDrop(
      { cp: before.cp, mate: before.mate, bestMove: null },
      { ...before.secondBest, bestMove: null },
      whiteMoved,
    )
    if (runnerUpDrop < INACCURACY_WIN_DROP) continue
    const notBetter = (whiteMoved ? WHITE_NOT_BETTER : BLACK_NOT_BETTER).has(evalSymbol(after))
    found.set(i + 1, notBetter ? 'only' : 'good')
  }
  return found
}

/** Lichess's per-move accuracy formula from the win% drop. */
function moveAccuracy(winPctBefore: number, winPctAfter: number): number {
  const drop = Math.max(0, winPctBefore - winPctAfter)
  const raw = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669
  return Math.min(100, Math.max(0, raw))
}

export type MoveQualityCounts = Record<MoveQualityTier, number>

export interface SideAccuracy {
  /** 0-100, one decimal place; null if the side made no move (a timeout before moving). */
  accuracy: number | null
  counts: MoveQualityCounts
  /** 1-indexed plies of each tier's moves, in game order. */
  plies: Record<MoveQualityTier, number[]>
  /** Only with `positions`; null for a phase the side made no move in. */
  byPhase?: Record<GamePhase, number | null>
}

export interface GameAccuracySummary {
  white: SideAccuracy
  black: SideAccuracy
}

function emptyCounts(): MoveQualityCounts {
  return { best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
}

function emptyPlies(): Record<MoveQualityTier, number[]> {
  return { best: [], excellent: [], good: [], inaccuracy: [], mistake: [], blunder: [] }
}

// No moves is no score: a 100 would lift every average for a game the user never played.
function average(nums: number[]): number | null {
  if (nums.length === 0) return null
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10
}

/**
 * Accuracy and move-quality tally per side. With `positions` (the FEN before each ply), also
 * accuracy per `gamePhase()`; it's opt-in since building positions replays the game.
 */
export function summarizeMoveQuality(
  evals: PositionEval[],
  movesSan: string[],
  initialFen?: string,
  positions?: string[],
): GameAccuracySummary {
  const counts = { white: emptyCounts(), black: emptyCounts() }
  const plies = { white: emptyPlies(), black: emptyPlies() }
  const perMoveAccuracy: { white: number[]; black: number[] } = { white: [], black: [] }
  const byPhase = {
    white: { opening: [], middlegame: [], endgame: [] } as Record<GamePhase, number[]>,
    black: { opening: [], middlegame: [], endgame: [] } as Record<GamePhase, number[]>,
  }

  for (let i = 0; i < movesSan.length; i++) {
    const before = evals[i]
    const after = evals[i + 1]
    if (!before || !after) continue

    const whiteMoved = whiteToMove(i + 1, initialFen)
    const side = whiteMoved ? 'white' : 'black'
    const winBefore = whiteMoved ? evalBarPercent(before) : 100 - evalBarPercent(before)
    const winAfter = whiteMoved ? evalBarPercent(after) : 100 - evalBarPercent(after)

    const accuracy = moveAccuracy(winBefore, winAfter)
    perMoveAccuracy[side].push(accuracy)
    if (positions?.[i]) byPhase[side][gamePhase(positions[i])].push(accuracy)
    const tier = classifyMoveQuality(moveWinDrop(before, after, whiteMoved))
    counts[side][tier]++
    plies[side][tier].push(i + 1)
  }

  const side = (color: 'white' | 'black'): SideAccuracy => ({
    accuracy: average(perMoveAccuracy[color]),
    counts: counts[color],
    plies: plies[color],
    ...(positions && {
      byPhase: {
        opening: average(byPhase[color].opening),
        middlegame: average(byPhase[color].middlegame),
        endgame: average(byPhase[color].endgame),
      },
    }),
  })
  return { white: side('white'), black: side('black') }
}
