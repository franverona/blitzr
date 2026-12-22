import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { legalDestinations, moveBetween, legalCaptures } from '@/lib/legalMoves'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('legalDestinations', () => {
  it('returns every legal destination for a piece, none flagged as captures', () => {
    // White knight on b1 can hop to a3 or c3, nothing there to capture.
    const destinations = legalDestinations(START_FEN, 'b1')
    expect(destinations).toEqual(
      expect.arrayContaining([
        { to: 'a3', isCapture: false, isPromotion: false },
        { to: 'c3', isCapture: false, isPromotion: false },
      ]),
    )
    expect(destinations).toHaveLength(2)
  })

  it('flags a capture separately from a quiet move', () => {
    // White knight on e4 can go to a bunch of empty squares, and capture the
    // black pawn on f6.
    const fen = 'rnbqkb1r/pppppppp/5n2/8/4N3/8/PPPPPPPP/R1BQKB1R w KQkq - 4 4'
    const destinations = legalDestinations(fen, 'e4')
    expect(destinations).toContainEqual({ to: 'f6', isCapture: true, isPromotion: false })
    expect(destinations.filter((d) => d.isCapture)).toHaveLength(1)
  })

  it('returns an empty array for an empty square', () => {
    expect(legalDestinations(START_FEN, 'e4')).toEqual([])
  })

  it('flags a promotion move once, not once per promotion piece', () => {
    // White pawn on b7 can push to b8 or capture on a8/c8 — chess.js reports
    // four moves per to-square (one per promotable piece), which should
    // collapse into a single flagged destination each here.
    const fen = 'r1r1k3/1P6/8/8/8/8/8/6K1 w - - 0 1'
    const destinations = legalDestinations(fen, 'b7')
    expect(destinations).toEqual(
      expect.arrayContaining([
        { to: 'a8', isCapture: true, isPromotion: true },
        { to: 'b8', isCapture: false, isPromotion: true },
        { to: 'c8', isCapture: true, isPromotion: true },
      ]),
    )
    expect(destinations).toHaveLength(3)
  })
})

describe('moveBetween', () => {
  const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'

  it('finds the move joining two positions', () => {
    expect(moveBetween(START_FEN, AFTER_E4)).toEqual({ from: 'e2', to: 'e4' })
  })

  it('reports castling as the king move', () => {
    const before = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    const after = 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1'
    expect(moveBetween(before, after)).toEqual({ from: 'e1', to: 'g1' })
  })

  it('returns null without a previous position or when no single move joins them', () => {
    expect(moveBetween(undefined, START_FEN)).toBeNull()
    expect(moveBetween(START_FEN, START_FEN)).toBeNull()
    expect(moveBetween('not a fen', AFTER_E4)).toBeNull()
  })
})

describe('legalCaptures', () => {
  // It uses a private chess.js method: this fails if an upgrade changes it.
  it.each([
    ['open middlegame', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'],
    ['en passant', 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3'],
    ['capturing promotions', '1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1'],
    ['pinned piece', 'r3k3/4r3/8/3p4/8/4N3/8/R3K3 w - - 0 1'],
    ['in check', '4k3/8/8/8/1b6/8/3N1p2/R3K3 w - - 0 1'],
  ])('matches the public move list: %s', (_, fen) => {
    const chess = new Chess(fen)
    const expected = chess
      .moves({ verbose: true })
      .filter((m) => m.captured)
      .map((m) => ({ from: m.from, to: m.to, piece: m.captured }))
    expect(expected.length).toBeGreaterThan(0)
    expect(legalCaptures(chess)).toEqual(expected)
  })
})
