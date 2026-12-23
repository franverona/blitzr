// The /puzzles filters as they live in the URL. Client-safe: never import puzzleSet.ts here.
import { puzzleColorToMove, type MateProblem } from './mateProblems'

/** `revealed`: the solution was shown and the puzzle is still unsolved. */
const STATUSES = ['all', 'unsolved', 'revealed', 'solved'] as const
const COLORS = ['all', 'white', 'black'] as const
const KINDS = ['all', 'mate', 'defend'] as const

// Each card is a live react-chessboard; rendering 200+ at once hit
// "Maximum update depth exceeded".
export const PUZZLES_PER_PAGE = 28

/** Lichess rating bands, `min` included and `max` not. */
export const PUZZLE_RATING_BANDS = [
  { id: 'easy', min: 0, max: 1200 },
  { id: 'medium', min: 1200, max: 1500 },
  { id: 'hard', min: 1500, max: 1800 },
  { id: 'hardest', min: 1800, max: Infinity },
] as const

const DIFFICULTIES = ['all', ...PUZZLE_RATING_BANDS.map((b) => b.id), 'unrated'] as const

export type PuzzleStatusFilter = (typeof STATUSES)[number]
export type PuzzleColorFilter = (typeof COLORS)[number]
export type PuzzleKindFilter = (typeof KINDS)[number]
export type PuzzleDifficulty = (typeof PUZZLE_RATING_BANDS)[number]['id'] | 'unrated'
export type PuzzleDifficultyFilter = 'all' | PuzzleDifficulty

export interface PuzzleFilterValues {
  status: PuzzleStatusFilter
  color: PuzzleColorFilter
  kind: PuzzleKindFilter
  difficulty: PuzzleDifficultyFilter
  mateIn?: number
}

export const DEFAULT_PUZZLE_FILTERS: PuzzleFilterValues = {
  status: 'unsolved',
  color: 'all',
  kind: 'all',
  difficulty: 'all',
}

type SearchParams = Record<string, string | string[] | undefined>

/** Missing or invalid params fall back to the defaults. */
export function parsePuzzleFilters(params: SearchParams): PuzzleFilterValues {
  const mateIn = Number(params.mateIn)
  return {
    status: oneOf(STATUSES, params.status, DEFAULT_PUZZLE_FILTERS.status),
    color: oneOf(COLORS, params.color, DEFAULT_PUZZLE_FILTERS.color),
    kind: oneOf(KINDS, params.kind, DEFAULT_PUZZLE_FILTERS.kind),
    difficulty: oneOf(DIFFICULTIES, params.difficulty, DEFAULT_PUZZLE_FILTERS.difficulty),
    mateIn: Number.isInteger(mateIn) && mateIn > 0 ? mateIn : undefined,
  }
}

/** `?…` with only what differs from the defaults, or '' when nothing does. */
export function puzzleFiltersQuery(filters: PuzzleFilterValues, page = 1): string {
  const params = new URLSearchParams()
  for (const key of ['status', 'color', 'kind', 'difficulty', 'mateIn'] as const) {
    const value = filters[key]
    if (value !== undefined && value !== DEFAULT_PUZZLE_FILTERS[key]) params.set(key, String(value))
  }
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return query && `?${query}`
}

export function puzzleDifficulty(problem: MateProblem): PuzzleDifficulty {
  const { rating } = problem
  if (rating === undefined) return 'unrated'
  return PUZZLE_RATING_BANDS.find((b) => rating < b.max)!.id
}

/** Every filter but the status. */
export function matchesPuzzleTraits(problem: MateProblem, filters: PuzzleFilterValues): boolean {
  const { color, kind, difficulty, mateIn } = filters
  return (
    (color === 'all' || puzzleColorToMove(problem) === color) &&
    (kind === 'all' || (kind === 'defend') === Boolean(problem.saves)) &&
    (difficulty === 'all' || puzzleDifficulty(problem) === difficulty) &&
    (mateIn === undefined || problem.mateIn === mateIn)
  )
}

export function matchesPuzzleFilters(
  problem: MateProblem,
  filters: PuzzleFilterValues,
  solvedIds: ReadonlySet<number>,
  revealedIds: ReadonlySet<number>,
): boolean {
  return (
    matchesStatus(problem.id, filters.status, solvedIds, revealedIds) &&
    matchesPuzzleTraits(problem, filters)
  )
}

/**
 * The nearest matches on either side of a puzzle, and the filtered list's page around it.
 * `problems` is the full list: the puzzle itself may not match (just solved, say).
 */
export function puzzleNeighbors(
  problems: readonly MateProblem[],
  id: number,
  matches: (problem: MateProblem) => boolean,
): { previousId: number | null; nextId: number | null; page: number } {
  const index = problems.findIndex((p) => p.id === id)
  const before = problems.slice(0, index).filter(matches)
  const next = problems.slice(index + 1).find(matches)
  // With no match from here on, the last page is the one holding the previous match.
  const position = next || matches(problems[index]) ? before.length : before.length - 1
  return {
    previousId: before.at(-1)?.id ?? null,
    nextId: next?.id ?? null,
    page: Math.floor(Math.max(0, position) / PUZZLES_PER_PAGE) + 1,
  }
}

function matchesStatus(
  id: number,
  status: PuzzleStatusFilter,
  solvedIds: ReadonlySet<number>,
  revealedIds: ReadonlySet<number>,
): boolean {
  if (status === 'all') return true
  if (status === 'solved') return solvedIds.has(id)
  // A reveal stays stored after the puzzle is solved.
  return !solvedIds.has(id) && (status === 'unsolved' || revealedIds.has(id))
}

function oneOf<T extends string>(
  values: readonly T[],
  value: string | string[] | undefined,
  fallback: T,
): T {
  return values.find((v) => v === value) ?? fallback
}
