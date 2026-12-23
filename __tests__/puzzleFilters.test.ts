import { describe, expect, it } from 'vitest'
import type { MateProblem } from '@/lib/mateProblems'
import {
  DEFAULT_PUZZLE_FILTERS,
  matchesPuzzleFilters,
  matchesPuzzleTraits,
  parsePuzzleFilters,
  puzzleDifficulty,
  puzzleFiltersQuery,
  type PuzzleFilterValues,
} from '@/lib/puzzleFilters'

function puzzle(overrides: Partial<MateProblem> = {}): MateProblem {
  return {
    id: 1,
    fen: '8/8/8/8/8/8/8/8 w - - 0 1',
    moves: [],
    mateIn: 2,
    title: '',
    composer: '',
    source: '',
    year: '',
    solution: '',
    ...overrides,
  }
}

const filters = (overrides: Partial<PuzzleFilterValues> = {}): PuzzleFilterValues => ({
  ...DEFAULT_PUZZLE_FILTERS,
  ...overrides,
})

const parseQuery = (query: string) =>
  parsePuzzleFilters(Object.fromEntries(new URLSearchParams(query)))

describe('parsePuzzleFilters', () => {
  it('defaults to every unsolved puzzle', () => {
    expect(parsePuzzleFilters({})).toEqual(DEFAULT_PUZZLE_FILTERS)
  })

  it('reads every param', () => {
    expect(
      parseQuery('status=revealed&color=black&kind=defend&difficulty=unrated&mateIn=3'),
    ).toEqual({
      status: 'revealed',
      color: 'black',
      kind: 'defend',
      difficulty: 'unrated',
      mateIn: 3,
    })
  })

  it('ignores invalid and repeated params', () => {
    expect(parseQuery('status=x&color=red&kind=&difficulty=1200&mateIn=abc')).toEqual(
      DEFAULT_PUZZLE_FILTERS,
    )
    expect(parsePuzzleFilters({ status: ['solved', 'all'] })).toEqual(DEFAULT_PUZZLE_FILTERS)
    for (const mateIn of ['', '0', '-1', '1.5']) {
      expect(parsePuzzleFilters({ mateIn }).mateIn).toBeUndefined()
    }
  })
})

describe('puzzleFiltersQuery', () => {
  it('is empty for the defaults', () => {
    expect(puzzleFiltersQuery(DEFAULT_PUZZLE_FILTERS)).toBe('')
  })

  it('round-trips through the parser', () => {
    for (const f of [
      filters({ status: 'all' }),
      filters({ status: 'revealed', difficulty: 'hardest' }),
      filters({ status: 'solved', color: 'white', kind: 'mate', difficulty: 'easy', mateIn: 1 }),
    ]) {
      expect(parseQuery(puzzleFiltersQuery(f))).toEqual(f)
    }
  })

  it('adds the page only past the first', () => {
    expect(puzzleFiltersQuery(filters({ difficulty: 'hard' }), 1)).toBe('?difficulty=hard')
    expect(puzzleFiltersQuery(filters({ difficulty: 'hard' }), 3)).toBe('?difficulty=hard&page=3')
    expect(puzzleFiltersQuery(DEFAULT_PUZZLE_FILTERS, 2)).toBe('?page=2')
  })
})

describe('puzzleDifficulty', () => {
  it.each([
    [undefined, 'unrated'],
    [504, 'easy'],
    [1199, 'easy'],
    [1200, 'medium'],
    [1499, 'medium'],
    [1500, 'hard'],
    [1799, 'hard'],
    [1800, 'hardest'],
    [2388, 'hardest'],
  ])('puts %s in %s', (rating, expected) => {
    expect(puzzleDifficulty(puzzle({ rating }))).toBe(expected)
  })
})

describe('matchesPuzzleTraits', () => {
  it('ignores the status', () => {
    for (const status of ['all', 'unsolved', 'revealed', 'solved'] as const) {
      expect(matchesPuzzleTraits(puzzle(), filters({ status }))).toBe(true)
    }
  })

  it('narrows by color, kind, difficulty and length together', () => {
    const problem = puzzle({ rating: 1300, saves: ['Kh1'] })
    const match = filters({ color: 'white', kind: 'defend', difficulty: 'medium', mateIn: 2 })
    expect(matchesPuzzleTraits(problem, match)).toBe(true)
    expect(matchesPuzzleTraits(problem, { ...match, color: 'black' })).toBe(false)
    expect(matchesPuzzleTraits(problem, { ...match, kind: 'mate' })).toBe(false)
    expect(matchesPuzzleTraits(problem, { ...match, difficulty: 'unrated' })).toBe(false)
    expect(matchesPuzzleTraits(problem, { ...match, mateIn: 3 })).toBe(false)
  })
})

describe('matchesPuzzleFilters', () => {
  const NEW = 1
  const REVEALED = 2
  const SOLVED = 3
  const REVEALED_THEN_SOLVED = 4
  const solved = new Set([SOLVED, REVEALED_THEN_SOLVED])
  const revealed = new Set([REVEALED, REVEALED_THEN_SOLVED])

  it.each([
    ['all', [NEW, REVEALED, SOLVED, REVEALED_THEN_SOLVED]],
    ['unsolved', [NEW, REVEALED]],
    ['revealed', [REVEALED]],
    ['solved', [SOLVED, REVEALED_THEN_SOLVED]],
  ] as const)('status %s keeps %j', (status, expected) => {
    const ids = [NEW, REVEALED, SOLVED, REVEALED_THEN_SOLVED].filter((id) =>
      matchesPuzzleFilters(puzzle({ id }), filters({ status }), solved, revealed),
    )
    expect(ids).toEqual(expected)
  })

  it('applies the other filters too', () => {
    const f = filters({ status: 'revealed', difficulty: 'easy' })
    const match = (rating?: number) =>
      matchesPuzzleFilters(puzzle({ id: REVEALED, rating }), f, solved, revealed)
    expect(match(1000)).toBe(true)
    expect(match(2000)).toBe(false)
    expect(match()).toBe(false)
  })
})
