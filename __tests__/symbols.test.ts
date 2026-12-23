import { describe, expect, it } from 'vitest'
import { buildPositions, START_FEN } from '@/lib/positions'
import {
  chooseSymbolQuestions,
  gradeSymbolAnswer,
  symbolOf,
  toSymbolSource,
  type SymbolSource,
} from '@/lib/symbols'
import type { EvalSymbol } from '@/lib/analysis'
import type { PositionEval } from '@/lib/types'

const MOVES = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4', 'exd4', 'cxd4', 'Bb4+']

// A best move that's never the one played, so no ply counts as a found only move.
const at = (cp: number): PositionEval => ({
  cp,
  mate: null,
  bestMove: { from: 'a2', to: 'a3', san: 'a3', bestLine: [] },
})

function source(evals: PositionEval[]): SymbolSource {
  return { gameId: 'g', initialFen: START_FEN, movesSan: MOVES, evals }
}

// Level until 11. cxd4, which drops White from +0.2 to −2.
const EVALS = [...Array.from({ length: 11 }, () => at(20)), at(-200), at(-200)]

describe('chooseSymbolQuestions', () => {
  it('rates moves past the opening, with the position before and the move to judge', () => {
    const questions = chooseSymbolQuestions([source(EVALS)], 'rate', 10)
    expect(questions.map((q) => q.key).sort()).toEqual([
      'rate:g:10',
      'rate:g:11',
      'rate:g:12',
      'rate:g:9',
    ])
    const blunder = questions.find((q) => q.key === 'rate:g:11')!
    expect(blunder).toMatchObject({
      answer: 'blunder',
      ply: 10,
      fen: buildPositions(START_FEN, MOVES)[10],
      orientation: 'white',
      move: { san: 'cxd4', from: 'c3', to: 'd4' },
      choices: ['fine', 'inaccuracy', 'mistake', 'blunder'],
      evalBefore: { cp: 20, mate: null },
      evalAfter: { cp: -200, mate: null },
    })
    expect(questions.find((q) => q.key === 'rate:g:10')).toMatchObject({
      answer: 'fine',
      orientation: 'black',
    })
  })

  it('picks the answer first, so a rare one is as likely as a common one', () => {
    // Two answers on offer (fine, blunder): 0.6 picks the second.
    const rolls = [0.6, 0]
    const [question] = chooseSymbolQuestions([source(EVALS)], 'rate', 1, [], () => rolls.shift()!)
    expect(question.answer).toBe('blunder')
  })

  it('skips excluded keys', () => {
    const questions = chooseSymbolQuestions([source(EVALS)], 'rate', 10, ['rate:g:11'])
    expect(questions.map((q) => q.answer)).not.toContain('blunder')
    // The position after move 11, not the move itself.
    const otherMode = chooseSymbolQuestions([source(EVALS)], 'rate', 10, ['eval:g:11'])
    expect(otherMode.map((q) => q.answer)).toContain('blunder')
  })

  it('offers ! and □ where the analysis has a runner-up, and marks a found only move', () => {
    const evals = [...EVALS]
    // 9. d4 was the only move keeping the balance.
    evals[8] = {
      ...at(20),
      bestMove: { from: 'd2', to: 'd4', san: 'd4', bestLine: [] },
      secondBest: { cp: -300, mate: null },
    }
    const question = chooseSymbolQuestions([source(evals)], 'rate', 10).find(
      (q) => q.key === 'rate:g:9',
    )!
    expect(question.answer).toBe('only')
    expect(question.choices).toEqual(['good', 'only', 'fine', 'inaccuracy', 'mistake', 'blunder'])
    expect(question.secondBest).toEqual({ cp: -300, mate: null })
  })

  it('leaves the runner-up out when the answer is neither ! nor □', () => {
    const evals = [...EVALS]
    evals[8] = { ...at(20), secondBest: { cp: 10, mate: null } }
    const question = chooseSymbolQuestions([source(evals)], 'rate', 10).find(
      (q) => q.key === 'rate:g:9',
    )!
    expect(question.answer).toBe('fine')
    expect(question.secondBest).toBeUndefined()
  })

  it('skips forced moves, which have no runner-up to compare', () => {
    const evals = [...EVALS]
    evals[8] = { ...at(20), secondBest: null }
    const keys = chooseSymbolQuestions([source(evals)], 'rate', 10).map((q) => q.key)
    expect(keys).not.toContain('rate:g:9')
    expect(keys).toContain('rate:g:10')
  })

  it('evaluates positions from White’s side, skipping finished ones', () => {
    const evals = [...EVALS]
    evals[12] = { ...evals[12], bestMove: null }
    const questions = chooseSymbolQuestions([source(evals)], 'eval', 10)
    expect(questions.map((q) => q.key).sort()).toEqual([
      'eval:g:10',
      'eval:g:11',
      'eval:g:8',
      'eval:g:9',
    ])
    expect(questions.find((q) => q.key === 'eval:g:11')).toMatchObject({
      answer: '∓',
      ply: 11,
      orientation: 'white',
      fen: buildPositions(START_FEN, MOVES)[11],
    })
    expect(questions[0].choices).toHaveLength(7)
  })

  it('asks who is better, mapping each clear verdict to a side', () => {
    const evals = [...EVALS]
    evals[8] = { ...at(0), cp: null, mate: 3 }
    evals[9] = at(200)
    evals[10] = at(0)
    evals[11] = at(-200)
    evals[12] = { ...at(0), cp: null, mate: -2 }
    const questions = chooseSymbolQuestions([source(evals)], 'side', 10)
    expect(Object.fromEntries(questions.map((q) => [q.key, q.answer]))).toEqual({
      'side:g:8': 'white',
      'side:g:9': 'white',
      'side:g:10': 'equal',
      'side:g:11': 'black',
      'side:g:12': 'black',
    })
    expect(questions[0]).toMatchObject({
      choices: ['white', 'equal', 'black'],
      orientation: 'white',
    })
    expect(questions[0].move).toBeUndefined()
  })

  it('leaves slight edges out of who is better, even with nothing else to ask', () => {
    const slight = MOVES.map((_, i) => at(i % 2 ? 100 : -100)).concat(at(100))
    const symbols: EvalSymbol[] = ['⩲', '⩱']
    const evalQuestions = chooseSymbolQuestions([source(slight)], 'eval', 10)
    expect(evalQuestions.every((q) => symbols.includes(q.answer as EvalSymbol))).toBe(true)
    expect(evalQuestions).toHaveLength(5)
    expect(chooseSymbolQuestions([source(slight)], 'side', 10)).toEqual([])
  })

  it('ignores games whose analysis doesn’t match their moves', () => {
    expect(chooseSymbolQuestions([source(EVALS.slice(1))], 'eval', 10)).toEqual([])
  })
})

