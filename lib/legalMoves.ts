import { Chess } from 'chess.js'
import type { PieceSymbol, Square } from 'chess.js'

export interface LegalDestination {
  to: string
  isCapture: boolean
  /** chess.js reports one move per promotion piece; these are merged. */
  isPromotion: boolean
}

/** Legal destinations for the piece on `square`, captures flagged. */
export function legalDestinations(fen: string, square: string): LegalDestination[] {
  const chess = new Chess(fen)
  const seen = new Map<string, LegalDestination>()
  for (const move of chess.moves({ square: square as Square, verbose: true })) {
    seen.set(move.to, {
      to: move.to,
      isCapture: move.isCapture(),
      isPromotion: seen.get(move.to)?.isPromotion || move.promotion !== undefined,
    })
  }
  return [...seen.values()]
}

/** The from/to squares of the legal move that turns `before` into `after`, or null if none does
 *  (no previous position, or the positions aren't one move apart). */
export function moveBetween(
  before: string | undefined,
  after: string,
): { from: string; to: string } | null {
  if (!before) return null
  const placement = after.split(' ')[0]
  try {
    const move = new Chess(before)
      .moves({ verbose: true })
      .find((m) => m.after.split(' ')[0] === placement)
    return move ? { from: move.from, to: move.to } : null
  } catch {
    return null
  }
}

export interface Capture {
  from: Square
  to: Square
  piece: PieceSymbol
}

/**
 * The side to move's legal captures, `piece` being the one taken. Through chess.js's private
 * generator: `moves({ verbose: true })` generates every legal move again for each move's SAN,
 * which was most of the time spent explaining blunders.
 */
export function legalCaptures(chess: Chess): Capture[] {
  // Its types leave private members as `any`.
  const moves: { from: number; to: number; captured?: PieceSymbol }[] = chess['_moves']({
    legal: true,
  })
  return moves.flatMap(({ from, to, captured }) =>
    captured ? [{ from: algebraic(from), to: algebraic(to), piece: captured }] : [],
  )
}

/** chess.js's 0x88 square index (a8 = 0). */
function algebraic(square: number): Square {
  return ('abcdefgh'[square & 0xf] + '87654321'[square >> 4]) as Square
}
