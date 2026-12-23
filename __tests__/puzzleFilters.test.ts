import { describe, expect, it } from 'vitest'
import type { MateProblem } from '@/lib/mateProblems'
import {
  DEFAULT_PUZZLE_FILTERS,
  matchesPuzzleFilters,
  matchesPuzzleTraits,
  parsePuzzleFilters,
  puzzleDifficulty,
  puzzleFiltersQuery,
  puzzleNeighbors,
  PUZZLES_PER_PAGE,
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

describe('puzzleNeighbors', () => {
  // Display order isn't id order.
  const problems = [10, 30, 20, 50, 40].map((id) => puzzle({ id }))
  const neighbors = (
    id: number,
    f: PuzzleFilterValues,
    { solved = [], revealed = [] }: { solved?: number[]; revealed?: number[] } = {},
  ) => {
    const solvedIds = new Set(solved)
    const revealedIds = new Set(revealed)
    const { previousId, nextId } = puzzleNeighbors(problems, id, (p) =>
      matchesPuzzleFilters(p, f, solvedIds, revealedIds),
    )
    return [previousId, nextId]
  }

  it('follows display order when everything matches', () => {
    expect(neighbors(20, filters({ status: 'all' }))).toEqual([30, 50])
  })

  it('skips puzzles that do not match', () => {
    expect(neighbors(20, filters(), { solved: [30, 50] })).toEqual([10, 40])
  })

  it('keeps the same neighbors once the open puzzle stops matching', () => {
    expect(neighbors(20, filters(), { solved: [30] })).toEqual([10, 50])
    expect(neighbors(20, filters(), { solved: [30, 20] })).toEqual([10, 50])
  })

  it('has none past the ends or when nothing else matches', () => {
    expect(neighbors(10, filters())).toEqual([null, 30])
    expect(neighbors(40, filters())).toEqual([50, null])
    expect(neighbors(20, filters(), { solved: [10, 30] })).toEqual([null, 50])
    expect(neighbors(20, filters({ status: 'solved' }), { solved: [20] })).toEqual([null, null])
  })

  it('steps through revealed puzzles, leaving out those solved since', () => {
    const progress = { revealed: [10, 30, 50, 40], solved: [30, 50] }
    expect(neighbors(20, filters({ status: 'revealed' }), progress)).toEqual([10, 40])
  })

  it('gives the page of the filtered list around the puzzle', () => {
    const many = Array.from({ length: 2 * PUZZLES_PER_PAGE + 1 }, (_, i) => puzzle({ id: i + 1 }))
    const page = (id: number, matches: (p: MateProblem) => boolean = () => true) =>
      puzzleNeighbors(many, id, matches).page
    expect(page(1)).toBe(1)
    expect(page(PUZZLES_PER_PAGE)).toBe(1)
    expect(page(PUZZLES_PER_PAGE + 1)).toBe(2)
    expect(page(many.length)).toBe(3)
    // Solving the last page's only puzzle removes that page.
    expect(page(many.length, (p) => p.id !== many.length)).toBe(2)
    expect(page(5, () => false)).toBe(1)
  })
})
