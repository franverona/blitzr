import { Chess } from 'chess.js'
import type { PieceSymbol } from 'chess.js'
import { moveSwingCp } from './analysis'
import { hangingSquares } from './hangingPiece'
import { getLocale } from './i18n/locale'
import type { Locale } from './i18n/locale'
import { legalCaptures } from './legalMoves'
import { PIECE_VALUES } from './material'
import { pieceName, pieceWithArticle } from './san'
import { describeBlunderReason } from './tactics'
import type {
  BestMove,
  BlunderLoss,
  BlunderReason,
  MaterialOutcome,
  MyColor,
  PieceCount,
  PositionEval,
} from './types'

const PIECES = ['q', 'r', 'b', 'n', 'p'] as const
type Counts = Record<PieceCount['piece'], number>

function pieceCounts(fen: string, color: MyColor): Counts {
  const placement = fen.split(' ')[0]
  const count = (piece: string) =>
    placement.split(color === 'white' ? piece.toUpperCase() : piece).length - 1
  return { q: count('q'), r: count('r'), b: count('b'), n: count('n'), p: count('p') }
}

function subtract(a: Counts, b: Counts): Counts {
  return { q: a.q - b.q, r: a.r - b.r, b: a.b - b.b, n: a.n - b.n, p: a.p - b.p }
}

function total(counts: Counts): number {
  return PIECES.reduce((sum, piece) => sum + counts[piece] * PIECE_VALUES[piece]!, 0)
}

interface LineResult {
  /** `winner`'s net material gain between the two positions. */
  net: number
  /** Null while anything is still hanging at the line's end, or if `loser` promoted. */
  outcome: MaterialOutcome | null
}

/** What `winner` gains from `fenFrom` to the end of `bestMove`'s line, played from `fenLine`. */
function lineResult(
  fenFrom: string,
  fenLine: string,
  bestMove: BestMove,
  winner: MyColor,
): LineResult | null {
  const chess = new Chess(fenLine)
  let lastCapture: string | null = null
  try {
    for (const san of [bestMove.san, ...bestMove.bestLine]) {
      const move = chess.move(san)
      lastCapture = move.captured ? move.to : null
    }
  } catch {
    return null
  }
  const end = chess.fen()
  const loser: MyColor = winner === 'white' ? 'black' : 'white'
  const lost = subtract(pieceCounts(fenFrom, loser), pieceCounts(end, loser))
  const won = subtract(pieceCounts(fenFrom, winner), pieceCounts(end, winner))
  const net = total(lost) - total(won)

  const settled =
    !chess.isCheck() &&
    !(lastCapture && legalCaptures(chess).some((c) => c.to === lastCapture)) &&
    // The winner's loose pieces count even on their own move: they may not save them all.
    hangingSquares(end, winner === 'white' ? 'w' : 'b').size === 0 &&
    hangingSquares(end, chess.turn() === 'w' ? 'b' : 'w').size === 0
  // A type a side has more of than before is a promotion.
  if (!settled || PIECES.some((piece) => lost[piece] < 0)) return { net, outcome: null }
  const promoted = PIECES.find((piece) => won[piece] < 0)
  if (promoted) return { net, outcome: { promoted } }
  return { net, outcome: { lost: list(lost, won), won: list(won, lost) } }
}

function list(counts: Counts, other: Counts): PieceCount[] {
  return PIECES.flatMap((piece) => {
    const count = counts[piece] - other[piece]
    return count > 0 ? [{ piece, count }] : []
  })
}

// A smaller net loss isn't what makes a move a blunder.
const MIN_NET = 2
/** The eval must drop by at least this many centipawns per pawn of material claimed. */
const MIN_CP_PER_PAWN = 70

function detectMaterialLoss(
  fenBefore: string,
  fenAfter: string,
  evalBefore: PositionEval,
  evalAfter: PositionEval,
  mover: MyColor,
): BlunderLoss | null {
  if (evalBefore.mate !== null || evalAfter.mate !== null) return null
  if (!evalBefore.bestMove || !evalAfter.bestMove) return null
  const drop = moveSwingCp(evalBefore, evalAfter, mover === 'white')
  const claimable = (net: number) => net >= MIN_NET && drop >= net * MIN_CP_PER_PAWN
  const opponent: MyColor = mover === 'white' ? 'black' : 'white'
  const reply = lineResult(fenBefore, fenAfter, evalAfter.bestMove, opponent)
  const better = lineResult(fenBefore, fenBefore, evalBefore.bestMove, mover)
  if (!reply || !better) return null

  // Material that was going anyway, or that still comes, isn't this move's doing.
  if (reply.outcome && claimable(reply.net) && better.net >= 0)
    return { kind: 'material', ...reply.outcome }
  if (better.outcome && claimable(better.net) && reply.outcome && reply.net >= 0)
    return { kind: 'material-missed', ...better.outcome }
  return null
}

/**
 * What a mistake cost by the stored evals: a mate allowed or missed, else material lost at the end
 * of the engine's reply, or left untaken from its better move. Null whenever that leaves any doubt.
 */
