import type { PieceSymbol } from 'chess.js'
import { evalSymbol } from './analysis'
import { getLocale } from './i18n/locale'
import type { Locale } from './i18n/locale'
import { materialDiff } from './material'
import { FEMININE_PIECES_ES, pieceName } from './san'
import { EVAL_SYMBOLS } from './symbols'
import type { PositionEval } from './types'

const PIECES = ['q', 'r', 'b', 'n', 'p'] as const
type Piece = (typeof PIECES)[number]
type Extras = Record<Piece, number>

/** What each side has that the other doesn't; a bishop and a knight cancel out like equal pieces. */
function extraPieces(fen: string): { white: Extras; black: Extras } {
  const placement = fen.split(' ')[0]
  const count = (letter: string) => placement.split(letter).length - 1
  const white = {} as Extras
  const black = {} as Extras
  for (const piece of PIECES) {
    const diff = count(piece.toUpperCase()) - count(piece)
    white[piece] = Math.max(diff, 0)
    black[piece] = Math.max(-diff, 0)
  }
  for (const [a, b] of [
    [white, black],
    [black, white],
  ]) {
    const swapped = Math.min(a.b, b.n)
    a.b -= swapped
    b.n -= swapped
  }
  return { white, black }
}

const NUMBERS: Record<Locale, string[]> = {
  en: ['two', 'three', 'four', 'five', 'six', 'seven', 'eight'],
  es: ['dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'],
}
const PLURALS_ES: Record<Piece, string> = {
  q: 'damas',
  r: 'torres',
  b: 'alfiles',
  n: 'caballos',
  p: 'peones',
}

function countedPiece(piece: PieceSymbol & Piece, count: number, locale: Locale): string {
  const name = pieceName(piece, locale).toLowerCase()
  if (count === 1) {
    return locale === 'es' ? `${FEMININE_PIECES_ES.has(piece) ? 'una' : 'un'} ${name}` : `a ${name}`
  }
  const number = NUMBERS[locale][count - 2] ?? count
  return `${number} ${locale === 'es' ? PLURALS_ES[piece] : `${name}s`}`
}

function listExtras(extras: Extras, locale: Locale): string {
  const items = PIECES.filter((p) => extras[p] > 0).map((p) => countedPiece(p, extras[p], locale))
  if (items.length < 2) return items.join('')
  return `${items.slice(0, -1).join(', ')} ${locale === 'es' ? 'y' : 'and'} ${items.at(-1)}`
}

/** The material balance in words, e.g. "White is up a knight and a pawn". */
export function describeMaterial(fen: string, locale: Locale = getLocale()): string {
  const es = locale === 'es'
  const { white, black } = extraPieces(fen)
  const whites = listExtras(white, locale)
  const blacks = listExtras(black, locale)
  if (!whites && !blacks) return es ? 'Material igualado' : 'Material is even'

  const diff = materialDiff(fen)
  if (diff === 0) {
    return es
      ? `Material casi igualado: las blancas tienen ${whites} por ${blacks}`
      : `Material is about even: White has ${whites} for ${blacks}`
  }
  const [more, less] = diff > 0 ? [whites, blacks] : [blacks, whites]
  const side = diff > 0 ? (es ? 'Las blancas' : 'White') : es ? 'Las negras' : 'Black'
  if (!less) return es ? `${side} tienen ${more} de más` : `${side} is up ${more}`
  return es
    ? `${side} tienen más material: ${more} por ${less}`
    : `${side} is ahead on material: ${more} for ${less}`
}

/** Why the material count doesn't explain the eval. */
export type MaterialNote = 'mate' | 'unsettled' | 'position' | 'compensated' | 'outweighed'

/** Null when the count explains the eval: the same side leads both, or neither does. */
export function materialNote(
  fen: string,
  evaluation: Pick<PositionEval, 'cp' | 'mate'>,
  bestSan: string | undefined,
): MaterialNote | null {
  const material = Math.sign(materialDiff(fen))
  const better = Math.sign(EVAL_SYMBOLS.indexOf('=') - EVAL_SYMBOLS.indexOf(evalSymbol(evaluation)))
  const agree = material === better
  if (evaluation.mate !== null) return agree ? null : 'mate'
  // Mid-exchange the count is off by whatever is about to be taken, so the position isn't the reason.
  const toMove = fen.split(' ')[1] === 'b' ? -1 : 1
  const changesCount = !!bestSan && /[x=]/.test(bestSan)
  if (changesCount && (!agree || material === -toMove)) return 'unsettled'
  if (agree) return null
  if (material === 0) return 'position'
  return better === 0 ? 'compensated' : 'outweighed'
}
