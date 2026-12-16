import { describe, expect, it } from 'vitest'
import {
  biggestBlunder,
  blunderSeverity,
  describeEval,
  evalBarPercent,
  evalForSide,
  evalSymbol,
  findBlunders,
  formatEval,
  formatEvalBar,
  formatSwing,
  whiteToMove,
  winDropFromEqual,
} from '@/lib/analysis'
import type { Blunder, PositionEval } from '@/lib/types'

function cp(value: number): PositionEval {
  return { cp: value, mate: null, bestMove: null }
}

function mate(n: number): PositionEval {
  return { cp: null, mate: n, bestMove: null }
}

describe('findBlunders', () => {
  it('flags a white move that swings the eval sharply against white', () => {
    // ply 1 (white, e4): +20 -> +30, fine. ply 2 (black): +30 -> +40, fine.
    // ply 3 (white blunder): +40 -> -260, a ~300cp swing against the mover (white).
    const evals = [cp(20), cp(30), cp(40), cp(-260)]
    const movesSan = ['e4', 'e5', 'Qh5??']
    const blunders = findBlunders(evals, movesSan)
    expect(blunders).toHaveLength(1)
    expect(blunders[0]).toMatchObject({ ply: 3, moveSan: 'Qh5??', swingCp: 300 })
  })

  it("treats ply 1 as Black's move when the game starts with Black to move", () => {
    // A custom-position start (pasted PGN [FEN], Chess.com "from position")
    // with Black to move: ply 1 is Black's, so +10 -> +250 is Black's blunder.
    const blackToMoveFen = '4k3/8/8/8/8/8/8/4K3 b - - 0 1'
    const evals = [cp(10), cp(250), cp(250)]
    const movesSan = ['Kd7??', 'Kd2']
    const blunders = findBlunders(evals, movesSan, blackToMoveFen)
    expect(blunders).toHaveLength(1)
    expect(blunders[0]).toMatchObject({ ply: 1, swingCp: 240 })
    expect(whiteToMove(1, blackToMoveFen)).toBe(false)
    expect(whiteToMove(2, blackToMoveFen)).toBe(true)
  })

  it('flags a black move using the mirrored perspective', () => {
    // ply 2 is black's move; eval goes from +10 (roughly equal) to +250
    // (great for white) — bad for black by 240cp.
    const evals = [cp(0), cp(10), cp(250)]
    const movesSan = ['e4', 'Nf6??']
    const blunders = findBlunders(evals, movesSan)
    expect(blunders).toHaveLength(1)
    expect(blunders[0]).toMatchObject({ ply: 2, moveSan: 'Nf6??', swingCp: 240 })
  })

  it('does not flag small, normal swings', () => {
    const evals = [cp(0), cp(20), cp(10), cp(30)]
    const movesSan = ['e4', 'e5', 'Nf3']
    expect(findBlunders(evals, movesSan)).toEqual([])
  })

  it('treats a swing into a mate-losing position as a blunder', () => {
    const evals = [cp(50), mate(-3)]
    const movesSan = ['Rxe6??']
    const blunders = findBlunders(evals, movesSan)
    expect(blunders).toHaveLength(1)
    expect(blunders[0].ply).toBe(1)
  })

  it('does not flag a big cp drop that keeps the mover completely winning', () => {
    expect(findBlunders([cp(900), cp(650)], ['Qd2'])).toEqual([])
    expect(findBlunders([mate(3), cp(900)], ['Kh1'])).toEqual([])
  })

  it('flags the same cp drop near equality', () => {
    expect(findBlunders([cp(100), cp(-150)], ['Qd2'])).toHaveLength(1)
  })

  it('skips positions with a missing eval rather than throwing', () => {
    const evals = [cp(0), cp(20)]
    const movesSan = ['e4', 'e5', 'Nf3']
    expect(findBlunders(evals, movesSan)).toEqual([])
  })
})

describe('biggestBlunder', () => {
  it('returns null when there are no blunders', () => {
    expect(biggestBlunder([])).toBeNull()
  })

  it('returns the blunder with the largest win-% drop', () => {
    const blunders = [
      { ply: 1, moveSan: 'a', evalBefore: cp(0), evalAfter: cp(0), swingCp: 900, winDrop: 20 },
      { ply: 3, moveSan: 'b', evalBefore: cp(0), evalAfter: cp(0), swingCp: 300, winDrop: 40 },
      { ply: 5, moveSan: 'c', evalBefore: cp(0), evalAfter: cp(0), swingCp: 400, winDrop: 30 },
    ]
    expect(biggestBlunder(blunders)?.ply).toBe(3)
  })
})

describe('formatEvalBar', () => {
  it('drops the sign, and the decimal from 10 pawns up', () => {
    expect(formatEvalBar(cp(-143))).toBe('1.4')
    expect(formatEvalBar(cp(1234))).toBe('12')
    expect(formatEvalBar(mate(-2))).toBe('M2')
  })
})

