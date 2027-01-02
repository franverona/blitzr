import { describe, expect, it } from 'vitest'
import { buildCastlingStats } from '@/lib/castling'
import { START_FEN } from '@/lib/positions'
import type { Game } from '@/lib/types'

/** `moves` own moves, castling with `san` on move `at`; the opponent castles on move 2. */
function makeGame(at: number | null, overrides: Partial<Game> = {}, san = 'O-O', moves = 20): Game {
  const myColor = overrides.myColor ?? 'white'
  const movesSan = Array.from({ length: moves }, (_, i) => {
    const mine = i + 1 === at ? san : 'a3'
    const theirs = i === 1 ? 'O-O' : 'a6'
    return myColor === 'white' ? [mine, theirs] : [theirs, mine]
  }).flat()
  return {
    initialFen: START_FEN,
    rules: 'chess',
    timeClass: 'blitz',
    myColor,
    myResult: 'win',
    movesSan,
    ...overrides,
  } as Game
}

const times = (n: number, make: () => Game) => Array.from({ length: n }, make)
const never = times(10, () => makeGame(null, { myResult: 'loss' }))

describe('buildCastlingStats', () => {
  it('splits on move 10 and scores each bucket', () => {
    const games = [
      ...times(6, () => makeGame(10)),
      ...times(4, () => makeGame(3, { myResult: 'draw' })),
      ...times(10, () => makeGame(11)),
      ...never,
    ]
    expect(buildCastlingStats(games)).toEqual([
      {
        key: 'other',
        buckets: [
          { key: 'early', games: 10, score: 0.8 },
          { key: 'later', games: 10, score: 1 },
          { key: 'never', games: 10, score: 0 },
        ],
      },
    ])
  })

  it.each(['O-O', 'O-O-O', 'O-O+', 'O-O-O+', 'O-O#', 'O-O-O#'])('counts %s', (san) => {
    const [group] = buildCastlingStats([...times(10, () => makeGame(5, {}, san)), ...never])
    expect(group.buckets[0]).toEqual({ key: 'early', games: 10, score: 1 })
  })

  it("reads Black's own moves, not the opponent's", () => {
    const games = [
      ...times(10, () => makeGame(10, { myColor: 'black' })),
      ...times(10, () => makeGame(null, { myColor: 'black' })),
    ]
    expect(buildCastlingStats(games)[0].buckets.map((b) => [b.key, b.games])).toEqual([
      ['early', 10],
      ['never', 10],
    ])
  })

  it('leaves out short games, other starting positions and games without moves', () => {
    const games = [
      ...times(10, () => makeGame(5)),
      ...never,
      makeGame(5, {}, 'O-O', 19),
      makeGame(null, {}, 'O-O', 19),
      makeGame(5, { initialFen: '8/8/8/4k3/8/8/8/R3K2R w KQ - 0 1' }),
      makeGame(5, { rules: 'chess960' }),
      makeGame(5, { movesSan: null }),
    ]
    expect(buildCastlingStats(games)[0].buckets.map((b) => b.games)).toEqual([10, 10])
  })

  it('keeps coach games apart', () => {
    const coach = { timeClass: 'coach' }
    const games = [
      ...times(10, () => makeGame(5)),
      ...never,
      ...times(12, () => makeGame(5, coach)),
      ...times(11, () => makeGame(null, coach)),
    ]
    expect(buildCastlingStats(games).map((g) => [g.key, g.buckets.map((b) => b.games)])).toEqual([
      ['other', [10, 10]],
      ['coach', [12, 11]],
    ])
  })

  it('scores no bucket under 10 games, and needs two that reach it', () => {
    const early = times(10, () => makeGame(5))
    const later = times(9, () => makeGame(15))
    expect(buildCastlingStats([...early, ...later])).toEqual([])
    expect(buildCastlingStats([...early, ...later, ...never])[0].buckets[1]).toEqual({
      key: 'later',
      games: 9,
      score: null,
    })
  })
})
