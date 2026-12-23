import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { describeBlunderLoss, detectBlunderLoss, explainBlunder } from '@/lib/blunderLoss'
import type { BlunderLoss, BlunderReason, MyColor, PositionEval } from '@/lib/types'

/** An eval whose engine line is `line`, from `fen`. */
function evaluation(
  fen: string,
  score: { cp: number } | { mate: number },
  line: string,
): PositionEval {
  const [san, ...bestLine] = line.split(' ').filter(Boolean)
  const move = san ? new Chess(fen).move(san) : null
  return {
    cp: null,
    mate: null,
    ...score,
    bestMove: move && { from: move.from, to: move.to, san: move.san, bestLine },
  }
}

/** `best` and `reply` are the engine's lines before and after `san`. */
function detect(
  fen: string,
  san: string,
  [before, best]: [number, string],
  [after, reply]: [number, string],
) {
  const { after: fenAfter, color } = new Chess(fen).move(san)
  return detectBlunderLoss(
    fen,
    fenAfter,
    evaluation(fen, { cp: before }, best),
    evaluation(fenAfter, { cp: after }, reply),
    color === 'w' ? 'white' : 'black',
  )
}

describe('detectBlunderLoss: mates', () => {
  const fen = new Chess().fen()
  const loss = (
    before: { cp: number } | { mate: number },
    after: { cp: number } | { mate: number },
    mover: MyColor,
  ) => detectBlunderLoss(fen, fen, evaluation(fen, before, ''), evaluation(fen, after, ''), mover)

  it('reports a mate allowed, by the mating side’s moves', () => {
    expect(loss({ cp: 0 }, { mate: -3 }, 'white')).toEqual({ kind: 'mate-allowed', moves: 3 })
    expect(loss({ cp: 0 }, { mate: 3 }, 'black')).toEqual({ kind: 'mate-allowed', moves: 3 })
  })

  it('reports a mate missed', () => {
    expect(loss({ mate: 2 }, { cp: 30 }, 'white')).toEqual({ kind: 'mate-missed', moves: 2 })
    expect(loss({ mate: -2 }, { cp: 30 }, 'black')).toEqual({ kind: 'mate-missed', moves: 2 })
  })

  it('prefers the mate allowed when both happen', () => {
    expect(loss({ mate: 2 }, { mate: -1 }, 'white')).toEqual({ kind: 'mate-allowed', moves: 1 })
  })

  it('says nothing about a mate that was already there, or is still there', () => {
    expect(loss({ mate: -4 }, { mate: -2 }, 'white')).toBeNull()
    expect(loss({ mate: 2 }, { mate: 5 }, 'white')).toBeNull()
    expect(loss({ mate: 4 }, { mate: 2 }, 'black')).toBeNull()
  })
})

describe('detectBlunderLoss: material', () => {
  // White's bishop on b5 is attacked by the c6 pawn.
  const attacked = 'rnbqkbnr/pp2pppp/2p5/1B1p4/8/4P3/PPPP1PPP/RNBQK1NR w KQkq - 0 3'

  it('reports a piece lost', () => {
    expect(detect(attacked, 'a3', [20, 'Be2 Nf6'], [-350, 'cxb5 Nf3 Nf6'])).toEqual({
      kind: 'material',
      lost: [{ piece: 'b', count: 1 }],
      won: [],
    })
  })

  it('reports it for Black too, with what came back', () => {
    // Net 5 pawns: a 300 cp drop is too little to back it.
    const fen = 'r1bqkb1r/pppppppp/2n5/4P2n/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3'
    expect(detect(fen, 'a6', [20, 'g6 d4'], [320, 'Qxh5 Nxe5 Qxe5 e6 Qg3'])).toBeNull()
    expect(detect(fen, 'a6', [20, 'g6 d4'], [500, 'Qxh5 Nxe5 Qxe5 d6 Qg3'])).toEqual({
      kind: 'material',
      lost: [{ piece: 'n', count: 2 }],
      won: [{ piece: 'p', count: 1 }],
    })
  })

  it('says nothing when the eval drop is smaller than the material claimed', () => {
    expect(detect(attacked, 'a3', [20, 'Be2 Nf6'], [-150, 'cxb5 Nf3 Nf6'])).toBeNull()
  })

  it('says nothing about an even trade', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3'
    expect(detect(fen, 'O-O', [30, 'Nc3 Nf6'], [-300, 'a6 Bxc6 dxc6 d3 Nf6'])).toBeNull()
  })

  it('says nothing when the line stops in the middle of an exchange', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 2 3'
    // Bxc6 is met by a recapture.
    expect(detect(fen, 'h6', [30, 'Nf6 d3'], [330, 'Bxc6'])).toBeNull()
    expect(detect(fen, 'h6', [30, 'Nf6 d3'], [330, 'Bxc6 bxc6 d3'])).toBeNull()
  })

  it('says nothing about material that was going anyway', () => {
    expect(detect(attacked, 'a3', [-300, 'd4 cxb5 Nf3'], [-650, 'cxb5 Nf3 Nf6'])).toBeNull()
  })

  it('reports a pawn allowed to promote', () => {
    const fen = '8/8/8/8/8/p5k1/8/1B4K1 w - - 0 1'
    expect(detect(fen, 'Be4', [0, 'Ba2 Kf3'], [-700, 'a2 Kf1 a1=Q+ Ke2'])).toEqual({
      kind: 'material',
      promoted: 'q',
    })
  })

  it('reports material left untaken', () => {
    const fen = 'rnbqkbnr/pp2pppp/2p5/1B1p4/8/4P3/PPPP1PPP/RNBQK1NR b KQkq - 0 3'
    expect(detect(fen, 'a5', [-350, 'cxb5 Nf3 Nf6'], [20, 'Be2 Nf6'])).toEqual({
      kind: 'material-missed',
      lost: [{ piece: 'b', count: 1 }],
      won: [],
    })
  })

  it('says nothing without a stored line, or with one that does not replay', () => {
    expect(detect(attacked, 'a3', [20, ''], [-350, 'cxb5'])).toBeNull()
    expect(detect(attacked, 'a3', [20, 'Be2'], [-350, ''])).toBeNull()
    expect(detect(attacked, 'a3', [20, 'Be2'], [-350, 'cxb5 Qh8'])).toBeNull()
  })

  it('works on older analyses, which store the move without its line', () => {
    expect(detect(attacked, 'a3', [20, 'Be2'], [-350, 'cxb5'])).toMatchObject({ kind: 'material' })
  })
})