describe('formatEval', () => {
  it('shows evals that round to zero as "0.0", never "-0.0" or "+0.0"', () => {
    expect(formatEval(cp(-3))).toBe('0.0')
    expect(formatEval(cp(4))).toBe('0.0')
    expect(formatEval(cp(0))).toBe('0.0')
    expect(formatEval(cp(-5))).toBe('-0.1')
  })

  it('formats a positive cp eval with a leading plus and one decimal', () => {
    expect(formatEval(cp(143))).toBe('+1.4')
  })

  it('formats a negative cp eval without a double sign', () => {
    expect(formatEval(cp(-320))).toBe('-3.2')
  })

  it('formats zero without a sign', () => {
    expect(formatEval(cp(0))).toBe('0.0')
  })

  it('formats mate scores for both sides', () => {
    expect(formatEval(mate(3))).toBe('M3')
    expect(formatEval(mate(-2))).toBe('-M2')
  })
})

describe('evalForSide', () => {
  it("keeps White's eval and flips Black's", () => {
    expect(evalForSide(cp(-960), 'white')).toEqual(cp(-960))
    expect(formatEval(evalForSide(cp(-960), 'black'))).toBe('+9.6')
    expect(formatEval(evalForSide(mate(-3), 'black'))).toBe('M3')
    expect(formatEval(evalForSide(cp(0), 'black'))).toBe('0.0')
  })
})

describe('evalBarPercent', () => {
  it('splits the bar evenly at an equal eval', () => {
    expect(evalBarPercent(cp(0))).toBeCloseTo(50, 1)
  })

  it('favors white for a positive eval', () => {
    expect(evalBarPercent(cp(300))).toBeGreaterThan(50)
  })

  it('favors black for a negative eval', () => {
    expect(evalBarPercent(cp(-300))).toBeLessThan(50)
  })

  it('saturates near full/empty for a large eval rather than reaching 0/100', () => {
    const percent = evalBarPercent(cp(2000))
    expect(percent).toBeGreaterThan(90)
    expect(percent).toBeLessThan(100)
  })

  it('nearly fills the bar for a white mate and nearly empties it for a black mate', () => {
    expect(evalBarPercent(mate(2))).toBe(99)
    expect(evalBarPercent(mate(-2))).toBe(1)
  })
})

describe('describeEval', () => {
  it('calls a small eval equal', () => {
    expect(describeEval(cp(20))).toBe('Equal position')
  })

  it('describes a slight edge, a clear edge, and a winning position per side', () => {
    expect(describeEval(cp(100))).toBe('Slight edge for White')
    expect(describeEval(cp(-100))).toBe('Slight edge for Black')
    expect(describeEval(cp(250))).toBe('White is better')
    expect(describeEval(cp(500))).toBe('White is winning')
    expect(describeEval(cp(-900))).toBe('Black is completely winning')
  })

  it('describes forced mates for both sides', () => {
    expect(describeEval(mate(4))).toBe('White has a forced mate')
    expect(describeEval(mate(-1))).toBe('Black has a forced mate')
  })

  it('describes evals in Spanish', () => {
    expect(describeEval(cp(20), 'es')).toBe('Posición igualada')
    expect(describeEval(cp(500), 'es')).toBe('Posición ganadora para las blancas')
    expect(describeEval(mate(4), 'es')).toBe('Mate forzado para las blancas')
  })
})

describe('blunderSeverity', () => {
  it('splits at the win-% drop of 400cp from equal', () => {
    expect(blunderSeverity(winDropFromEqual(200))).toBe('serious')
    expect(blunderSeverity(winDropFromEqual(399))).toBe('serious')
    expect(blunderSeverity(winDropFromEqual(400))).toBe('severe')
    expect(blunderSeverity(49)).toBe('severe')
  })
})

describe('formatSwing', () => {
  function blunder(evalBefore: PositionEval, evalAfter: PositionEval, swingCp: number): Blunder {
    return { ply: 1, moveSan: 'a6', evalBefore, evalAfter, swingCp, winDrop: 20 }
  }

  it('formats an ordinary swing in real pawns', () => {
    expect(formatSwing(blunder(cp(370), cp(580), 210))).toBe('2.1 pawns')
  })

  it('describes a swing into mate in words instead of the internal sentinel value', () => {
    // The 98_810 swingCp here is evalToCp's internal ±100,000 mate sentinel
    // at work, not a real pawn count — formatSwing must not display it raw.
    expect(formatSwing(blunder(cp(1190), mate(7), 98_810))).toBe('white has a forced mate')
  })

  it('describes a swing out of a mate in words too', () => {
    expect(formatSwing(blunder(mate(-2), cp(20), 99_980))).toBe('equal position')
  })

  it('formats an ordinary swing in Spanish', () => {
    expect(formatSwing(blunder(cp(370), cp(580), 210), 'es')).toBe('2.1 peones')
  })
})

describe('evalSymbol', () => {
  const at = (cp: number | null, mate: number | null = null) => evalSymbol({ cp, mate })

  it("follows describeEval()'s bands from White's side", () => {
    expect(at(0)).toBe('=')
    expect(at(-49)).toBe('=')
    expect(at(50)).toBe('⩲')
    expect(at(-120)).toBe('⩱')
    expect(at(150)).toBe('±')
    expect(at(-299)).toBe('∓')
    expect(at(300)).toBe('+−')
    expect(at(-900)).toBe('−+')
  })

  it('reads any mate as decisive', () => {
    expect(at(null, 5)).toBe('+−')
    expect(at(null, -1)).toBe('−+')
  })
})
