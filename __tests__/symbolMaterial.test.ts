import { describe, expect, it } from 'vitest'
import { describeMaterial, materialNote } from '@/lib/symbolMaterial'

const fen = (placement: string) => `${placement} w - - 0 1`
const EVEN = fen('4k3/pp6/8/8/8/8/PP6/4K3')
const WHITE_KNIGHT = fen('4k3/8/8/8/8/8/8/3NK3')
const BLACK_KNIGHT = fen('3nk3/8/8/8/8/8/8/4K3')

describe('describeMaterial', () => {
  it.each([
    [EVEN, 'Material is even', 'Material igualado'],
    // Bishop for knight.
    [fen('3nk3/8/8/8/8/8/8/3BK3'), 'Material is even', 'Material igualado'],
    [WHITE_KNIGHT, 'White is up a knight', 'Las blancas tienen un caballo de más'],
    [BLACK_KNIGHT, 'Black is up a knight', 'Las negras tienen un caballo de más'],
    // Two bishops against a knight, plus pawns.
    [
      fen('3nk3/8/8/8/8/8/PP6/2BBK3'),
      'White is up a bishop and two pawns',
      'Las blancas tienen un alfil y dos peones de más',
    ],
    [
      fen('3rk3/8/8/8/8/8/P7/3NK3'),
      'Black is ahead on material: a rook for a knight and a pawn',
      'Las negras tienen más material: una torre por un caballo y un peón',
    ],
    [
      fen('2rbk3/p7/8/8/8/8/8/3QK3'),
      'Material is about even: White has a queen for a rook, a bishop and a pawn',
      'Material casi igualado: las blancas tienen una dama por una torre, un alfil y un peón',
    ],
  ])('%s', (position, en, es) => {
    expect(describeMaterial(position, 'en')).toBe(en)
    expect(describeMaterial(position, 'es')).toBe(es)
  })
})

describe('materialNote', () => {
  const cp = (value: number) => ({ cp: value, mate: null })
  const mate = (value: number) => ({ cp: null, mate: value })

  it('says nothing when material and the eval agree', () => {
    expect(materialNote(EVEN, cp(0), 'Kd2')).toBeNull()
    expect(materialNote(WHITE_KNIGHT, cp(300), 'Kd2')).toBeNull()
    expect(materialNote(BLACK_KNIGHT, cp(-300), 'Kd7')).toBeNull()
    expect(materialNote(WHITE_KNIGHT, mate(3), 'Kd2')).toBeNull()
  })

  it('credits the position when material is even but a side is better', () => {
    expect(materialNote(EVEN, cp(150), 'Kd2')).toBe('position')
    expect(materialNote(EVEN, cp(-150), 'Kd2')).toBe('position')
  })

  it('tells a side ahead but level from one ahead but worse', () => {
    expect(materialNote(WHITE_KNIGHT, cp(0), 'Kd2')).toBe('compensated')
    expect(materialNote(WHITE_KNIGHT, cp(-200), 'Kd2')).toBe('outweighed')
  })

  it('calls the count unsettled when the best move captures or promotes', () => {
    expect(materialNote(WHITE_KNIGHT, cp(0), 'Rxd1')).toBe('unsettled')
    expect(materialNote(EVEN, cp(900), 'a8=Q+')).toBe('unsettled')
  })

  it('calls it unsettled when the side behind is about to capture, even if the eval agrees', () => {
    const blackToMove = WHITE_KNIGHT.replace(' w ', ' b ')
    expect(materialNote(blackToMove, cp(100), 'Rxd1')).toBe('unsettled')
    expect(materialNote(WHITE_KNIGHT, cp(300), 'Rxd8')).toBeNull()
  })

  it('puts a forced mate first', () => {
    expect(materialNote(EVEN, mate(2), 'Rxd1')).toBe('mate')
    expect(materialNote(WHITE_KNIGHT, mate(-2), undefined)).toBe('mate')
  })
})
