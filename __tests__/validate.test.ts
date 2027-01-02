import { describe, expect, it } from 'vitest'
import type { RepertoireNode } from '@/lib/types'
import { SYMBOL_MAX_ANSWERS } from '@/lib/symbols'
import { VISION_MAX_MISSED_SQUARES } from '@/lib/vision'
import {
  decodeGameIdParam,
  GAME_NOTE_MAX_LENGTH,
  PGN_BATCH_MAX_GAMES,
  PGN_MAX_LENGTH,
  isValidAnalysis,
  isValidDrillAnswer,
  isValidDrillUndo,
  isValidGameNote,
  isValidManualGame,
  isValidPgnBatch,
  isValidPracticePayload,
  isValidSymbolRun,
  isValidUsername,
  isValidVisionRun,
  normalizeRepertoireNode,
  replayBestMoves,
} from '@/lib/validate'

const evalOk = { cp: 20, mate: null, bestMove: { from: 'e2', to: 'e4', san: 'e4', bestLine: [] } }

describe('isValidAnalysis', () => {
  it('needs one eval per position and a positive movetime', () => {
    expect(isValidAnalysis([evalOk, evalOk], 1, 300)).toBe(true)
    expect(isValidAnalysis([evalOk], 1, 300)).toBe(false)
    expect(isValidAnalysis([evalOk, evalOk], 1, 0)).toBe(false)
    expect(isValidAnalysis('[]', 0, 300)).toBe(false)
  })

  it('accepts a runner-up score, null or absent, and rejects a malformed one', () => {
    const withSecond = (secondBest: unknown) => [evalOk, { ...evalOk, secondBest }]
    expect(isValidAnalysis(withSecond({ cp: -40, mate: null }), 1, 300)).toBe(true)
    expect(isValidAnalysis(withSecond(null), 1, 300)).toBe(true)
    expect(isValidAnalysis(withSecond({ cp: 'x', mate: null }), 1, 300)).toBe(false)
    expect(isValidAnalysis(withSecond(5), 1, 300)).toBe(false)
  })

  it('rejects malformed evals', () => {
    expect(isValidAnalysis([evalOk, { cp: '20', mate: null, bestMove: null }], 1, 300)).toBe(false)
    expect(isValidAnalysis([evalOk, { cp: 1, mate: null, bestMove: { san: 1 } }], 1, 300)).toBe(
      false,
    )
  })
})

describe('replayBestMoves', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  it('keeps legal best moves and lines, rebuilt from the position', () => {
    const evals = [
      { cp: 20, mate: null, bestMove: { from: 'x', to: 'y', san: 'e4', bestLine: ['e5', 'Nf3'] } },
      { cp: 20, mate: null, bestMove: { from: 'e7', to: 'e5', san: 'e5', bestLine: [] } },
    ]
    expect(replayBestMoves(start, ['e4'], evals)).toEqual([
      {
        cp: 20,
        mate: null,
        bestMove: { from: 'e2', to: 'e4', san: 'e4', bestLine: ['e5', 'Nf3'] },
      },
      evals[1],
    ])
  })

  it('keeps the runner-up score and nothing else', () => {
    const evals = [
      {
        cp: 20,
        mate: null,
        bestMove: { from: 'e2', to: 'e4', san: 'e4', bestLine: [] },
        secondBest: { cp: -5, mate: null, extra: 1 },
      },
      { cp: 20, mate: null, bestMove: null, secondBest: null },
    ]
    const [first, second] = replayBestMoves(start, ['e4'], evals)
    expect(first.secondBest).toEqual({ cp: -5, mate: null })
    expect(second.secondBest).toBeNull()
  })

  it('drops an illegal best move, and cuts a line at its first illegal move and its cap', () => {
    const evals = [
      { cp: 0, mate: null, bestMove: { from: 'e2', to: 'e4', san: 'Qx9', bestLine: [] } },
      {
        cp: 0,
        mate: null,
        bestMove: { from: 'e7', to: 'e5', san: 'e5', bestLine: ['Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'] },
      },
    ]
    const [first, second] = replayBestMoves(start, ['e4'], evals)
    expect(first.bestMove).toBeNull()
    expect(second.bestMove?.bestLine).toEqual(['Nf3', 'Nc6', 'Bb5', 'a6'])
    const bad = { ...evals[1], bestMove: { ...evals[1].bestMove, bestLine: ['Nf3', 'Ke8'] } }
    expect(replayBestMoves(start, ['e4'], [evals[0], bad])[1].bestMove?.bestLine).toEqual(['Nf3'])
  })
})

