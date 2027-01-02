import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { START_FEN } from '@/lib/positions'
import {
  MAX_ATTACKED_SQUARES,
  MIDDLEGAME_MIN_PLIES,
  answersFor,
  attackedSquares,
  chooseVisionLine,
  matchesPrompt,
  missesAreSquares,
  movePrompt,
  parseSquareInput,
  parseVisionSetup,
  pickStartPly,
  pieceDestinations,
  piecePromptFen,
  randomAttackPrompt,
  randomColorSquare,
  randomGameMoves,
  randomPiecePrompt,
  randomSquare,
  resolveSide,
  shuffledAttackPieces,
  sidesFor,
  squareColor,
  visionScore,
} from '@/lib/vision'

/** A seeded generator, so random picks are reproducible. */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32
    return state / 2 ** 32
  }
}

describe('parseVisionSetup', () => {
  it('reads the options a link names, leaving out what it or the mode lacks', () => {
    expect(parseVisionSetup({ mode: 'weak', answer: 'type', side: 'black' })).toEqual({
      mode: 'weak',
      answer: 'type',
      side: 'black',
    })
    expect(parseVisionSetup({ mode: 'weak', answer: 'x', side: ['white'] })).toEqual({
      mode: 'weak',
    })
    expect(parseVisionSetup({ mode: 'game', side: 'both' })).toEqual({ mode: 'game' })
    expect(parseVisionSetup({ mode: 'nope', side: 'black' })).toEqual({})
  })
})

describe('randomSquare / resolveSide / sidesFor', () => {
  it('returns valid squares, covering the edges', () => {
    expect(randomSquare(() => 0)).toBe('a1')
    expect(randomSquare(() => 0.999)).toBe('h8')
    const random = seeded(1)
    for (let i = 0; i < 200; i++) expect(randomSquare(random)).toMatch(/^[a-h][1-8]$/)
  })

  it('picks a side only for both', () => {
    expect(resolveSide('black', () => 0)).toBe('black')
    expect(resolveSide('both', () => 0.1)).toBe('white')
    expect(resolveSide('both', () => 0.9)).toBe('black')
  })

  it('offers both only outside game modes', () => {
    expect(sidesFor('squares')).toContain('both')
    expect(sidesFor('middlegame')).toEqual(['white', 'black'])
  })

  it('has one side and one answer for color mode', () => {
    expect(sidesFor('color')).toEqual(['white'])
    expect(answersFor('color')).toEqual(['click'])
    expect(sidesFor('attacks')).toEqual(['white', 'black', 'both'])
    expect(answersFor('attacks')).toEqual(['click'])
    expect(sidesFor('forcing')).toEqual(['white', 'black', 'both'])
    expect(answersFor('forcing')).toEqual(['click'])
    expect(answersFor('squares')).toEqual(['click', 'type'])
  })
})

describe('squareColor / randomColorSquare / visionScore', () => {
  const squares = [...'abcdefgh'].flatMap((f) => [...'12345678'].map((r) => f + r))

  it('is right on all 64 squares', () => {
    const chess = new Chess()
    for (const s of squares) expect(squareColor(s), s).toBe(chess.squareColor(s as 'a1'))
    expect(squareColor('a1')).toBe('dark')
    expect(squareColor('h1')).toBe('light')
    expect(squareColor('f5')).toBe('light')
  })

  it('never repeats a square and reaches all of them', () => {
    const random = seeded(7)
    const seen = new Set<string>()
    let previous: string | null = null
    for (let i = 0; i < 3000; i++) {
      const next = randomColorSquare(previous, random)
      expect(next).not.toBe(previous)
      seen.add(next)
      previous = next
    }
    expect(seen.size).toBe(64)
    expect(randomColorSquare('h8', () => 0.999)).toBe('g8')
  })

  it("doesn't give the next color away: it's near even whatever came before", () => {
    for (const previous of squares) {
      const same = Array.from({ length: 63 }, (_, i) =>
        randomColorSquare(previous, () => (i + 0.5) / 63),
      ).filter((s) => squareColor(s) === squareColor(previous))
      expect(same).toHaveLength(31)
    }
  })

  it("takes a point per miss only in color mode's time trials", () => {
    expect(visionScore('color', 'time', 10, 4)).toBe(6)
    expect(visionScore('color', 'time', 3, 5)).toBe(0)
    expect(visionScore('color', 'streak', 10, 1)).toBe(10)
    expect(visionScore('attacks', 'time', 7, 2)).toBe(7)
    expect(visionScore('squares', 'time', 10, 4)).toBe(10)
  })
})

