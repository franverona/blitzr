import { Chess } from 'chess.js'
import type { Game } from './types'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Stockfish only evaluates standard rules; sync keeps every variant. */
export function isStandardChess(game: Pick<Game, 'rules'>): boolean {
  return game.rules === 'chess'
}

/** Required wherever SAN is matched from move 1 (openings, repertoire, lessons). */
export function startsFromStandardPosition(game: Pick<Game, 'rules' | 'initialFen'>): boolean {
  return isStandardChess(game) && game.initialFen === START_FEN
}

/** The same position with the colors swapped: the board mirrored top to bottom, files unchanged. */
export function swapColors(fen: string): string {
  const [placement, turn, castling, enPassant, ...counters] = fen.split(' ')
  const swapCase = (text: string) =>
    text.replace(/[a-z]/gi, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()))
  return [
    swapCase(placement.split('/').reverse().join('/')),
    turn === 'w' ? 'b' : 'w',
    // FEN lists White's rights first.
    swapCase(castling).replace(/^([a-z]+)([A-Z]+)$/, '$2$1'),
    enPassant.replace(/[36]/, (rank) => (rank === '3' ? '6' : '3')),
    ...counters,
  ].join(' ')
}

/** Index 0 is the starting position, index i+1 is after movesSan[i]. */
export function buildPositions(initialFen: string, movesSan: string[]): string[] {
  const chess = new Chess(initialFen)
  const positions = [chess.fen()]
  for (const move of movesSan) {
    chess.move(move)
    positions.push(chess.fen())
  }
  return positions
}
