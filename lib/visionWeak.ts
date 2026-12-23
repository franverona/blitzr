import type { VisionAnswer, VisionMissedSquare, VisionSide } from './types'
import { ALL_SQUARES } from './vision'

type Color = VisionMissedSquare['color']

/** What a run says about its squares: how many it asked, and which were missed. */
export interface VisionMissRun {
  answer: VisionAnswer
  side: VisionSide
  prompts: number
  misses: VisionMissedSquare[]
}

export interface WeakSquare {
  square: string
  weight: number
}

/** Heaviest first, per answer and side the board is seen from: each is its own skill. */
export type WeakSquares = Record<VisionAnswer, Record<Color, WeakSquare[]>>

/** Runs read to find weak squares; older misses have faded by then, short streaks aside. */
export const WEAK_RUNS_READ = 100
/** Fewer than this and a run would keep asking the same few squares. */
export const MIN_WEAK_SQUARES = 4
const MAX_WEAK_SQUARES = 10
/** Prompts answered after a miss that halve its weight. */
const HALF_LIFE_PROMPTS = 100
/** A single miss is forgotten after two half-lives. */
const MIN_WEIGHT = 0.25
/** The rest are any other squares, so the next one can't be guessed. */
const WEAK_SHARE = 0.7

/** `runs` newest first. Hits aren't saved per square, so a miss fades with every prompt answered
 *  since, whichever square it asked. */
export function buildWeakSquares(runs: readonly VisionMissRun[]): WeakSquares {
  const of = (answer: VisionAnswer) => ({
    white: weakSquaresOf(runs, answer, 'white'),
    black: weakSquaresOf(runs, answer, 'black'),
  })
  return { click: of('click'), type: of('type') }
}

function weakSquaresOf(
  runs: readonly VisionMissRun[],
  answer: VisionAnswer,
  color: Color,
): WeakSquare[] {
  const weights = new Map<string, number>()
  let promptsSince = 0
  for (const run of runs) {
    if (run.answer !== answer || (run.side !== 'both' && run.side !== color)) continue
    const weight = 0.5 ** (promptsSince / HALF_LIFE_PROMPTS)
    // Once per run: a weak-squares run asks a square many times, which mustn't make it weaker.
    const missed = new Set(run.misses.filter((m) => m.color === color).map((m) => m.square))
    for (const square of missed) weights.set(square, (weights.get(square) ?? 0) + weight)
    promptsSince += run.side === 'both' ? run.prompts / 2 : run.prompts
  }
  return [...weights]
    .map(([square, weight]) => ({ square, weight }))
    .filter((w) => w.weight >= MIN_WEIGHT)
    .sort((a, b) => b.weight - a.weight || a.square.localeCompare(b.square))
    .slice(0, MAX_WEAK_SQUARES)
}

/** The sides a run with `side` shows the board from. */
export function sideColors(side: VisionSide): Color[] {
  return side === 'both' ? ['white', 'black'] : [side]
}

export function hasEnoughWeakSquares(bySide: Record<Color, WeakSquare[]>, side: VisionSide) {
  return sideColors(side).every((color) => bySide[color].length >= MIN_WEAK_SQUARES)
}

/** Mostly weak squares, heavier ones more often; never `previous` again. */
export function randomWeakSquare(
  weak: readonly WeakSquare[],
  previous: string | null,
  random: () => number = Math.random,
): string {
  const candidates = weak.filter((w) => w.square !== previous)
  if (candidates.length > 0 && random() < WEAK_SHARE) {
    let left = random() * candidates.reduce((sum, w) => sum + w.weight, 0)
    return (candidates.find((w) => (left -= w.weight) < 0) ?? candidates[candidates.length - 1])
      .square
  }
  const others = ALL_SQUARES.filter((s) => s !== previous && !weak.some((w) => w.square === s))
  return others[Math.floor(random() * others.length)]
}