describe('pieceDestinations', () => {
  it('moves a knight from the corner', () => {
    expect(pieceDestinations('n', 'white', 'a1').sort()).toEqual(['b3', 'c2'])
  })

  it('slides on an empty board', () => {
    expect(pieceDestinations('r', 'white', 'd4')).toHaveLength(14)
    expect(pieceDestinations('b', 'black', 'a1')).toHaveLength(7)
    expect(pieceDestinations('q', 'white', 'd4')).toHaveLength(27)
    expect(pieceDestinations('k', 'white', 'e1').sort()).toEqual(['d1', 'd2', 'e2', 'f1', 'f2'])
  })

  it('pushes pawns forward, two from their start rank', () => {
    expect(pieceDestinations('p', 'white', 'e2').sort()).toEqual(['e3', 'e4'])
    expect(pieceDestinations('p', 'white', 'e3')).toEqual(['e4'])
    expect(pieceDestinations('p', 'black', 'e7').sort()).toEqual(['e5', 'e6'])
  })
})

describe('randomPiecePrompt', () => {
  it('always gives a reachable, non-promoting destination', () => {
    const random = seeded(7)
    for (let i = 0; i < 300; i++) {
      const color = i % 2 === 0 ? 'white' : 'black'
      const prompt = randomPiecePrompt(color, random)
      expect(pieceDestinations(prompt.piece, color, prompt.from)).toContain(prompt.to)
      if (prompt.piece === 'p') expect(prompt.to).not.toMatch(/[18]$/)
    }
  })

  it('builds a display FEN with just the piece', () => {
    expect(piecePromptFen({ piece: 'n', color: 'black', from: 'c6', to: 'd4' })).toBe(
      '8/8/2n5/8/8/8/8/8 b - - 0 1',
    )
    expect(piecePromptFen({ piece: 'k', color: 'white', from: 'h1', to: 'g1' })).toBe(
      '8/8/8/8/8/8/8/7K w - - 0 1',
    )
  })
})

describe('movePrompt / matchesPrompt', () => {
  it('describes a plain move', () => {
    const prompt = movePrompt(START_FEN, 'Nf3')
    expect(prompt).toMatchObject({
      san: 'Nf3',
      piece: 'n',
      color: 'white',
      from: 'g1',
      to: 'f3',
      enPassant: false,
      disambiguated: false,
    })
    expect(matchesPrompt(prompt, 'g1', 'f3')).toBe(true)
    expect(matchesPrompt(prompt, 'b1', 'c3')).toBe(false)
  })

  it('flags a move SAN has to disambiguate', () => {
    // Knights on b1 and f3 can both reach d2.
    const fen = new Chess()
    for (const san of ['Nf3', 'e6', 'd3', 'e5']) fen.move(san)
    const prompt = movePrompt(fen.fen(), 'Nbd2')
    expect(prompt).toMatchObject({ san: 'Nbd2', from: 'b1', disambiguated: true })
    expect(matchesPrompt(prompt, 'f3', 'd2')).toBe(false)
  })

  it('flags en passant and needs the promotion piece', () => {
    const ep = movePrompt('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6')
    expect(ep.enPassant).toBe(true)
    const promo = movePrompt('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', 'e8=N')
    expect(promo.promotion).toBe('n')
    expect(matchesPrompt(promo, 'e7', 'e8', 'n')).toBe(true)
    expect(matchesPrompt(promo, 'e7', 'e8', 'q')).toBe(false)
  })

  it('describes castling as the king move', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(movePrompt(fen, 'O-O')).toMatchObject({ from: 'e1', to: 'g1', piece: 'k' })
  })
})

