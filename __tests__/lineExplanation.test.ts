import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { explainLine } from '@/lib/lineExplanation'

function fenAfter(moves: string[]): string {
  const chess = new Chess()
  for (const san of moves) chess.move(san)
  return chess.fen()
}

describe('explainLine', () => {
  it('explains a back-rank mate in 1', () => {
    const line = explainLine('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['Ra8#'], 'en')
    expect(line.mate).toBe(true)
    expect(line.plies).toEqual([
      {
        moveNumber: 1,
        color: 'white',
        san: 'Ra8#',
        mine: true,
        description: 'Rook to a8, checkmate',
        forced: null,
      },
    ])
  })

  it("marks a reply that is the opponent's only legal move", () => {
    const line = explainLine('7k/8/5K2/8/8/8/8/6R1 w - - 0 1', ['Kf7', 'Kh7', 'Rh1#'], 'en')
    expect(line.mate).toBe(true)
    expect(line.plies.map((p) => [p.san, p.mine, p.forced])).toEqual([
      ['Kf7', true, null],
      ['Kh7', false, 'their only legal move'],
      ['Rh1#', true, null],
    ])
  })

  it('counts the ways out of check', () => {
    const fen = fenAfter(['e4', 'e5', 'Bc4', 'Nc6'])
    const line = explainLine(fen, ['Bxf7+', 'Kxf7'], 'es')
    expect(line.mate).toBe(false)
    expect(line.plies[0].description).toBe('Alfil captura Peón en f7, jaque')
    expect(line.plies[1].forced).toBe('una de solo 2 formas de salir del jaque')
  })

  it('leaves free replies unexplained in a non-mate plan', () => {
    const line = explainLine(new Chess().fen(), ['e4', 'e5', 'Nf3'], 'en')
    expect(line.mate).toBe(false)
    expect(line.plies.map((p) => p.forced)).toEqual([null, null, null])
    expect(line.plies.map((p) => `${p.moveNumber}${p.color}`)).toEqual([
      '1white',
      '1black',
      '2white',
    ])
  })

  it('stops at the first illegal move', () => {
    const line = explainLine(new Chess().fen(), ['e4', 'Ke2', 'Nf3'], 'en')
    expect(line.plies.map((p) => p.san)).toEqual(['e4'])
    expect(line.mate).toBe(false)
  })
})
