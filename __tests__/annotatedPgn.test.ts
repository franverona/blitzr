import { describe, expect, it } from 'vitest'
import { annotatedPgn, pgnClock, pgnEval } from '@/lib/annotatedPgn'
import type { PositionEval } from '@/lib/types'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const cp = (value: number): PositionEval => ({ cp: value, mate: null, bestMove: null })
const mate = (value: number): PositionEval => ({ cp: null, mate: value, bestMove: null })

const PGN = `[Event "Live Chess"]
[White "me"]
[Black "you"]
[Result "1-0"]

1. e4 {[%clk 0:02:59.9]} 1... e5 {[%clk 0:02:58]} 2. Qh5 {[%clk 0:02:57]} 2... Nc6 {[%clk 0:02:50]} 3. Bc4 {[%clk 0:02:55]} 3... Nf6 {[%clk 0:02:40]} 4. Qxf7# {[%clk 0:02:54]} 1-0
`
const MOVES = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']
const CLOCKS = [179.9, 178, 177, 170, 175, 160, 174]
const EVALS = [cp(20), cp(35), cp(30), cp(-10), cp(5), cp(-3), mate(1), mate(1)]

describe('pgnEval', () => {
  it('writes pawns with two decimals and mates as #N', () => {
    expect(pgnEval(cp(17))).toBe('0.17')
    expect(pgnEval(cp(-150))).toBe('-1.50')
    expect(pgnEval(cp(-0.4))).toBe('0.00')
    expect(pgnEval(mate(3))).toBe('#3')
    expect(pgnEval(mate(-2))).toBe('#-2')
  })
})

describe('pgnClock', () => {
  it('writes h:mm:ss, with tenths only when present', () => {
    expect(pgnClock(180)).toBe('0:03:00')
    expect(pgnClock(179.9)).toBe('0:02:59.9')
    expect(pgnClock(3725)).toBe('1:02:05')
    expect(pgnClock(59.96)).toBe('0:01:00')
  })
})

describe('annotatedPgn', () => {
  it('keeps the headers and comments each move with its eval and clock', () => {
    const out = annotatedPgn({
      pgn: PGN,
      initialFen: START,
      movesSan: MOVES,
      evals: EVALS,
      clocks: CLOCKS,
    })
    expect(out).toBe(
      '[Event "Live Chess"]\n[White "me"]\n[Black "you"]\n[Result "1-0"]\n\n' +
        '1. e4 { [%eval 0.35] [%clk 0:02:59.9] } 1... e5 { [%eval 0.30] [%clk 0:02:58] } ' +
        '2. Qh5 $6 { [%eval -0.10] [%clk 0:02:57] } 2... Nc6 { [%eval 0.05] [%clk 0:02:50] } ' +
        '3. Bc4 { [%eval -0.03] [%clk 0:02:55] } 3... Nf6 $4 $18 { [%eval #1] [%clk 0:02:40] } ' +
        '4. Qxf7# { [%clk 0:02:54] } 1-0\n',
    )
  })

  it('writes only clocks without analysis, and only evals without clocks', () => {
    const clocksOnly = annotatedPgn({
      pgn: PGN,
      initialFen: START,
      movesSan: MOVES,
      clocks: CLOCKS,
    })
    expect(clocksOnly).toContain('1. e4 { [%clk 0:02:59.9] } 1... e5 { [%clk 0:02:58] }')
    expect(clocksOnly).not.toContain('%eval')

    const evalsOnly = annotatedPgn({ pgn: PGN, initialFen: START, movesSan: MOVES, evals: EVALS })
    expect(evalsOnly).toContain('1. e4 { [%eval 0.35] } 1... e5 { [%eval 0.30] }')
    expect(evalsOnly).toContain('4. Qxf7# 1-0')
    expect(evalsOnly).not.toContain('%clk')
  })

  it('omits evals past a short analysis', () => {
    const out = annotatedPgn({
      pgn: PGN,
      initialFen: START,
      movesSan: MOVES,
      evals: EVALS.slice(0, 2),
    })
    expect(out).toContain('\n\n1. e4 { [%eval 0.35] } 1... e5 2. Qh5 Nc6 3. Bc4')
  })

  it('returns the stored PGN as is when there is nothing to add', () => {
    expect(annotatedPgn({ pgn: PGN, initialFen: START, movesSan: MOVES })).toBe(PGN)
    expect(
      annotatedPgn({ pgn: PGN, initialFen: START, movesSan: MOVES, evals: [], clocks: null }),
    ).toBe(PGN)
  })

  it('numbers moves from a custom start with Black to move', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 12'
    const pgn = `[SetUp "1"]\n[FEN "${fen}"]\n[Result "*"]\n\n12... Kd7 13. e4 *\n`
    const out = annotatedPgn({
      pgn,
      initialFen: fen,
      movesSan: ['Kd7', 'e4'],
      evals: [cp(500), cp(510), cp(520)],
    })
    expect(out).toBe(
      `[SetUp "1"]\n[FEN "${fen}"]\n[Result "*"]\n\n` +
        '12... Kd7 { [%eval 5.10] } 13. e4 { [%eval 5.20] } *\n',
    )
  })

  it('defaults the result to * without a Result header', () => {
    const out = annotatedPgn({
      pgn: '1. e4 e5 *',
      initialFen: START,
      movesSan: ['e4', 'e5'],
      clocks: [60, 60],
    })
    expect(out).toBe('1. e4 { [%clk 0:01:00] } 1... e5 { [%clk 0:01:00] } *\n')
  })

  it('marks only moves, eval band changes and the first move in time trouble per side', () => {
    const best = (san: string, value: number, second: number): PositionEval => ({
      cp: value,
      mate: null,
      bestMove: { from: '', to: '', san, bestLine: [] },
      secondBest: { cp: second, mate: null },
    })
    const out = annotatedPgn({
      pgn: '1. e4 e5 2. Nf3 *',
      initialFen: START,
      movesSan: ['e4', 'e5', 'Nf3'],
      // e5 is Black's only move: anything else would leave White clearly better.
      evals: [cp(20), best('e5', 30, 250), cp(30), cp(100)],
      timeTrouble: [1, 2, 3],
    })
    expect(out).toBe(
      '1. e4 $138 { [%eval 0.30] } 1... e5 $7 $139 { [%eval 0.30] } ' +
        '2. Nf3 $14 { [%eval 1.00] } *\n',
    )
  })
})
