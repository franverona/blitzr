import { describe, expect, it } from 'vitest'
import { describeRunnerUpGap } from '@/lib/symbolRunnerUp'
import type { SymbolAnswer, SymbolQuestion } from '@/lib/symbols'

const cp = (value: number) => ({ cp: value, mate: null })
const mate = (value: number) => ({ cp: null, mate: value })

function question(
  answer: SymbolAnswer,
  orientation: 'white' | 'black',
  evalAfter: SymbolQuestion['evalAfter'],
  secondBest: SymbolQuestion['secondBest'],
): SymbolQuestion {
  return {
    key: 'rate:g:9',
    gameId: 'g',
    ply: 8,
    fen: '',
    orientation,
    choices: [],
    answer,
    evalBefore: cp(0),
    evalAfter,
    secondBest,
    bestMove: null,
  }
}

describe('describeRunnerUpGap', () => {
  it.each([
    [
      question('good', 'white', cp(120), cp(20)),
      'This move leaves White better; the next-best one gives +0.2: equal position.',
      'Esta jugada deja mejor a las blancas; la segunda mejor da +0.2: posición igualada.',
    ],
    [
      question('good', 'black', cp(-200), cp(-80)),
      'This move leaves Black better; the next-best one gives -0.8: slight edge for Black.',
      'Esta jugada deja mejor a las negras; la segunda mejor da -0.8: ligera ventaja para las negras.',
    ],
    [
      question('good', 'black', cp(-295), cp(-190)),
      'This move leaves Black better; the next-best one gives -1.9: Black is better, but less so.',
      'Esta jugada deja mejor a las negras; la segunda mejor da -1.9: mejor para las negras, pero menos.',
    ],
    [
      question('only', 'white', cp(10), cp(-300)),
      'This move only keeps things level; the next-best one gives -3.0: Black is winning.',
      'Esta jugada solo mantiene el equilibrio; la segunda mejor da -3.0: posición ganadora para las negras.',
    ],
    [
      question('only', 'black', cp(100), cp(250)),
      'This move only limits the damage; the next-best one gives +2.5: White is better.',
      'Esta jugada solo limita los daños; la segunda mejor da +2.5: mejor para las blancas.',
    ],
    [
      question('only', 'white', cp(0), mate(-3)),
      'This move only keeps things level; the next-best one allows a forced checkmate in 3 moves.',
      'Esta jugada solo mantiene el equilibrio; la segunda mejor permite un jaque mate forzado en 3 jugadas.',
    ],
    [
      question('good', 'black', cp(-100), mate(1)),
      'This move leaves Black better; the next-best one allows checkmate on the next move.',
      'Esta jugada deja mejor a las negras; la segunda mejor permite jaque mate en la siguiente jugada.',
    ],
    [
      question('good', 'white', mate(4), cp(0)),
      'This move forces checkmate in 4 moves; the next-best one gives 0.0: equal position.',
      'Esta jugada fuerza jaque mate en 4 jugadas; la segunda mejor da 0.0: posición igualada.',
    ],
    [
      question('good', 'black', mate(-1), cp(400)),
      'This move forces checkmate on the next one; the next-best one gives +4.0: White is winning.',
      'Esta jugada fuerza jaque mate en la siguiente; la segunda mejor da +4.0: posición ganadora para las blancas.',
    ],
  ])('%#: %s', (q, en, es) => {
    expect(describeRunnerUpGap(q, 'en')).toBe(en)
    expect(describeRunnerUpGap(q, 'es')).toBe(es)
  })

  it('says nothing for other answers, or without a runner-up', () => {
    expect(describeRunnerUpGap(question('fine', 'white', cp(0), cp(-300)))).toBeNull()
    expect(describeRunnerUpGap(question('only', 'white', cp(0), undefined))).toBeNull()
  })

  it('says nothing when the eval after the move is no better than the runner-up', () => {
    expect(describeRunnerUpGap(question('only', 'white', cp(-90), cp(-80)))).toBeNull()
    expect(describeRunnerUpGap(question('only', 'black', cp(90), cp(80)))).toBeNull()
    expect(describeRunnerUpGap(question('only', 'white', mate(-5), mate(-3)))).toBeNull()
  })
})
