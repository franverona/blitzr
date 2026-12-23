import { describe, expect, it } from 'vitest'
import type { VisionMissedSquare } from '@/lib/types'
import {
  MIN_WEAK_SQUARES,
  buildWeakSquares,
  hasEnoughWeakSquares,
  randomWeakSquare,
  type VisionMissRun,
  type WeakSquare,
} from '@/lib/visionWeak'

/** A seeded generator, so random picks are reproducible. */
function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32
    return state / 2 ** 32
  }
}

const missed = (squares: string[], color: VisionMissedSquare['color'] = 'white') =>
  squares.map((square) => ({ square, color }))

const run = (squares: string[], partial: Partial<VisionMissRun> = {}): VisionMissRun => ({
  answer: 'click',
  side: 'white',
  prompts: 20,
  misses: missed(squares),
  ...partial,
})

const names = (weak: WeakSquare[]) => weak.map((w) => w.square)

describe('buildWeakSquares', () => {
  it('weighs recent misses more than old ones, and repeated ones more than single ones', () => {
    const { white } = buildWeakSquares([run(['c6']), run(['f3', 'b7']), run(['b7'])]).click
    expect(names(white)).toEqual(['b7', 'c6', 'f3'])
  })

  it('keeps answers and sides apart, splitting a run seen from both', () => {
    const weak = buildWeakSquares([
      run([], { side: 'both', misses: [...missed(['a3']), ...missed(['h6'], 'black')] }),
      run(['c6'], { answer: 'type' }),
      run([], { side: 'black', misses: missed(['g7'], 'black') }),
    ])
    expect(names(weak.click.white)).toEqual(['a3'])
    expect(names(weak.click.black)).toEqual(['h6', 'g7'])
    expect(names(weak.type.white)).toEqual(['c6'])
    expect(weak.type.black).toEqual([])
    // Half of the `both` run's 20 prompts were from Black's side.
    expect(weak.click.black[1].weight).toBeCloseTo(0.5 ** 0.1)
  })

  it('forgets a square as later runs of the same answer and side go by without missing it', () => {
    const clean = (n: number, partial: Partial<VisionMissRun> = {}) =>
      Array.from({ length: n }, () => run([], partial))
    const of = (later: VisionMissRun[]) => buildWeakSquares([...later, run(['c6'])]).click.white
    expect(of(clean(5))[0].weight).toBeCloseTo(0.5)
    expect(of(clean(10))).toHaveLength(1)
    expect(of(clean(11))).toEqual([])
    expect(of(clean(50, { side: 'black' }))[0].weight).toBe(1)
    expect(of(clean(50, { answer: 'type' }))[0].weight).toBe(1)
  })

  it('counts a square once per run, however often it was asked and missed', () => {
    const [weak] = buildWeakSquares([run(['c6', 'c6', 'c6'])]).click.white
    expect(weak).toEqual({ square: 'c6', weight: 1 })
  })

  it('keeps the ten weakest', () => {
    const squares = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((f) => [`${f}1`, `${f}2`])
    const { white } = buildWeakSquares([run(['h8']), run(squares), run(['h8'])]).click
    expect(white).toHaveLength(10)
    expect(white[0].square).toBe('h8')
  })
})

describe('hasEnoughWeakSquares', () => {
  it('needs enough squares from every side the run shows', () => {
    const weak = ['a1', 'b2', 'c3', 'd4'].map((square) => ({ square, weight: 1 }))
    expect(weak).toHaveLength(MIN_WEAK_SQUARES)
    const bySide = { white: weak, black: weak.slice(1) }
    expect(hasEnoughWeakSquares(bySide, 'white')).toBe(true)
    expect(hasEnoughWeakSquares(bySide, 'black')).toBe(false)
    expect(hasEnoughWeakSquares(bySide, 'both')).toBe(false)
    expect(hasEnoughWeakSquares({ white: weak, black: weak }, 'both')).toBe(true)
  })
})

describe('randomWeakSquare', () => {
  function sample(weak: WeakSquare[], n = 6000): string[] {
    const random = seeded(7)
    const out: string[] = []
    for (let i = 0; i < n; i++) out.push(randomWeakSquare(weak, out.at(-1) ?? null, random))
    return out
  }
  const share = (picks: string[], square: string) =>
    picks.filter((p) => p === square).length / picks.length

  const weak = [
    { square: 'c6', weight: 3 },
    { square: 'f3', weight: 1 },
    { square: 'b7', weight: 1 },
    { square: 'g2', weight: 1 },
  ]

  it('asks mostly weak squares, the weakest most, with others mixed in and no repeats', () => {
    const picks = sample(weak)
    const weakShare = weak.reduce((sum, w) => sum + share(picks, w.square), 0)
    expect(weakShare).toBeGreaterThan(0.65)
    expect(weakShare).toBeLessThan(0.75)
    expect(share(picks, 'c6')).toBeGreaterThan(share(picks, 'f3') * 1.3)
    expect(new Set(picks).size).toBe(64)
    expect(picks.some((p, i) => p === picks[i - 1])).toBe(false)
  })

  it('never lets one very weak square take over', () => {
    const picks = sample([{ square: 'c6', weight: 50 }, ...weak.slice(1)])
    expect(share(picks, 'c6')).toBeLessThan(0.45)
  })

  it('falls back to every square when none is weak, or only the last one asked', () => {
    expect(new Set(sample([])).size).toBe(64)
    const random = seeded(3)
    for (let i = 0; i < 200; i++) {
      expect(randomWeakSquare([{ square: 'c6', weight: 1 }], 'c6', random)).toMatch(
        /^(?!c6)[a-h][1-8]$/,
      )
    }
  })
})