export function detectBlunderLoss(
  fenBefore: string,
  fenAfter: string,
  evalBefore: PositionEval,
  evalAfter: PositionEval,
  mover: MyColor,
): BlunderLoss | null {
  const sign = mover === 'white' ? 1 : -1
  const mateBefore = (evalBefore.mate ?? 0) * sign
  const mateAfter = (evalAfter.mate ?? 0) * sign
  // The opponent is to move after the mistake, so the count starts with their next move.
  if (mateAfter < 0 && mateBefore >= 0) return { kind: 'mate-allowed', moves: -mateAfter }
  if (mateBefore > 0 && mateAfter <= 0) return { kind: 'mate-missed', moves: mateBefore }
  return detectMaterialLoss(fenBefore, fenAfter, evalBefore, evalAfter, mover)
}

const PLURALS_ES: Record<PieceCount['piece'], string> = {
  q: 'damas',
  r: 'torres',
  b: 'alfiles',
  n: 'caballos',
  p: 'peones',
}
const NUMBERS: Record<Locale, string[]> = {
  en: ['', '', 'two', 'three', 'four', 'five', 'six'],
  es: ['', '', 'dos', 'tres', 'cuatro', 'cinco', 'seis'],
}

function listPieces(pieces: PieceCount[], locale: Locale): string {
  const names = pieces.map(({ piece, count }) => {
    const name = pieceName(piece, locale).toLowerCase()
    if (count > 1) {
      const plural = locale === 'es' ? PLURALS_ES[piece] : `${name}s`
      return `${NUMBERS[locale][count] ?? count} ${plural}`
    }
    if (piece === 'q') return pieceWithArticle(piece, locale)
    if (locale === 'es') return `${piece === 'r' ? 'una' : 'un'} ${name}`
    return `a ${name}`
  })
  const and = locale === 'es' ? ' y ' : ' and '
  return names.length > 1 ? `${names.slice(0, -1).join(', ')}${and}${names.at(-1)}` : names[0]
}

export function describeBlunderLoss(loss: BlunderLoss, locale: Locale = getLocale()): string {
  const es = locale === 'es'
  switch (loss.kind) {
    case 'mate-allowed':
      if (loss.moves === 1)
        return es
          ? 'Esto permite jaque mate en la siguiente jugada.'
          : 'This allows checkmate on the next move.'
      return es
        ? `Esto permite un jaque mate forzado en ${loss.moves} jugadas.`
        : `This allows a forced checkmate in ${loss.moves} moves.`
    case 'mate-missed':
      if (loss.moves === 1)
        return es
          ? 'Esto deja escapar un jaque mate en una jugada.'
          : 'This misses checkmate in one move.'
      return es
        ? `Esto deja escapar un jaque mate forzado en ${loss.moves} jugadas.`
        : `This misses a forced checkmate in ${loss.moves} moves.`
    case 'material':
    case 'material-missed': {
      const missed = loss.kind === 'material-missed'
      if ('promoted' in loss) {
        const piece = pieceName(loss.promoted, locale).toLowerCase()
        if (missed)
          return es
            ? `Esto deja pasar la ocasión de coronar un peón y convertirlo en ${piece}.`
            : `This misses a chance to promote a pawn to a ${piece}.`
        return es
          ? `Con la mejor respuesta, esto permite que un peón corone y se convierta en ${piece}.`
          : `With the best reply, this lets a pawn promote to a ${piece}.`
      }
      const lost = listPieces(loss.lost, locale)
      const pieces =
        loss.won.length === 0
          ? lost
          : `${lost} ${es ? 'a cambio de' : 'in exchange for'} ${listPieces(loss.won, locale)}`
      if (missed)
        return es
          ? `Esto deja pasar la ocasión de capturar ${pieces}.`
          : `This misses a chance to take ${pieces}.`
      return es
        ? `Con la mejor respuesta, esto pierde ${pieces}.`
        : `With the best reply, this loses ${pieces}.`
    }
  }
}

function netLoss(loss: BlunderLoss): number {
  if (loss.kind !== 'material' || 'promoted' in loss) return 0
  const sum = (pieces: PieceCount[]) =>
    pieces.reduce((acc, { piece, count }) => acc + count * PIECE_VALUES[piece]!, 0)
  return sum(loss.lost) - sum(loss.won)
}

/** The sentences explaining a mistake: an allowed mate outweighs any tactic, a missed one goes
 *  before it, and material only stands in when no tactic was found, or just a hanging piece worth
 *  half the loss or less. */
export function explainBlunder(
  reason: BlunderReason | null,
  loss: BlunderLoss | null,
  locale: Locale = getLocale(),
): string | null {
  if (loss?.kind === 'mate-allowed') return describeBlunderLoss(loss, locale)
  const tactic = reason && describeBlunderReason(reason, locale)
  if (loss?.kind === 'mate-missed')
    return [describeBlunderLoss(loss, locale), tactic].filter(Boolean).join(' ')
  if (!loss) return tactic
  const minor =
    reason?.kind === 'hanging-piece' &&
    netLoss(loss) >= 2 * PIECE_VALUES[reason.piece as PieceSymbol]!
  return tactic && !minor ? tactic : describeBlunderLoss(loss, locale)
}