describe('game lines', () => {
  it('generates a legal random game', () => {
    const moves = randomGameMoves(60, seeded(3))
    expect(moves.length).toBeGreaterThan(0)
    expect(moves.length).toBeLessThanOrEqual(60)
    const chess = new Chess()
    for (const san of moves) chess.move(san)
  })

  it('starts the middlegame past the opening with moves left', () => {
    for (const r of [0, 0.5, 0.999]) {
      const ply = pickStartPly(60, () => r)
      expect(ply).toBeGreaterThanOrEqual(16)
      expect(ply).toBeLessThanOrEqual(50)
    }
  })

  const game = (id: string, plies: number, initialFen = START_FEN, isMine = true) => ({
    id,
    rules: 'chess',
    initialFen,
    movesSan: randomGameMoves(plies, seeded(plies)),
    isMine,
  })

  it('prefers games not played recently', () => {
    const games = [game('a', 40), game('b', 40)]
    expect(chooseVisionLine(games, 'game', ['a'], () => 0).gameId).toBe('b')
    // All excluded: any game beats a generated one.
    expect(chooseVisionLine(games, 'game', ['a', 'b'], () => 0).gameId).toBe('a')
  })

  it('skips short and non-standard games for the middlegame', () => {
    const games = [
      game('short', MIDDLEGAME_MIN_PLIES - 1),
      game('fen', 60, '8/8/8/8/8/8/8/K6k w - - 0 1'),
      game('ok', 60),
    ]
    const line = chooseVisionLine(games, 'middlegame', [], () => 0)
    expect(line.gameId).toBe('ok')
    expect(line.startPly).toBeGreaterThanOrEqual(16)
  })

  it('skips games marked "Not me"', () => {
    const games = [game('theirs', 40, START_FEN, false), game('mine', 40)]
    expect(chooseVisionLine(games, 'game', [], () => 0).gameId).toBe('mine')
  })

  it('generates a game when none is usable', () => {
    const line = chooseVisionLine([], 'middlegame', [], seeded(5))
    expect(line.gameId).toBeNull()
    expect(line.initialFen).toBe(START_FEN)
    expect(line.startPly).toBe(Math.min(20, line.movesSan.length))
  })

  it('generates another middlegame line when the first ends too soon', () => {
    // Plays fool's mate first, then seeded random moves.
    const script = ['f3', 'e5', 'g4', 'Qh4#']
    const chess = new Chess()
    const picks = script.map((san) => {
      const moves = chess.moves()
      chess.move(san)
      return (moves.indexOf(san) + 0.5) / moves.length
    })
    const rest = seeded(5)
    const random = () => picks.shift() ?? rest()
    const line = chooseVisionLine([], 'middlegame', [], random)
    expect(picks).toHaveLength(0)
    expect(line.movesSan.length).toBeGreaterThanOrEqual(MIDDLEGAME_MIN_PLIES)
    expect(line.startPly).toBeLessThan(line.movesSan.length)
  })
})

describe('typing the square', () => {
  it('reads a square name, case and spaces ignored', () => {
    expect(parseSquareInput('e4')).toBe('e4')
    expect(parseSquareInput('E4')).toBe('e4')
    expect(parseSquareInput(' h8 ')).toBe('h8')
    expect(parseSquareInput('e')).toBeNull()
    expect(parseSquareInput('4e')).toBeNull()
    expect(parseSquareInput('i9')).toBeNull()
  })

  it("counts square misses everywhere but clicking a game's moves", () => {
    expect(missesAreSquares('squares', 'click')).toBe(true)
    expect(missesAreSquares('piece', 'click')).toBe(true)
    expect(missesAreSquares('color', 'click')).toBe(true)
    expect(missesAreSquares('attacks', 'click')).toBe(false)
    expect(missesAreSquares('forcing', 'click')).toBe(false)
    expect(missesAreSquares('game', 'click')).toBe(false)
    expect(missesAreSquares('middlegame', 'click')).toBe(false)
    expect(missesAreSquares('game', 'type')).toBe(true)
    expect(missesAreSquares('middlegame', 'type')).toBe(true)
  })
})