function node(overrides: Partial<RepertoireNode>): RepertoireNode {
  return {
    id: 'n1',
    color: 'white',
    parentId: null,
    ply: 1,
    moveSan: 'e4',
    fen: 'bogus',
    createdAt: '',
    ...overrides,
  }
}

describe('normalizeRepertoireNode', () => {
  it('re-derives the FEN from a legal move', () => {
    const root = normalizeRepertoireNode(node({}), undefined)
    expect(root?.fen).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    const reply = normalizeRepertoireNode(
      node({ id: 'n2', parentId: 'n1', ply: 2, moveSan: 'e5' }),
      root!,
    )
    expect(reply?.moveSan).toBe('e5')
  })

  it('rejects illegal moves, bad colors and mismatched plies or parents', () => {
    expect(normalizeRepertoireNode(node({ moveSan: 'e5' }), undefined)).toBeNull()
    expect(normalizeRepertoireNode(node({ color: 'red' as 'white' }), undefined)).toBeNull()
    expect(normalizeRepertoireNode(node({ ply: 3 }), undefined)).toBeNull()
    expect(normalizeRepertoireNode(node({ parentId: 'missing' }), undefined)).toBeNull()
    const root = normalizeRepertoireNode(node({}), undefined)!
    expect(
      normalizeRepertoireNode(node({ parentId: 'n1', ply: 2, color: 'black' }), root),
    ).toBeNull()
  })
})

describe('isValidDrillAnswer', () => {
  it('accepts a well-formed answer', () => {
    expect(isValidDrillAnswer('g1', 'blunder', 12, true)).toBe(true)
    expect(isValidDrillAnswer('g1', 'deviation', 1, false)).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isValidDrillAnswer(1, 'blunder', 12, true)).toBe(false)
    expect(isValidDrillAnswer('g1', 'puzzle', 12, true)).toBe(false)
    expect(isValidDrillAnswer('g1', 'blunder', 0, true)).toBe(false)
    expect(isValidDrillAnswer('g1', 'blunder', 1.5, true)).toBe(false)
    expect(isValidDrillAnswer('g1', 'blunder', 12, 'yes')).toBe(false)
  })
})

describe('isValidDrillUndo', () => {
  const previous = {
    dueAt: '2026-10-20T00:00:00.000Z',
    intervalDays: 6,
    easeFactor: 2.6,
    repetitions: 2,
    lastReviewedAt: '2026-10-14T09:00:00.000Z',
  }
  const reviewedAt = '2026-10-23T09:00:00.000Z'
  const reviewId = 3

  it('accepts the schedule submitDrillAnswer() returned, including a never-reviewed card', () => {
    expect(isValidDrillUndo({ previous, reviewedAt, reviewId })).toBe(true)
    expect(
      isValidDrillUndo({ previous: { ...previous, lastReviewedAt: null }, reviewedAt, reviewId }),
    ).toBe(true)
  })

  it('rejects malformed schedules', () => {
    expect(isValidDrillUndo(null)).toBe(false)
    expect(isValidDrillUndo({ previous, reviewedAt })).toBe(false)
    expect(isValidDrillUndo({ previous, reviewedAt, reviewId: '3' })).toBe(false)
    expect(isValidDrillUndo({ previous, reviewedAt: 'soon', reviewId })).toBe(false)
    expect(
      isValidDrillUndo({ previous: { ...previous, dueAt: 'later' }, reviewedAt, reviewId }),
    ).toBe(false)
    expect(
      isValidDrillUndo({ previous: { ...previous, intervalDays: -1 }, reviewedAt, reviewId }),
    ).toBe(false)
    expect(
      isValidDrillUndo({ previous: { ...previous, repetitions: 1.5 }, reviewedAt, reviewId }),
    ).toBe(false)
    expect(
      isValidDrillUndo({ previous: { ...previous, easeFactor: NaN }, reviewedAt, reviewId }),
    ).toBe(false)
  })
})

describe('isValidPracticePayload', () => {
  it('accepts a well-formed payload', () => {
    expect(isValidPracticePayload('g1', 4, ['e4', 'e5'], 1600, false)).toBe(true)
  })

  it('rejects bad shapes and unknown levels', () => {
    expect(isValidPracticePayload(1, 4, ['e4'], 1600, false)).toBe(false)
    expect(isValidPracticePayload('g1', -1, ['e4'], 1600, false)).toBe(false)
    expect(isValidPracticePayload('g1', 1.5, ['e4'], 1600, false)).toBe(false)
    expect(isValidPracticePayload('g1', 4, 'e4', 1600, false)).toBe(false)
    expect(isValidPracticePayload('g1', 4, [1], 1600, false)).toBe(false)
    expect(isValidPracticePayload('g1', 4, ['e4'], 1500, false)).toBe(false)
    expect(isValidPracticePayload('g1', 4, ['e4'], 1600, 'yes')).toBe(false)
  })
})

