import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { START_FEN } from '@/lib/positions'
import {
  FORCING_BATCH,
  FORCING_FIRST_PLY,
  MAX_FORCING_MOVES,
  chooseForcingPrompts,
  forcingMoves,
} from '@/lib/visionForcing'
import { randomGameMoves } from '@/lib/vision'

function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32
    return state / 2 ** 32
  }
}

describe('forcingMoves', () => {
  const sans = (fen: string) =>
    forcingMoves(fen)
      .map((m) => m.san)
      .sort()

  it('keeps two captures on the same square apart', () => {
    expect(sans('4k3/8/8/3p4/2P1P3/8/8/4K3 w - - 0 1')).toEqual(['cxd5', 'exd5'])
  })

  it('counts en passant only when it is allowed', () => {
    expect(sans('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2')).toEqual(['exd6'])
    expect(sans('4k3/8/8/3pP3/8/8/8/4K3 w - - 0 2')).toEqual([])
  })

  it('makes a promotion one answer, in it if any piece checks or it captures', () => {
    expect(sans('k7/4P3/8/8/8/8/8/4K3 w - - 0 1')).toEqual(['e8=Q+'])
    expect(sans('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1')).toEqual(['e8=N+'])
    expect(sans('8/4P3/7k/8/8/8/8/4K3 w - - 0 1')).toEqual([])
    expect(sans('3r4/4P2k/8/8/8/8/8/4K3 w - - 0 1')).toEqual(['exd8=Q'])
  })

  it('counts castling with check, as the king move', () => {
    const moves = forcingMoves('5k2/8/8/8/8/8/8/4K2R w K - 0 1')
    expect(moves.map((m) => m.san).sort()).toEqual(['O-O+', 'Rf1+', 'Rh8+'])
    expect(moves).toContainEqual({ from: 'e1', to: 'g1', san: 'O-O+' })
  })

  it('leaves out captures that are illegal in check', () => {
    expect(sans('4r2k/p7/8/8/Q7/8/8/4K3 w - - 0 1')).toEqual(['Qxe8+'])
  })

  it('counts checkmate', () => {
    expect(sans('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1')).toEqual(['Ra8#'])
  })
})

describe('chooseForcingPrompts', () => {
  const random = seeded(9)
  const games = Array.from({ length: 60 }, (_, i) => ({
    id: `g${i}`,
    rules: 'chess',
    initialFen: START_FEN,
    movesSan: randomGameMoves(60, random),
    isMine: true,
    myColor: i % 2 === 0 ? ('white' as const) : ('black' as const),
  }))

  it('asks bounded sets with the chosen side to move, each from another game played as it', () => {
    for (const side of ['white', 'black', 'both'] as const) {
      const prompts = chooseForcingPrompts(games, side, [], random)
      expect(prompts).toHaveLength(FORCING_BATCH)
      expect(new Set(prompts.map((p) => p.gameId)).size).toBe(FORCING_BATCH)
      for (const p of prompts) {
        if (side !== 'both') expect(p.color).toBe(side)
        expect(games.find((g) => g.id === p.gameId)?.myColor).toBe(p.color)
        expect(new Chess(p.fen).turn()).toBe(p.color[0])
        expect(Number(p.fen.split(' ')[5])).toBeGreaterThan(FORCING_FIRST_PLY / 2)
        expect(p.lastMove).not.toBeNull()
        expect(p.moves).toEqual(forcingMoves(p.fen))
        expect(p.moves.length).toBeGreaterThan(0)
        expect(p.moves.length).toBeLessThanOrEqual(MAX_FORCING_MOVES)
      }
    }
  })

  it('avoids the games excluded while others are left, never repeating a position', () => {
    const exclude = games.slice(0, 10).map((g) => g.id)
    const ids = chooseForcingPrompts(games, 'both', exclude, random).map((p) => p.gameId)
    expect(ids.filter((id) => exclude.includes(id!))).toEqual([])
    const few = chooseForcingPrompts(games.slice(0, 1), 'white', ['g0'], random)
    expect(few.length).toBeGreaterThan(1)
    expect(new Set(few.map((p) => p.fen)).size).toBe(few.length)
  })

  it("uses the other side's games when none were played as the chosen one", () => {
    const white = games.filter((g) => g.myColor === 'white')
    const prompts = chooseForcingPrompts(white, 'black', [], random)
    expect(prompts.every((p) => p.color === 'black' && p.gameId !== null)).toBe(true)
  })

  it('falls back to generated games, skipping not-mine, variant and too short ones', () => {
    const unusable = [
      { ...games[0], isMine: false },
      { ...games[0], rules: 'chess960' },
      { ...games[0], movesSan: ['e4', 'e5'] },
      { ...games[0], movesSan: null },
    ]
    for (const list of [[], unusable]) {
      const prompts = chooseForcingPrompts(list, 'white', [], random)
      expect(prompts.length).toBeGreaterThan(0)
      expect(prompts.every((p) => p.gameId === null)).toBe(true)
    }
  })
})