describe('attackedSquares', () => {
  const attacked = (placement: string, from: string) =>
    attackedSquares(new Chess(`${placement} w - - 0 1`, { skipValidation: true }), from).sort()

  it('gives a knight its jumps, whatever stands between or on them', () => {
    expect(attacked('8/8/8/8/8/8/8/N7', 'a1')).toEqual(['b3', 'c2'])
    // f3, hemmed in, with an enemy pawn on e5 and an own one on d4.
    expect(attacked('8/8/8/4p3/3PPP2/4PNP1/4PPP1/8', 'f3')).toEqual(
      ['d2', 'd4', 'e1', 'e5', 'g1', 'g5', 'h2', 'h4'].sort(),
    )
  })

  it('stops a slider at the first piece in its way, that square included', () => {
    expect(attacked('8/8/8/8/8/8/8/B7', 'a1')).toEqual(['b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8'])
    expect(attacked('8/6p1/8/8/3p4/8/8/B7', 'a1')).toEqual(['b2', 'c3', 'd4'])
    // An own piece too: it's defended.
    expect(attacked('8/8/8/8/3P4/8/8/B7', 'a1')).toEqual(['b2', 'c3', 'd4'])
    expect(attacked('8/8/8/p7/8/8/8/R2n4', 'a1')).toEqual(
      ['a2', 'a3', 'a4', 'a5', 'b1', 'c1', 'd1'].sort(),
    )
    expect(attacked('8/8/8/8/8/p7/1p6/Q1p5', 'a1')).toEqual(['a2', 'a3', 'b1', 'b2', 'c1'])
  })

  it("gives a pawn its two diagonals forward, empty or not, and none of the board's far side", () => {
    expect(attacked('8/8/8/8/4p3/4P3/8/8', 'e3')).toEqual(['d4', 'f4'])
    expect(attacked('8/8/8/8/8/8/P7/8', 'a2')).toEqual(['b3'])
    expect(attacked('8/7p/8/8/8/8/8/8', 'h7')).toEqual(['g6'])
  })
})

describe('randomAttackPrompt', () => {
  const pieces = ['p', 'n', 'b', 'r', 'q'] as const

  it('asks a set of bounded size about the only piece of its color', () => {
    const random = seeded(11)
    for (const color of ['white', 'black'] as const) {
      const letter = color === 'white' ? 'w' : 'b'
      for (const piece of pieces) {
        for (let i = 0; i < 40; i++) {
          const prompt = randomAttackPrompt(piece, color, random)
          const chess = new Chess(prompt.fen, { skipValidation: true })
          const placed = chess
            .board()
            .flat()
            .filter((s) => s !== null)
          expect(placed.filter((s) => s.color === letter)).toEqual([
            { square: prompt.from, type: piece, color: letter },
          ])
          expect(placed.length).toBeGreaterThanOrEqual(3)
          expect(placed.some((s) => s.type === 'p' && /[18]$/.test(s.square))).toBe(false)
          expect(prompt.squares).toEqual(attackedSquares(chess, prompt.from))
          expect(prompt.squares).not.toContain(prompt.from)
          expect(prompt.squares.length).toBeGreaterThan(0)
          expect(prompt.squares.length).toBeLessThanOrEqual(MAX_ATTACKED_SQUARES)
          // The first other piece is always one it attacks.
          expect(prompt.squares.some((s) => chess.get(s as Square))).toBe(true)
        }
      }
    }
  })

  it('ends even when the picks never vary', () => {
    for (const piece of pieces) {
      for (const pick of [0, 0.5, 0.999]) {
        const { squares } = randomAttackPrompt(piece, 'white', () => pick)
        expect(squares.length).toBeLessThanOrEqual(MAX_ATTACKED_SQUARES)
      }
    }
  })

  it('deals each piece once per round', () => {
    const random = seeded(3)
    for (let i = 0; i < 10; i++) {
      expect(shuffledAttackPieces(random).sort()).toEqual([...pieces].sort())
    }
  })
})
