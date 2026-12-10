import { Chess } from 'chess.js'
import { getLocale } from './i18n/locale'
import type { Locale } from './i18n/locale'
import { describeMove, formatMoveSequence, type FormattedMove } from './san'

export interface ExplainedPly extends FormattedMove {
  /** The side that played the line's first move. */
  mine: boolean
  /** e.g. "Queen to h7, check". */
  description: string
  /** Why the opponent's reply was forced, when it was. */
  forced: string | null
}

export interface ExplainedLine {
  plies: ExplainedPly[]
  /** The line's last move gives checkmate. */
  mate: boolean
}

/** Replays `moves` from `fen`, describing each ply; stops at the first illegal move. */
export function explainLine(
  fen: string,
  moves: string[],
  locale: Locale = getLocale(),
): ExplainedLine {
  const es = locale === 'es'
  const chess = new Chess(fen)
  const plies: ExplainedPly[] = []
  const formatted = formatMoveSequence(fen, moves)
  for (const [i, san] of moves.entries()) {
    const mine = i % 2 === 0
    const before = chess.fen()
    const replies = mine ? 0 : chess.moves().length
    const inCheck = chess.inCheck()
    let played
    try {
      played = chess.move(san)
    } catch {
      break
    }
    let forced: string | null = null
    if (!mine && replies === 1) {
      forced = es ? 'su única jugada legal' : 'their only legal move'
    } else if (!mine && inCheck) {
      forced = es
        ? `una de solo ${replies} formas de salir del jaque`
        : `one of only ${replies} ways out of check`
    }
    plies.push({
      ...formatted[i],
      san: played.san,
      mine,
      description: describeMove(before, played.san, locale),
      forced,
    })
  }
  return { plies, mate: plies.length > 0 && chess.isCheckmate() }
}