describe('decodeGameIdParam', () => {
  it('decodes a percent-encoded id and rejects a malformed escape', () => {
    expect(decodeGameIdParam('lichess%3AIz4SK2xE')).toBe('lichess:Iz4SK2xE')
    expect(decodeGameIdParam('%ZZ')).toBeNull()
  })
})

describe('isValidManualGame', () => {
  it('takes a string PGN and a known side only', () => {
    expect(isValidManualGame('1. e4 *', 'auto')).toBe(true)
    expect(isValidManualGame('1. e4 *', 'notMine')).toBe(true)
    expect(isValidManualGame('1. e4 *', 'x')).toBe(false)
    expect(isValidManualGame(42, 'white')).toBe(false)
  })
})

describe('isValidPgnBatch', () => {
  it('takes 1 to PGN_BATCH_MAX_GAMES strings, each up to PGN_MAX_LENGTH', () => {
    expect(isValidPgnBatch(['1. e4 *'])).toBe(true)
    expect(isValidPgnBatch(Array(PGN_BATCH_MAX_GAMES).fill('x'.repeat(PGN_MAX_LENGTH)))).toBe(true)
    expect(isValidPgnBatch([])).toBe(false)
    expect(isValidPgnBatch(Array(PGN_BATCH_MAX_GAMES + 1).fill('1. e4 *'))).toBe(false)
    expect(isValidPgnBatch(['x'.repeat(PGN_MAX_LENGTH + 1)])).toBe(false)
    expect(isValidPgnBatch(['1. e4 *', 42])).toBe(false)
    expect(isValidPgnBatch('1. e4 *')).toBe(false)
  })
})

describe('isValidGameNote', () => {
  it('takes a string up to the limit once trimmed', () => {
    expect(isValidGameNote('')).toBe(true)
    expect(isValidGameNote(`  ${'x'.repeat(GAME_NOTE_MAX_LENGTH)}\n`)).toBe(true)
    expect(isValidGameNote('x'.repeat(GAME_NOTE_MAX_LENGTH + 1))).toBe(false)
    expect(isValidGameNote(null)).toBe(false)
    expect(isValidGameNote(42)).toBe(false)
  })
})

