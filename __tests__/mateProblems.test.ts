import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { forcedMateWithin, isForcedMate } from '@/lib/forcedMate'
import {
  lineAfterMove,
  nextPuzzle,
  nextPuzzleByRating,
  puzzleColorToMove,
  type MateProblem,
} from '@/lib/mateProblems'
import { BUNDLED_MATES, getMateProblem } from '@/lib/puzzleSet'

describe('getMateProblem', () => {
  it('finds a problem by id', () => {
    expect(getMateProblem(1)).toBe(BUNDLED_MATES[0])
  })

  it('returns undefined for an unknown id', () => {
    expect(getMateProblem(999999)).toBeUndefined()
  })
})

describe('puzzleColorToMove', () => {
  it('reads white from the FEN', () => {
    expect(puzzleColorToMove({ fen: '8/8/8/8/8/8/8/8 w - - 0 1' } as never)).toBe('white')
  })

  it('reads black from the FEN', () => {
    expect(puzzleColorToMove({ fen: '8/8/8/8/8/8/8/8 b - - 0 1' } as never)).toBe('black')
  })
})

// Guards against a bad edit or import shipping an illegal or non-mating line.
describe('bundled puzzle content', () => {
  it('every problem starts from a legal position (side not to move isn’t in check)', () => {
    for (const problem of BUNDLED_MATES) {
      // The solver may start in check (Lichess puzzles often do); the other king must not be.
      const [board, turn] = problem.fen.split(' ')
      const flipped = new Chess(`${board} ${turn === 'w' ? 'b' : 'w'} - - 0 1`, {
        skipValidation: true,
      })
      expect(flipped.isCheck(), `#${problem.id}`).toBe(false)
    }
  })

  it('every problem’s move list plays out legally and ends in checkmate', () => {
    for (const problem of BUNDLED_MATES) {
      const chess = new Chess(problem.fen)
      for (const san of problem.moves) {
        expect(() => chess.move(san), `#${problem.id}: ${san}`).not.toThrow()
      }
      expect(chess.isCheckmate(), `#${problem.id}`).toBe(true)
    }
  })

  it('mateIn matches how many of the solver’s own moves the line actually takes', () => {
    for (const problem of BUNDLED_MATES) {
      const solverMoves = Math.ceil(problem.moves.length / 2)
      expect(solverMoves, `#${problem.id}`).toBe(problem.mateIn)
    }
  })

  // Ids key solved progress, so they must never collide or shift: real games are 1-221, the
  // local Polgár set 222-2427, Lichess mates 10001-20000, Lichess defences 20001 and up.
  it('has unique ids in each set’s range', () => {
    const ids = BUNDLED_MATES.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const p of BUNDLED_MATES) {
      if (p.saves) expect(p.id, p.title).toBeGreaterThanOrEqual(20001)
      else if (p.url) expect(p.id, p.title).toBeGreaterThanOrEqual(10001)
      else expect(p.id, p.title).toBeLessThanOrEqual(221)
      if (p.url && !p.saves) expect(p.id, p.title).toBeLessThanOrEqual(20000)
    }
  })

  it('every defence puzzle’s saves are legal, and the game’s losing move isn’t one', () => {
    for (const problem of BUNDLED_MATES.filter((p) => p.saves)) {
      const legal = new Chess(problem.fen).moves()
      expect(problem.saves!.length, `#${problem.id}`).toBeGreaterThan(0)
      for (const san of problem.saves!) expect(legal, `#${problem.id}`).toContain(san)
      expect(problem.saves, `#${problem.id}`).not.toContain(problem.moves[0])
    }
  })

  it('a random sample of defence puzzles: every save stops the mate', () => {
    const candidates = BUNDLED_MATES.filter((p) => p.saves)
    const sample = [...candidates].sort(() => Math.random() - 0.5).slice(0, 8)
    console.info(`Defence sample: ${sample.map((p) => `#${p.id}`).join(', ')}`)

    for (const problem of sample) {
      for (const san of problem.saves!) {
        const chess = new Chess(problem.fen)
        chess.move(san)
        expect(forcedMateWithin(chess.fen(), problem.mateIn), `#${problem.id}: ${san}`).toBe(false)
      }
    }
  }, 60_000)

  // Checking all 2,000+ entries takes hours, so sample per run. Bounded by time, not count: one
  // mate-in-3 takes 0.1–6s locally and ~3x that on CI, so 8 slow ones once overran a fixed timeout.
  const FORCED_MATE_BUDGET_MS = 10_000
  const FORCED_MATE_MIN_SAMPLE = 3

  it('a random sample of mate-in-2/3 problems are forced against every legal reply', () => {
    // A defence puzzle's FEN is the defender's move, so there's no mate to find from it.
    const candidates = BUNDLED_MATES.filter((p) => p.mateIn > 1 && !p.saves)
    const shuffled = [...candidates].sort(() => Math.random() - 0.5)
    const checked: string[] = []
    const start = performance.now()

    for (const problem of shuffled) {
      if (
        checked.length >= FORCED_MATE_MIN_SAMPLE &&
        performance.now() - start > FORCED_MATE_BUDGET_MS
      )
        break
      expect(problem.mateIn, `#${problem.id}: mateIn too deep to brute-force`).toBeLessThanOrEqual(
        3,
      )
      expect(isForcedMate(problem.fen, problem.mateIn), `#${problem.id}`).toBe(true)
      checked.push(`#${problem.id}`)
    }
    // Unseeded, so log the sample to make a run reproducible (a failure names its puzzle).
    console.info(`Forced-mate sample (${checked.length}): ${checked.join(', ')}`)
    // Worst case on CI: three slow puzzles (~20s each), or the budget plus one past it.
  }, 120_000)
})