describe('gradeSymbolAnswer', () => {
  it('counts one band off as close for positions, crossing equal included', () => {
    expect(gradeSymbolAnswer('eval', '⩲', '⩲')).toBe('exact')
    expect(gradeSymbolAnswer('eval', '⩲', '±')).toBe('close')
    expect(gradeSymbolAnswer('eval', '⩲', '=')).toBe('close')
    expect(gradeSymbolAnswer('eval', '⩲', '⩱')).toBe('miss')
    expect(gradeSymbolAnswer('eval', '+−', '⩲')).toBe('miss')
  })

  it('rates moves exactly', () => {
    expect(gradeSymbolAnswer('rate', 'mistake', 'mistake')).toBe('exact')
    expect(gradeSymbolAnswer('rate', 'mistake', 'blunder')).toBe('miss')
  })

  it('never calls the wrong side close', () => {
    expect(gradeSymbolAnswer('side', 'equal', 'equal')).toBe('exact')
    expect(gradeSymbolAnswer('side', 'white', 'equal')).toBe('miss')
    expect(gradeSymbolAnswer('side', 'white', 'black')).toBe('miss')
  })
})

describe('symbolOf', () => {
  it('has a glyph for ratings and evals, and none for a side', () => {
    expect(symbolOf('blunder')).toBe('??')
    expect(symbolOf('±')).toBe('±')
    expect(symbolOf('white')).toBeNull()
  })
})

describe('toSymbolSource', () => {
  const game = { id: 'g', initialFen: START_FEN, movesSan: MOVES }

  it('pairs a game with an analysis covering every ply', () => {
    expect(toSymbolSource(game, EVALS)).toEqual(source(EVALS))
  })

  it('is null without moves, without an analysis or with one that falls short', () => {
    expect(toSymbolSource({ ...game, movesSan: null }, EVALS)).toBeNull()
    expect(toSymbolSource(game, undefined)).toBeNull()
    expect(toSymbolSource(game, EVALS.slice(1))).toBeNull()
  })

  it('gives one game fewer questions than asked when that is all it has', () => {
    const one = toSymbolSource(game, EVALS)!
    expect(chooseSymbolQuestions([one], 'rate', 20)).toHaveLength(4)
  })
})