describe('describeBlunderLoss', () => {
  const cases: [BlunderLoss, string, string][] = [
    [
      { kind: 'mate-allowed', moves: 1 },
      'This allows checkmate on the next move.',
      'Esto permite jaque mate en la siguiente jugada.',
    ],
    [
      { kind: 'mate-missed', moves: 3 },
      'This misses a forced checkmate in 3 moves.',
      'Esto deja escapar un jaque mate forzado en 3 jugadas.',
    ],
    [
      {
        kind: 'material',
        lost: [
          { piece: 'r', count: 1 },
          { piece: 'p', count: 2 },
        ],
        won: [{ piece: 'n', count: 1 }],
      },
      'With the best reply, this loses a rook and two pawns in exchange for a knight.',
      'Con la mejor respuesta, esto pierde una torre y dos peones a cambio de un caballo.',
    ],
    [
      { kind: 'material-missed', lost: [{ piece: 'q', count: 1 }], won: [] },
      'This misses a chance to take the queen.',
      'Esto deja pasar la ocasión de capturar la dama.',
    ],
    [
      { kind: 'material', promoted: 'q' },
      'With the best reply, this lets a pawn promote to a queen.',
      'Con la mejor respuesta, esto permite que un peón corone y se convierta en dama.',
    ],
  ]

  it.each(cases)('words %o', (loss, en, es) => {
    expect(describeBlunderLoss(loss, 'en')).toBe(en)
    expect(describeBlunderLoss(loss, 'es')).toBe(es)
  })
})

describe('explainBlunder', () => {
  const hanging = (piece: string): BlunderReason => ({ kind: 'hanging-piece', piece, square: 'd4' })
  const material: BlunderLoss = {
    kind: 'material',
    lost: [{ piece: 'n', count: 1 }],
    won: [{ piece: 'p', count: 1 }],
  }

  it('lets an allowed mate replace the tactic, and a missed one go before it', () => {
    expect(explainBlunder(hanging('p'), { kind: 'mate-allowed', moves: 2 }, 'en')).toBe(
      'This allows a forced checkmate in 2 moves.',
    )
    expect(explainBlunder(hanging('p'), { kind: 'mate-missed', moves: 2 }, 'en')).toBe(
      'This misses a forced checkmate in 2 moves. This leaves the pawn on d4 hanging — it can be captured for free.',
    )
  })

  it('keeps the tactic over lost material, unless it names much less', () => {
    expect(explainBlunder(hanging('n'), material, 'en')).toContain('the knight on d4 hanging')
    expect(explainBlunder(hanging('p'), material, 'en')).toBe(
      'With the best reply, this loses a knight in exchange for a pawn.',
    )
  })

  it('falls back to either, or null', () => {
    expect(explainBlunder(null, material, 'en')).toContain('loses a knight')
    expect(explainBlunder(hanging('n'), null, 'en')).toContain('hanging')
    expect(explainBlunder(null, null, 'en')).toBeNull()
  })
})