describe('lineAfterMove', () => {
  /** Plays `move` (chess.js input) after the first `ply` moves, as the board does. */
  function play(problem: Pick<MateProblem, 'fen' | 'moves' | 'saves'>, ply: number, move: string) {
    const chess = new Chess(problem.fen)
    for (const san of problem.moves.slice(0, ply)) chess.move(san)
    return lineAfterMove(problem, ply, chess.move(move).san)
  }

  it('keeps the stored line for the stored move', () => {
    const problem = getMateProblem(6)!
    expect(play(problem, 0, 'Qxd7+')).toBe(problem.moves)
    expect(play(problem, 2, 'Bb5#')).toBe(problem.moves)
  })

  it('accepts another mating last move, and puts it in the line', () => {
    expect(play(getMateProblem(6)!, 2, 'Bf5')).toEqual(['Qxd7+', 'Kxd7', 'Bf5#'])
    expect(play(getMateProblem(197)!, 2, 'g3')).toEqual(['Bxf2+', 'Bxh6', 'g3#'])
  })

  it('rejects a move that does not mate, a check included', () => {
    const problem = getMateProblem(6)!
    expect(play(problem, 0, 'Bb5')).toBeNull()
    expect(play(problem, 2, 'Bc4+')).toBeNull()
    expect(play(problem, 2, 'Kg2')).toBeNull()
  })

  it('tells promotion pieces apart', () => {
    const backRank = { fen: '7k/P5pp/8/8/8/8/8/K7 w - - 0 1', moves: ['a8=Q#'] }
    expect(play(backRank, 0, 'a8=R')).toEqual(['a8=R#'])
    expect(play(backRank, 0, 'a8=N')).toBeNull()

    // Paulsen's mate is by a knight only.
    const knight = getMateProblem(2)!
    expect(play(knight, 2, 'cxb8=N')).toBe(knight.moves)
    expect(play(knight, 2, 'cxb8=Q')).toBeNull()
  })

  it('ends the line at a mate played before the last move', () => {
    const problem = { fen: '7k/P5pp/8/8/8/8/8/K7 w - - 0 1', moves: ['Kb2', 'h6', 'a8=Q+'] }
    expect(play(problem, 0, 'a8=Q')).toEqual(['a8=Q#'])
  })

  it('takes only the listed saves on a defence puzzle', () => {
    const problem = { moves: ['Kh1', 'Qg2#'], saves: ['g3', 'Qxh2#'] }
    expect(lineAfterMove(problem, 0, 'g3')).toEqual(['g3'])
    expect(lineAfterMove(problem, 0, 'Kh1')).toBeNull()
    expect(lineAfterMove(problem, 0, 'Re8#')).toBeNull()
  })
})

describe('nextPuzzleByRating', () => {
  const puzzle = (id: number, rating?: number) =>
    ({ id, rating, fen: '', moves: [], mateIn: 1 }) as unknown as MateProblem
  const problems = [puzzle(1, 1000), puzzle(2, 1200), puzzle(3, 1400), puzzle(4, 1300), puzzle(5)]

  it('picks the lowest-rated unsolved puzzle above the median of the recent clean solves', () => {
    // Clean solves 1000 and 1200: median 1100, so 1300 comes before 1400.
    expect(nextPuzzleByRating(problems, [1, 2], [])?.id).toBe(4)
    // Only the last `recent` clean solves count: 1200 alone puts the bar at 1200.
    expect(nextPuzzleByRating(problems, [1, 2], [], 1)?.id).toBe(4)
  })

  it('leaves out revealed solves, and falls back to list order', () => {
    // 2 was revealed before it was solved, so 1000 is the median.
    expect(nextPuzzleByRating(problems, [1, 2], [2])?.id).toBe(4)
    expect(nextPuzzleByRating(problems, [], [])?.id).toBe(1)
    // Nothing unsolved above 1400: the first unsolved in list order.
    expect(nextPuzzleByRating(problems, [3], [])?.id).toBe(1)
    expect(nextPuzzleByRating(problems, [1, 2, 3, 4, 5], [])).toBeUndefined()
  })
})

describe('nextPuzzle', () => {
  const puzzle = (id: number, rating?: number) =>
    ({ id, rating, fen: '', moves: [], mateIn: 1 }) as unknown as MateProblem
  const problems = [puzzle(1, 1000), puzzle(2, 1200), puzzle(3, 1400), puzzle(4, 1300), puzzle(5)]

  it('brings back a revealed, unsolved puzzle first', () => {
    expect(nextPuzzle(problems, [1, 2], [3])).toEqual({ problem: problems[2], retry: true })
    // Revealed but solved since, or gone from the set: by rating instead.
    expect(nextPuzzle(problems, [1, 2, 3], [3, 9])).toEqual({ problem: problems[3], retry: false })
  })

  it('narrows the candidates, not the rating median', () => {
    const notFour = (p: MateProblem) => p.id !== 4
    expect(nextPuzzle(problems, [1, 2], [], notFour)?.problem.id).toBe(3)
    expect(nextPuzzle(problems, [1, 2], [3], notFour)?.retry).toBe(true)
    expect(nextPuzzle(problems, [1, 2], [3], (p) => p.id === 5)?.problem.id).toBe(5)
  })
})