describe('isValidVisionRun', () => {
  const run = {
    mode: 'piece',
    answer: 'click',
    side: 'both',
    timeMode: 'time',
    score: 14,
    mistakes: 3,
    durationMs: 30000,
    missedSquares: [{ square: 'e4', color: 'black' }],
  }

  it('accepts a well-formed run', () => {
    expect(isValidVisionRun(run)).toBe(true)
    expect(
      isValidVisionRun({
        ...run,
        mode: 'middlegame',
        side: 'black',
        timeMode: 'streak',
        mistakes: 1,
        missedSquares: [],
      }),
    ).toBe(true)
  })

  it('needs missed squares to be real squares, at most one per miss, none in game modes', () => {
    expect(isValidVisionRun({ ...run, missedSquares: undefined })).toBe(false)
    const miss = (square: unknown, color: unknown = 'white') => [{ square, color }]
    expect(isValidVisionRun({ ...run, missedSquares: miss('i9') })).toBe(false)
    expect(isValidVisionRun({ ...run, missedSquares: miss('E4') })).toBe(false)
    expect(isValidVisionRun({ ...run, missedSquares: miss(4) })).toBe(false)
    expect(isValidVisionRun({ ...run, missedSquares: ['e4'] })).toBe(false)
    expect(
      isValidVisionRun({
        ...run,
        missedSquares: ['a1', 'a2', 'a3', 'a4'].map((square) => ({ square, color: 'white' })),
      }),
    ).toBe(false)
    expect(
      isValidVisionRun({
        ...run,
        mode: 'game',
        side: 'white',
        timeMode: 'streak',
        mistakes: 1,
        missedSquares: miss('e4'),
      }),
    ).toBe(false)
    // Typing in a game mode names squares, so its misses are squares.
    expect(
      isValidVisionRun({
        ...run,
        mode: 'game',
        answer: 'type',
        side: 'white',
        timeMode: 'streak',
        mistakes: 1,
        missedSquares: miss('e4'),
      }),
    ).toBe(true)
    const many = Array.from({ length: VISION_MAX_MISSED_SQUARES + 1 }, () => ({
      square: 'e4',
      color: 'white',
    }))
    expect(isValidVisionRun({ ...run, mistakes: many.length, missedSquares: many })).toBe(false)
    expect(isValidVisionRun({ ...run, mistakes: many.length, missedSquares: many.slice(1) })).toBe(
      true,
    )
  })

  it("needs each miss's side, matching the run's unless it's both", () => {
    const miss = (color: unknown) => [{ square: 'e4', color }]
    expect(isValidVisionRun({ ...run, missedSquares: miss('white') })).toBe(true)
    expect(isValidVisionRun({ ...run, missedSquares: miss('both') })).toBe(false)
    expect(isValidVisionRun({ ...run, missedSquares: miss(undefined) })).toBe(false)
    expect(isValidVisionRun({ ...run, side: 'white', missedSquares: miss('white') })).toBe(true)
    expect(isValidVisionRun({ ...run, side: 'white', missedSquares: miss('black') })).toBe(false)
  })

  it('rejects unknown values and impossible counts', () => {
    expect(isValidVisionRun(null)).toBe(false)
    expect(isValidVisionRun({ ...run, mode: 'blindfold' })).toBe(false)
    expect(isValidVisionRun({ ...run, answer: 'speak' })).toBe(false)
    expect(isValidVisionRun({ ...run, answer: undefined })).toBe(false)
    expect(isValidVisionRun({ ...run, timeMode: 'blitz' })).toBe(false)
    expect(isValidVisionRun({ ...run, score: -1 })).toBe(false)
    expect(isValidVisionRun({ ...run, score: 1.5 })).toBe(false)
    expect(isValidVisionRun({ ...run, durationMs: '30000' })).toBe(false)
  })

  it('rejects both sides for a game mode, and more than one miss in a streak', () => {
    expect(isValidVisionRun({ ...run, mode: 'game' })).toBe(false)
    expect(isValidVisionRun({ ...run, timeMode: 'streak', mistakes: 2 })).toBe(false)
  })

  it('takes a weak-squares run with either answer, from any side', () => {
    const weak = { ...run, mode: 'weak' }
    expect(isValidVisionRun(weak)).toBe(true)
    expect(isValidVisionRun({ ...weak, answer: 'type' })).toBe(true)
    expect(isValidVisionRun({ ...weak, side: 'white' })).toBe(false)
    expect(isValidVisionRun({ ...weak, mode: 'weakest' })).toBe(false)
  })

  it('takes a color run only as clicked from White, with its missed squares', () => {
    const color = {
      ...run,
      mode: 'color',
      side: 'white',
      missedSquares: [{ square: 'f5', color: 'white' }],
    }
    expect(isValidVisionRun(color)).toBe(true)
    expect(isValidVisionRun({ ...color, answer: 'type' })).toBe(false)
    expect(isValidVisionRun({ ...color, side: 'black', missedSquares: [] })).toBe(false)
    expect(isValidVisionRun({ ...color, side: 'both' })).toBe(false)
  })

  it.each(['attacks', 'forcing'])(
    'takes a run of %s only as clicked, from any side, with no missed squares',
    (mode) => {
      const attacks = { ...run, mode, missedSquares: [] }
      for (const side of ['white', 'black', 'both']) {
        expect(isValidVisionRun({ ...attacks, side })).toBe(true)
      }
      expect(isValidVisionRun({ ...attacks, answer: 'type' })).toBe(false)
      expect(
        isValidVisionRun({
          ...attacks,
          side: 'white',
          mistakes: 1,
          missedSquares: [{ square: 'e4', color: 'white' }],
        }),
      ).toBe(false)
    },
  )

  it('needs a time trial to last one of the offered lengths', () => {
    expect(isValidVisionRun({ ...run, durationMs: 180000 })).toBe(true)
    expect(isValidVisionRun({ ...run, durationMs: 45000 })).toBe(false)
    expect(isValidVisionRun({ ...run, timeMode: 'streak', mistakes: 1, durationMs: 45000 })).toBe(
      true,
    )
  })
})

