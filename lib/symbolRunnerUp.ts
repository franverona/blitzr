import { describeEval, evalForSide, evalSymbol, formatEval, moveWinDrop } from './analysis'
import { getLocale } from './i18n/locale'
import type { Locale } from './i18n/locale'
import type { SymbolQuestion } from './symbols'
import type { PositionEval } from './types'

/** What the played move achieved, from the eval after it: the difference between `!` and `□`. */
function describeAchievement(
  answer: 'good' | 'only',
  after: PositionEval,
  mover: 'white' | 'black',
  es: boolean,
): string {
  const mate = evalForSide(after, mover).mate ?? 0
  if (mate === 1)
    return es
      ? 'Esta jugada fuerza jaque mate en la siguiente'
      : 'This move forces checkmate on the next one'
  if (mate > 1)
    return es
      ? `Esta jugada fuerza jaque mate en ${mate} jugadas`
      : `This move forces checkmate in ${mate} moves`
  if (answer === 'good') {
    if (es) return `Esta jugada deja mejor a las ${mover === 'white' ? 'blancas' : 'negras'}`
    return `This move leaves ${mover === 'white' ? 'White' : 'Black'} better`
  }
  if (evalSymbol(after) === '=')
    return es ? 'Esta jugada solo mantiene el equilibrio' : 'This move only keeps things level'
  return es ? 'Esta jugada solo limita los daños' : 'This move only limits the damage'
}

function describeRunnerUp(second: PositionEval, locale: Locale): string {
  const es = locale === 'es'
  // Only the opponent can be mating: `!` and `□` need the runner-up to be clearly worse.
  if (second.mate !== null) {
    const moves = Math.abs(second.mate)
    if (moves === 1)
      return es
        ? 'la segunda mejor permite jaque mate en la siguiente jugada'
        : 'the next-best one allows checkmate on the next move'
    return es
      ? `la segunda mejor permite un jaque mate forzado en ${moves} jugadas`
      : `the next-best one allows a forced checkmate in ${moves} moves`
  }
  const words = describeEval(second, locale)
  const verdict = /^(White|Black)/.test(words) ? words : words[0].toLowerCase() + words.slice(1)
  return es
    ? `la segunda mejor da ${formatEval(second)}: ${verdict}`
    : `the next-best one gives ${formatEval(second)}: ${verdict}`
}

/**
 * Why a move earned `!` or `□`: what it achieved against the runner-up. Only the runner-up's score
 * is stored, so this never says which move it was or what it loses. Null for other answers.
 */
export function describeRunnerUpGap(
  { answer, evalAfter, secondBest, orientation: mover }: SymbolQuestion,
  locale: Locale = getLocale(),
): string | null {
  if ((answer !== 'good' && answer !== 'only') || !evalAfter || !secondBest) return null
  const after = { ...evalAfter, bestMove: null }
  const second = { ...secondBest, bestMove: null }
  // The eval after the move is a separate search, which can come out no better than the runner-up.
  if (moveWinDrop(after, second, mover === 'white') <= 0) return null
  const es = locale === 'es'
  // Both score as better for the mover, in the same words.
  const sameWords = answer === 'good' && evalSymbol(after) === evalSymbol(second)
  const lessSo = sameWords ? (es ? ', pero menos' : ', but less so') : ''
  return `${describeAchievement(answer, after, mover, es)}; ${describeRunnerUp(second, locale)}${lessSo}.`
}
