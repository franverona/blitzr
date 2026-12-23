import { Chess, type Move } from 'chess.js'
import type { MateProblem } from './mateProblems'

/** The opponent's reply, ready to play on the board. */
export interface RefutationReply {
  san: string
  fen: string
  from: string
  to: string
}

/** Why a wrong puzzle move fails. Every kind is proven, never guessed. */
export type Refutation =
  | { kind: 'stalemate' }
  | { kind: 'draw' }
  | { kind: 'noCheck' }
  /** The reply after which mate within `mateIn` more moves can't be forced (0: it was mate in one). */
  | {
      kind: 'escape'
      how: 'capture' | 'king' | 'block' | 'other'
      mateIn: number
      reply: RefutationReply
    }
  /** Defence puzzles: the mate still comes, at once or by force. */
  | { kind: 'mated'; immediate: boolean; reply: RefutationReply }

export function refutationReply(refutation: Refutation | null | undefined): RefutationReply | null {
  return refutation && 'reply' in refutation ? refutation.reply : null
}

// Moves tried in total, and for any one reply so a costly one leaves room for the rest.
const TOTAL_BUDGET = 12_000
const REPLY_BUDGET = 6_000

/**
 * Why the move that led to `fen` (landing on `movedTo`, played at `ply`) doesn't solve the puzzle.
 * Null when nothing could be proven: the search ran out of budget, or the move does force mate too.
 */
export function refuteWrongMove(
  { mateIn, saves }: Pick<MateProblem, 'mateIn' | 'saves'>,
  ply: number,
  fen: string,
  movedTo: string,
): Refutation | null {
  const chess = new Chess(fen)
  const replies = chess.moves({ verbose: true })
  if (saves) return findMate(chess, replies, mateIn)

  if (replies.length === 0) return chess.isCheck() ? null : { kind: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { kind: 'draw' }

  const inCheck = chess.isCheck()
  const movesLeft = mateIn - 1 - ply / 2
  if (movesLeft < 1 && !inCheck) return { kind: 'noCheck' }

  const options = replies
    .map((move) => ({ move, how: escapeKind(move, movedTo, inCheck) }))
    .sort((a, b) => ESCAPE_ORDER.indexOf(a.how) - ESCAPE_ORDER.indexOf(b.how))
  let total = TOTAL_BUDGET
  for (const { move, how } of options) {
    const budget = { left: Math.min(REPLY_BUDGET, total) }
    total -= budget.left
    if (forcesMate(new Chess(move.after), movesLeft, budget) === false) {
      return { kind: 'escape', how, mateIn: movesLeft, reply: toReply(move) }
    }
    total += budget.left
    if (total <= 0) return null
  }
  return null
}

type EscapeKind = Extract<Refutation, { kind: 'escape' }>['how']
const ESCAPE_ORDER: EscapeKind[] = ['capture', 'king', 'block', 'other']

function escapeKind(move: Move, movedTo: string, inCheck: boolean): EscapeKind {
  // En passant only ever takes the pawn that just moved.
  if (move.to === movedTo || move.isEnPassant()) return 'capture'
  if (move.piece === 'k') return 'king'
  return inCheck && !move.captured ? 'block' : 'other'
}

function findMate(chess: Chess, moves: Move[], mateIn: number): Refutation | null {
  const mate = moves.find((move) => move.san.endsWith('#'))
  if (mate) return { kind: 'mated', immediate: true, reply: toReply(mate) }

  const checksFirst = [...moves].sort((a, b) => Number(isCheck(b)) - Number(isCheck(a)))
  const budget = { left: TOTAL_BUDGET }
  for (let n = 2; n <= mateIn; n++) {
    for (const move of checksFirst) {
      const after = new Chess(move.after)
      const forced = repliesAllLose(after, n - 1, budget)
      if (forced) return { kind: 'mated', immediate: false, reply: toReply(move) }
      if (budget.left <= 0) return null
    }
  }
  return null
}

function isCheck(move: Move): boolean {
  return move.san.endsWith('+')
}

function toReply({ san, after, from, to }: Move): RefutationReply {
  return { san, fen: after, from, to }
}

interface Budget {
  left: number
}

/** chess.js's private move type: its `moves()` builds SAN, far too slow to search with. */
type InternalMove = { from: number; to: number; promotion?: string }

/** Whether the side to move forces mate within `n` moves; undefined if the budget ran out first. */
function forcesMate(chess: Chess, n: number, budget: Budget): boolean | undefined {
  if (n < 1) return false
  const us = chess.turn()
  const killer: { reply?: InternalMove } = {}
  const moves: InternalMove[] = chess['_moves']({ legal: false })
  for (const move of moves) {
    if (budget.left <= 0) return undefined
    budget.left--
    chess['_makeMove'](move)
    const legal = !chess['_isKingAttacked'](us)
    // The last move has to be check, which rules most of them out without generating replies.
    const mates =
      legal && (n > 1 || chess.isCheck()) ? repliesAllLose(chess, n - 1, budget, killer) : false
    chess['_undoMove']()
    if (mates !== false) return mates
  }
  return false
}

/** Whether the side to move is mated, or gets mated within `n` moves whatever it plays. */
function repliesAllLose(
  chess: Chess,
  n: number,
  budget: Budget,
  killer: { reply?: InternalMove } = {},
): boolean | undefined {
  const replies: InternalMove[] = chess['_moves']({ legal: true })
  budget.left -= replies.length
  if (replies.length === 0) return chess.isCheck()
  if (n < 1) return false
  // A reply that held against the previous move usually holds against this one too.
  const last = killer.reply
  const at = last
    ? replies.findIndex(
        (r) => r.from === last.from && r.to === last.to && r.promotion === last.promotion,
      )
    : -1
  if (at > 0) replies.unshift(...replies.splice(at, 1))
  for (const reply of replies) {
    chess['_makeMove'](reply)
    const loses = forcesMate(chess, n, budget)
    chess['_undoMove']()
    if (!loses) {
      if (loses === false) killer.reply = reply
      return loses
    }
  }
  return true
}