describe('isValidSymbolRun', () => {
  const rateAnswers = [
    ...Array.from({ length: 6 }, () => ({ asked: 'blunder', given: 'blunder' })),
    ...Array.from({ length: 4 }, () => ({ asked: 'blunder', given: 'inaccuracy' })),
  ]
  const set = {
    mode: 'rate',
    format: 'set',
    setSize: 10,
    score: 12,
    answered: 10,
    correct: 6,
    answers: rateAnswers,
  }
  // 4 exact, 1 close and the miss that ended it.
  const evalAnswers = [
    ...Array.from({ length: 4 }, () => ({ asked: '=', given: '=' })),
    { asked: '=', given: '⩲' },
    { asked: '+−', given: '=' },
  ]
  const streak = {
    mode: 'eval',
    format: 'streak',
    setSize: null,
    score: 9,
    answered: 6,
    correct: 4,
    answers: evalAnswers,
  }

  it('accepts a finished set and a streak', () => {
    expect(isValidSymbolRun(set)).toBe(true)
    expect(isValidSymbolRun(streak)).toBe(true)
  })

  it('needs a set to be complete and of a known length, and a streak to have no length', () => {
    expect(isValidSymbolRun({ ...set, answered: 9 })).toBe(false)
    expect(isValidSymbolRun({ ...set, setSize: 15, answered: 15 })).toBe(false)
    expect(isValidSymbolRun({ ...streak, setSize: 10 })).toBe(false)
    expect(isValidSymbolRun({ ...set, mode: 'squares' })).toBe(false)
  })

  it('needs a score its answers allow: exact-only when rating, close answers when evaluating', () => {
    expect(isValidSymbolRun({ ...set, score: 13 })).toBe(false)
    expect(isValidSymbolRun({ ...set, correct: 11 })).toBe(false)
    expect(isValidSymbolRun({ ...streak, score: 7 })).toBe(false)
    expect(isValidSymbolRun({ ...streak, score: 10 })).toBe(false)
    expect(isValidSymbolRun({ ...streak, correct: 3 })).toBe(false)
  })

  it('has no partial points for who is better', () => {
    const answers = [
      { asked: 'white', given: 'white' },
      { asked: 'black', given: 'equal' },
    ]
    const side = { ...streak, mode: 'side', score: 2, answered: 2, correct: 1, answers }
    expect(isValidSymbolRun(side)).toBe(true)
    expect(isValidSymbolRun({ ...side, score: 3 })).toBe(false)
    expect(
      isValidSymbolRun({ ...side, answers: [answers[0], { asked: 'black', given: '=' }] }),
    ).toBe(false)
  })

  it("needs one answer per question, each one of the mode's choices", () => {
    expect(isValidSymbolRun({ ...set, answers: undefined })).toBe(false)
    expect(isValidSymbolRun({ ...set, answers: rateAnswers.slice(1) })).toBe(false)
    expect(isValidSymbolRun({ ...set, answers: [...rateAnswers, rateAnswers[0]] })).toBe(false)
    const swap = (answers: unknown[], last: unknown) => [...answers.slice(0, -1), last]
    expect(isValidSymbolRun({ ...set, answers: swap(rateAnswers, null) })).toBe(false)
    expect(
      isValidSymbolRun({ ...set, answers: swap(rateAnswers, { asked: 'blunder', given: '=' }) }),
    ).toBe(false)
    expect(
      isValidSymbolRun({
        ...set,
        answers: swap(rateAnswers, { asked: 'brilliant', given: 'fine' }),
      }),
    ).toBe(false)
    expect(
      isValidSymbolRun({ ...streak, answers: swap(evalAnswers, { asked: 'fine', given: '=' }) }),
    ).toBe(false)
  })

  it('takes the totals of a streak past the answer cap on trust, with its first answers', () => {
    const answered = SYMBOL_MAX_ANSWERS + 5
    const long = {
      mode: 'rate',
      format: 'streak',
      setSize: null,
      score: (answered - 1) * 2,
      answered,
      correct: answered - 1,
      answers: Array.from({ length: SYMBOL_MAX_ANSWERS }, () => ({ asked: 'fine', given: 'fine' })),
    }
    expect(isValidSymbolRun(long)).toBe(true)
    expect(isValidSymbolRun({ ...long, answers: [...long.answers, long.answers[0]] })).toBe(false)
  })
})

describe('isValidUsername', () => {
  it("follows each site's rules", () => {
    expect(isValidUsername('chesscom', 'Hikaru_N-1')).toBe(true)
    expect(isValidUsername('chesscom', 'ab')).toBe(false)
    expect(isValidUsername('chesscom', 'a'.repeat(26))).toBe(false)
    expect(isValidUsername('lichess', 'ab')).toBe(true)
    expect(isValidUsername('lichess', 'a'.repeat(30))).toBe(true)
    expect(isValidUsername('lichess', 'a'.repeat(31))).toBe(false)
  })

  it('refuses anything but letters, digits, _ and -', () => {
    for (const name of ['with space', 'dot.name', 'ñandu', '../etc', '', 42, null]) {
      expect(isValidUsername('chesscom', name)).toBe(false)
      expect(isValidUsername('lichess', name)).toBe(false)
    }
  })
})
