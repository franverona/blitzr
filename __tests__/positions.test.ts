import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { ENDGAME_LESSONS } from '@/lib/endgameTheory'
import { POSITION_LESSONS } from '@/lib/positionTheory'
import { START_FEN, isStandardChess, startsFromStandardPosition, swapColors } from '@/lib/positions'

describe('isStandardChess / startsFromStandardPosition', () => {
  const customFen = '4k3/8/8/8/8/8/8/4K3 b - - 0 1'

  it('accepts standard chess from the normal start for both', () => {
    const game = { rules: 'chess', initialFen: START_FEN }
    expect(isStandardChess(game)).toBe(true)
    expect(startsFromStandardPosition(game)).toBe(true)
  })

  it('keeps a custom-position start analyzable but out of opening matching', () => {
    const game = { rules: 'chess', initialFen: customFen }
    expect(isStandardChess(game)).toBe(true)
    expect(startsFromStandardPosition(game)).toBe(false)
  })

  it('rejects variants for both', () => {
    for (const rules of ['chess960', 'threecheck', 'crazyhouse', 'kingofthehill']) {
      const game = { rules, initialFen: START_FEN }
      expect(isStandardChess(game)).toBe(false)
      expect(startsFromStandardPosition(game)).toBe(false)
    }
  })
})

describe('swapColors', () => {
  it('mirrors the board, turn, castling rights and en passant square', () => {
    expect(swapColors('4k2r/8/8/8/3Pp3/8/8/R3K3 b Qk d3 3 20')).toBe(
      'r3k3/8/8/3pP3/8/8/8/4K2R w Kq d6 3 20',
    )
    expect(swapColors(START_FEN)).toBe(START_FEN.replace(' w ', ' b '))
  })

  it.each([...ENDGAME_LESSONS, ...POSITION_LESSONS])(
    'keeps the $slug line playable with the colors swapped',
    ({ initialFen, moves }) => {
      const original = new Chess(initialFen)
      const swapped = new Chess(swapColors(initialFen))
      for (const { san } of moves) {
        original.move(san)
        const mirrored = san.replace(/[1-8]/g, (rank) => String(9 - Number(rank)))
        expect(swapped.move(mirrored).san).toBe(mirrored)
      }
      expect(swapped.isCheckmate()).toBe(original.isCheckmate())
      expect(swapColors(swapColors(initialFen))).toBe(initialFen)
    },
  )
})
