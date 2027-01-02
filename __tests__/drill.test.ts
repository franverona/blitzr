import { describe, expect, it, vi } from 'vitest'
import {
  buildDrillPrompt,
  buildRetryPrompts,
  drillRecall,
  dueDrillCards,
  findBlunderCandidates,
  findDeviationCandidates,
  findMissedMateCandidates,
  findPunishCandidates,
  findRetryPlies,
  getSessionSize,
  isNearBestMove,
  keepsForcedMate,
  newCardSchedule,
  recallSince,
  reconcileDrillDeck,
  scheduleReview,
  selectSessionCards,
} from '@/lib/drill'
import { formatDate } from '@/lib/dates'
import { summarizeMoveQuality } from '@/lib/moveQuality'
import { buildPositions } from '@/lib/positions'
import type {
  DrillCard,
  DrillReview,
  Game,
  GameAnalysis,
  PositionEval,
  RepertoireColor,
  RepertoireNode,
} from '@/lib/types'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function makeGame(overrides: Partial<Game>): Game {
  return {
    id: 'g1',
    url: '',
    pgn: '',
    movesSan: ['e4', 'e5', 'Nf3', 'Nc6'],
    initialFen: START_FEN,
    finalFen: null,
    timeControl: '180',
    timeClass: 'blitz',
    rules: 'chess',
    rated: true,
    endTime: 1_700_000_000,
    whiteUsername: 'me',
    whiteRating: null,
    whiteResult: 'win',
    blackUsername: 'opp',
    blackRating: null,
    blackResult: 'checkmated',
    myColor: 'white',
    myResult: 'win',
    isMine: true,
    ecoCode: null,
    ecoName: null,
    ecoUrl: null,
    archiveYm: '2023-11',
    site: 'chesscom',
    createdAt: '',
    ...overrides,
  }
}

function node(overrides: Partial<RepertoireNode>): RepertoireNode {
  return {
    id: Math.random().toString(36).slice(2),
    color: 'white',
    parentId: null,
    ply: 1,
    moveSan: 'e4',
    fen: '',
    createdAt: '',
    ...overrides,
  }
}

function cp(value: number): PositionEval {
  return { cp: value, mate: null, bestMove: null }
}

function withBest(evaluation: PositionEval): PositionEval {
  return { ...evaluation, bestMove: { from: 'a1', to: 'a2', san: 'Ra2', bestLine: [] } }
}

describe('findDeviationCandidates', () => {
  it('flags a game that deviates from the repertoire', () => {
    const e4 = node({ id: 'e4', ply: 1, moveSan: 'e4' })
    const e5 = node({ id: 'e5', parentId: 'e4', ply: 2, moveSan: 'e5' })
    const nf3 = node({ id: 'nf3', parentId: 'e5', ply: 3, moveSan: 'Nf3' })
    const repertoireByColor = new Map<RepertoireColor, RepertoireNode[]>([['white', [e4, e5, nf3]]])
    const game = makeGame({ movesSan: ['e4', 'e5', 'Nc3'] })

    expect(findDeviationCandidates([game], repertoireByColor)).toEqual([
      { gameId: 'g1', sourceType: 'deviation', ply: 3 },
    ])
  })

  it('keeps one card per deviation position, on the oldest game', () => {
    const e4 = node({ id: 'e4', ply: 1, moveSan: 'e4' })
    const repertoireByColor = new Map<RepertoireColor, RepertoireNode[]>([['white', [e4]]])
    const games = [
      makeGame({ id: 'newer', movesSan: ['d4', 'd5'], endTime: 200 }),
      makeGame({ id: 'older', movesSan: ['c4', 'e5'], endTime: 100 }),
      makeGame({ id: 'black', movesSan: ['d4', 'd5'], myColor: 'black', endTime: 50 }),
    ]

    expect(findDeviationCandidates(games, repertoireByColor)).toEqual([
      { gameId: 'older', sourceType: 'deviation', ply: 1 },
    ])
  })

  it('keeps the card on the game that already has it when an older game joins', () => {
    const e4 = node({ id: 'e4', ply: 1, moveSan: 'e4' })
    const repertoireByColor = new Map<RepertoireColor, RepertoireNode[]>([['white', [e4]]])
    const games = [
      makeGame({ id: 'owner', movesSan: ['d4', 'd5'], endTime: 200 }),
      makeGame({ id: 'pasted-older', movesSan: ['c4', 'e5'], endTime: 100 }),
    ]
    const card = {
      gameId: 'owner',
      sourceType: 'deviation' as const,
      ply: 1,
      ...newCardSchedule(new Date(0)),
      createdAt: '',
    }

    expect(findDeviationCandidates(games, repertoireByColor, [card])).toEqual([
      { gameId: 'owner', sourceType: 'deviation', ply: 1 },
    ])
  })

  it('skips games with no repertoire for their color, and games fully in book', () => {
    const inBook = makeGame({ id: 'in-book', movesSan: ['e4', 'e5'] })
    const noRepertoire = makeGame({ id: 'no-rep', myColor: 'black' })
    const e4 = node({ id: 'e4', ply: 1, moveSan: 'e4' })
    const e5 = node({ id: 'e5', parentId: 'e4', ply: 2, moveSan: 'e5' })
    const repertoireByColor = new Map<RepertoireColor, RepertoireNode[]>([['white', [e4, e5]]])

    expect(findDeviationCandidates([inBook, noRepertoire], repertoireByColor)).toEqual([])
  })
})

describe('findBlunderCandidates', () => {
  it('flags only the plies the user actually played', () => {
    const game = makeGame({ movesSan: ['e4', 'Nf6??', 'Qh5??'], myColor: 'white' })
    // ply 1 (white e4): fine. ply 2 (black Nf6??): blunder, but the opponent's.
    // ply 3 (white Qh5??): blunder, and it's mine — only this one should count.
    const evals = [cp(0), withBest(cp(10)), withBest(cp(250)), cp(-50)]
    const analysesByGameId = new Map<string, GameAnalysis>([
      ['g1', { gameId: 'g1', evals, analyzedAt: '' }],
    ])

    expect(findBlunderCandidates([game], analysesByGameId)).toEqual([
      { gameId: 'g1', sourceType: 'blunder', ply: 3 },
    ])
  })

  it('skips blunders with no saved best move, which buildDrillPrompt() could not show', () => {
    const game = makeGame({ movesSan: ['e4', 'e5', 'Qh5??'], myColor: 'white' })
    const evals = [cp(0), cp(10), cp(20), cp(-300)]
    const analysesByGameId = new Map<string, GameAnalysis>([
      ['g1', { gameId: 'g1', evals, analyzedAt: '' }],
    ])
    expect(findBlunderCandidates([game], analysesByGameId)).toEqual([])
  })

  it('skips games without saved analysis', () => {
    const game = makeGame({})
    expect(findBlunderCandidates([game], new Map())).toEqual([])
  })

  it('makes one card for the same best move missed on consecutive own plies', () => {
    const game = makeGame({ movesSan: ['a3', 'h6', 'b3', 'g6', 'c3', 'f6'], myColor: 'white' })
    const best = (san: string): PositionEval => ({
      cp: 0,
      mate: null,
      bestMove: { from: 'a1', to: 'a2', san, bestLine: [] },
    })
    // Own plies 1, 3 and 5 all blunder; 1 and 3 miss the same move, 5 a different one.
    const evals = [best('Qxd5'), cp(-300), best('Qxd5'), cp(-600), best('Nf3'), cp(-900), cp(-900)]
    const analysesByGameId = new Map<string, GameAnalysis>([
      ['g1', { gameId: 'g1', evals, analyzedAt: '' }],
    ])

    expect(findBlunderCandidates([game], analysesByGameId).map((c) => c.ply)).toEqual([1, 5])
  })
})

describe('findRetryPlies', () => {
  const best = (cpValue: number, san: string): PositionEval => ({
    cp: cpValue,
    mate: null,
    bestMove: { from: 'a1', to: 'a2', san, bestLine: [] },
  })
  const movesSan = ['a3', 'h6', 'b3', 'g6', 'c3', 'f6']

  // Ply 1 and 5 (White): mistake, blunder. Ply 2 and 4 (Black): mistake, blunder.
  const evals = [
    best(0, 'e4'),
    best(-120, 'e5'),
    best(0, 'd4'),
    best(0, 'd5'),
    best(400, 'Nf3'),
    best(0, 'Nf6'),
    cp(0),
  ]

  it('takes only my mistakes and blunders, in game order, with their tier', () => {
    expect(findRetryPlies({ movesSan, initialFen: START_FEN, myColor: 'white' }, evals)).toEqual([
      { ply: 1, tier: 'mistake' },
      { ply: 5, tier: 'blunder' },
    ])
    expect(findRetryPlies({ movesSan, initialFen: START_FEN, myColor: 'black' }, evals)).toEqual([
      { ply: 2, tier: 'mistake' },
      { ply: 4, tier: 'blunder' },
    ])
  })

  it('agrees with the tiers on the game page', () => {
    const { white } = summarizeMoveQuality(evals, movesSan, START_FEN)
    expect(white.plies.mistake).toEqual([1])
    expect(white.plies.blunder).toEqual([5])
  })

  it('counts the same best move missed on consecutive own plies once', () => {
    const repeated = [
      best(0, 'Qxd5'),
      cp(-120),
      best(-120, 'Qxd5'),
      cp(-500),
      best(-500, 'Nf3'),
      cp(-1200),
      cp(-1200),
    ]
    const game = { movesSan, initialFen: START_FEN, myColor: 'white' as const }
    expect(findRetryPlies(game, repeated).map((r) => r.ply)).toEqual([1, 5])
  })

  it('skips a mistake with no engine move, and one where the engine move was played', () => {
    const game = { movesSan, initialFen: START_FEN, myColor: 'white' as const }
    expect(findRetryPlies(game, [cp(0), cp(-120), ...Array(5).fill(cp(-120))])).toEqual([])
    expect(findRetryPlies(game, [best(0, 'a3'), ...Array(6).fill(cp(-120))])).toEqual([])
  })

  it('returns nothing for a game without mistakes', () => {
    const game = makeGame({ movesSan })
    const quiet = Array(7).fill(best(0, 'e4'))
    expect(findRetryPlies({ ...game, movesSan }, quiet)).toEqual([])
    expect(buildRetryPrompts({ ...game, movesSan }, quiet)).toEqual([])
  })

  it('builds prompts from a custom start with Black to move', () => {
    const initialFen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1'
    const game = {
      ...makeGame({ initialFen, myColor: 'black', note: 'Rushed it' }),
      movesSan: ['Kd8', 'e4', 'Kc8'],
    }
    const prompts = buildRetryPrompts(game, [
      best(0, 'Ke7'),
      best(120, 'e3'),
      best(120, 'Kd7'),
      cp(600),
    ])
    expect(prompts).toMatchObject([
      {
        gameId: 'g1',
        ply: 1,
        fen: initialFen,
        color: 'black',
        correctMoves: ['Ke7'],
        lastMove: null,
        gameNote: 'Rushed it',
        mistake: { san: 'Kd8', tier: 'mistake' },
      },
      {
        ply: 3,
        correctMoves: ['Kd7'],
        evalBefore: { cp: 120 },
        lastMove: { from: 'e2', to: 'e4' },
        mistake: { san: 'Kc8', tier: 'blunder' },
      },
    ])
  })
})

describe('findPunishCandidates', () => {
  // ply 2 (black's f6) throws the game away; ply 3 is the user's reply.
  const game = makeGame({ movesSan: ['e4', 'f6', 'd4'], myColor: 'white' })
  const analyses = (afterReply: number) =>
    new Map<string, GameAnalysis>([
      [
        'g1',
        {
          gameId: 'g1',
          evals: [cp(20), cp(30), withBest(cp(400)), cp(afterReply)],
          analyzedAt: '',
        },
      ],
    ])

  it("flags a reply to the opponent's blunder that let most of it go", () => {
    expect(findPunishCandidates([game], analyses(250))).toEqual([
      { gameId: 'g1', sourceType: 'punish', ply: 3 },
    ])
  })

  it('skips a near-best reply, and one that was itself a blunder (its blunder card covers it)', () => {
    expect(findPunishCandidates([game], analyses(390))).toEqual([])
    expect(findPunishCandidates([game], analyses(-100))).toEqual([])
    expect(findBlunderCandidates([game], analyses(-100)).map((c) => c.ply)).toEqual([3])
  })

  it('hydrates a punish card with the engine reply, and drops it once it no longer qualifies', () => {
    const card = { gameId: 'g1', sourceType: 'punish' as const, ply: 3 }
    const prompt = buildDrillPrompt(card, game, new Map(), analyses(250))
    expect(prompt).toMatchObject({ sourceType: 'punish', ply: 3, correctMoves: ['Ra2'] })
    expect(prompt).not.toHaveProperty('gameNote')
    expect(buildDrillPrompt(card, game, new Map(), analyses(390))).toBeNull()
  })

  it("carries the game's note", () => {
    const card = { gameId: 'g1', sourceType: 'punish' as const, ply: 3 }
    const noted = { ...game, note: 'Saw it too late' }
    expect(buildDrillPrompt(card, noted, new Map(), analyses(250))?.gameNote).toBe(
      'Saw it too late',
    )
  })

  it("names what the opponent's blunder allowed, for the hint", () => {
    expect(
      buildDrillPrompt(
        { gameId: 'g1', sourceType: 'punish', ply: 3 },
        game,
        new Map(),
        analyses(250),
      )?.opponentMistake,
    ).toBeNull()
    // 2...Qg5?? hangs the queen to Nxg5; the user's 3.Nc3 let it go.
    const hung = makeGame({ movesSan: ['e4', 'e5', 'Nf3', 'Qg5', 'Nc3'], myColor: 'white' })
    const evals = [cp(20), cp(20), cp(20), cp(20), withBest(cp(400)), cp(250)]
    const prompt = buildDrillPrompt(
      { gameId: 'g1', sourceType: 'punish', ply: 5 },
      hung,
      new Map(),
      new Map([['g1', { gameId: 'g1', evals, analyzedAt: '' }]]),
    )
    expect(prompt?.opponentMistake).toMatchObject({ kind: 'hanging-piece', square: 'g5' })
  })

  it("ignores the user's own blunders", () => {
    const mine = makeGame({ movesSan: ['e4', 'f6', 'd4'], myColor: 'black' })
    expect(findPunishCandidates([mine], analyses(250))).toEqual([])
  })
})

describe('findMissedMateCandidates', () => {
  const mate = (moves: number): PositionEval => ({ cp: null, mate: moves, bestMove: null })
  // White has mate from ply 1 on; ply 2 (Black) keeps it at M2, so it isn't an opponent blunder.
  const game = makeGame({ movesSan: ['e4', 'e5', 'Nf3', 'Nc6'], myColor: 'white' })
  const analyses = (before: PositionEval, afterMine: PositionEval) =>
    new Map<string, GameAnalysis>([
      [
        'g1',
        { gameId: 'g1', evals: [cp(20), mate(3), withBest(before), afterMine], analyzedAt: '' },
      ],
    ])

  it('flags an own move that let a short forced mate go, though it stays winning', () => {
    expect(findMissedMateCandidates([game], analyses(mate(2), cp(800)))).toEqual([
      { gameId: 'g1', sourceType: 'mate', ply: 3 },
    ])
    // The saturated win-% curve is why: neither a blunder nor a punish card covers it.
    expect(findBlunderCandidates([game], analyses(mate(2), cp(800)))).toEqual([])
    expect(findPunishCandidates([game], analyses(mate(2), cp(800)))).toEqual([])
  })

  it('skips a move that still mates, a mate longer than 3, and a move its blunder card covers', () => {
    expect(findMissedMateCandidates([game], analyses(mate(2), mate(2)))).toEqual([])
    expect(findMissedMateCandidates([game], analyses(mate(5), cp(800)))).toEqual([])
    expect(findMissedMateCandidates([game], analyses(mate(2), cp(-300)))).toEqual([])
  })

  it("ignores the opponent's missed mates", () => {
    const mine = makeGame({ movesSan: ['e4', 'e5', 'Nf3', 'Nc6'], myColor: 'black' })
    expect(findMissedMateCandidates([mine], analyses(mate(2), cp(800)))).toEqual([])
  })

  it('hydrates a card with the engine move, and drops it once it no longer qualifies', () => {
    const card = { gameId: 'g1', sourceType: 'mate' as const, ply: 3 }
    expect(buildDrillPrompt(card, game, new Map(), analyses(mate(2), cp(800)))).toMatchObject({
      sourceType: 'mate',
      ply: 3,
      correctMoves: ['Ra2'],
    })
    expect(buildDrillPrompt(card, game, new Map(), analyses(mate(2), mate(1)))).toBeNull()
  })

  it('keepsForcedMate reads White-perspective mates for the side that moved', () => {
    expect(keepsForcedMate(true, mate(1))).toBe(true)
    expect(keepsForcedMate(true, mate(-1))).toBe(false)
    expect(keepsForcedMate(false, mate(-2))).toBe(true)
    expect(keepsForcedMate(false, cp(-900))).toBe(false)
  })
})

describe('buildDrillPrompt', () => {
  it('hydrates a deviation card with the position before the deviation and the accepted moves', () => {
    const e4 = node({ id: 'e4', ply: 1, moveSan: 'e4' })
    const e5 = node({ id: 'e5', parentId: 'e4', ply: 2, moveSan: 'e5' })
    const nf3 = node({ id: 'nf3', parentId: 'e5', ply: 3, moveSan: 'Nf3' })
    const bc4 = node({ id: 'bc4', parentId: 'e5', ply: 3, moveSan: 'Bc4' })
    const repertoireByColor = new Map<RepertoireColor, RepertoireNode[]>([
      ['white', [e4, e5, nf3, bc4]],
    ])
    const game = makeGame({ movesSan: ['e4', 'e5', 'Nc3'] })
    const positions = buildPositions(game.initialFen, game.movesSan!)

    const prompt = buildDrillPrompt(
      { gameId: 'g1', sourceType: 'deviation', ply: 3 },
      game,
      repertoireByColor,
      new Map(),
    )

    expect(prompt).toEqual({
      gameId: 'g1',
      sourceType: 'deviation',
      ply: 3,
      fen: positions[2],
      color: 'white',
      correctMoves: ['Nf3', 'Bc4'],
      evalBefore: null,
      lastMove: { from: 'e7', to: 'e5' },
      gameLabel: `vs opp · ${formatDate(game.endTime)}`,
      opponentUsername: 'opp',
      opponentAvatarUrl: null,
    })
  })

  it('hydrates a blunder card with the position before the blunder and the engine bestMove', () => {
    const game = makeGame({ movesSan: ['e4', 'e5', 'Qh5'] })
    // evals[2] is the position right before Qh5 — that's where bestMove
    // ("what should have been played instead") belongs.
    const evals: PositionEval[] = [
      cp(20),
      cp(30),
      { cp: 40, mate: null, bestMove: { from: 'g1', to: 'f3', san: 'Nf3', bestLine: [] } },
      cp(-260),
    ]
    const analysesByGameId = new Map<string, GameAnalysis>([
      ['g1', { gameId: 'g1', evals, analyzedAt: '' }],
    ])
    const positions = buildPositions(game.initialFen, game.movesSan!)

    const prompt = buildDrillPrompt(
      { gameId: 'g1', sourceType: 'blunder', ply: 3 },
      game,
      new Map(),
      analysesByGameId,
    )

    expect(prompt).toEqual({
      gameId: 'g1',
      sourceType: 'blunder',
      ply: 3,
      fen: positions[2],
      color: 'white',
      correctMoves: ['Nf3'],
      evalBefore: evals[2],
      lastMove: { from: 'e7', to: 'e5' },
      gameLabel: `vs opp · ${formatDate(game.endTime)}`,
      opponentUsername: 'opp',
      opponentAvatarUrl: null,
    })
  })

  it('labels the game in the configured language', () => {
    vi.stubEnv('NEXT_PUBLIC_LOCALE', 'es')
    try {
      const game = makeGame({ movesSan: ['e4', 'e5', 'Qh5'] })
      const evals: PositionEval[] = [
        cp(20),
        cp(30),
        { cp: 40, mate: null, bestMove: { from: 'g1', to: 'f3', san: 'Nf3', bestLine: [] } },
        cp(-260),
      ]
      const prompt = buildDrillPrompt(
        { gameId: 'g1', sourceType: 'blunder', ply: 3 },
        game,
        new Map(),
        new Map([['g1', { gameId: 'g1', evals, analyzedAt: '' }]]),
      )
      expect(prompt?.gameLabel).toBe(`contra opp · ${formatDate(game.endTime)}`)
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('returns null when the card no longer matches its source (repertoire changed)', () => {
    const game = makeGame({ movesSan: ['e4', 'e5', 'Nc3'] })
    // Repertoire no longer has anything prepared at move 3 — not a deviation anymore.
    const e4 = node({ id: 'e4', ply: 1, moveSan: 'e4' })
    const repertoireByColor = new Map<RepertoireColor, RepertoireNode[]>([['white', [e4]]])

    const prompt = buildDrillPrompt(
      { gameId: 'g1', sourceType: 'deviation', ply: 3 },
      game,
      repertoireByColor,
      new Map(),
    )
    expect(prompt).toBeNull()
  })
})

describe('isNearBestMove', () => {
  it('accepts a move that keeps nearly the same eval', () => {
    expect(isNearBestMove(true, cp(40), cp(25))).toBe(true)
  })

  it('rejects a move that loses real ground even if it is not a blunder', () => {
    expect(isNearBestMove(true, cp(40), cp(-80))).toBe(false)
  })

  it("judges Black's moves from Black's side", () => {
    expect(isNearBestMove(false, cp(30), cp(40))).toBe(true)
    expect(isNearBestMove(false, cp(30), cp(200))).toBe(false)
  })
})

describe('newCardSchedule', () => {
  it('is due immediately with SM-2 defaults', () => {
    const now = new Date('2024-01-01T00:00:00.000Z')
    expect(newCardSchedule(now)).toEqual({
      dueAt: now.toISOString(),
      intervalDays: 0,
      easeFactor: 2.5,
      repetitions: 0,
      lastReviewedAt: null,
    })
  })
})

describe('scheduleReview', () => {
  const now = new Date('2024-01-01T00:00:00.000Z')

  it('schedules 1 day, then 6 days, then interval*ease on successive correct answers', () => {
    let schedule = scheduleReview({ intervalDays: 0, easeFactor: 2.5, repetitions: 0 }, true, now)
    expect(schedule).toMatchObject({ intervalDays: 1, repetitions: 1, easeFactor: 2.6 })

    schedule = scheduleReview(schedule, true, now)
    expect(schedule).toMatchObject({ intervalDays: 6, repetitions: 2, easeFactor: 2.7 })

    schedule = scheduleReview(schedule, true, now)
    expect(schedule).toMatchObject({ intervalDays: Math.round(6 * 2.7), repetitions: 3 })
  })

  it('resets repetitions and interval on an incorrect answer, and lowers ease', () => {
    const afterTwoCorrect = { intervalDays: 6, easeFactor: 2.7, repetitions: 2 }
    const schedule = scheduleReview(afterTwoCorrect, false, now)
    expect(schedule).toMatchObject({ intervalDays: 1, repetitions: 0, easeFactor: 2.5 })
  })

  it('floors the ease factor at 1.3 rather than letting it go lower', () => {
    const lowEase = { intervalDays: 1, easeFactor: 1.35, repetitions: 0 }
    const schedule = scheduleReview(lowEase, false, now)
    expect(schedule.easeFactor).toBe(1.3)
  })

  it('sets dueAt to the start of the local day the new interval lands on', () => {
    const evening = new Date(2024, 0, 10, 21, 30)
    const missed = scheduleReview(
      { intervalDays: 6, easeFactor: 2.5, repetitions: 2 },
      false,
      evening,
    )
    expect(missed.dueAt).toBe(new Date(2024, 0, 11).toISOString())
    const known = scheduleReview(
      { intervalDays: 1, easeFactor: 2.5, repetitions: 1 },
      true,
      evening,
    )
    expect(known.dueAt).toBe(new Date(2024, 0, 16).toISOString())
  })

  it("lands on BLITZR_TIME_ZONE's midnight when set", () => {
    vi.stubEnv('BLITZR_TIME_ZONE', 'Europe/Madrid')
    try {
      // 00:30 on the 11th in Madrid, still the 10th in UTC.
      const lateNight = new Date(Date.UTC(2024, 0, 10, 23, 30))
      const missed = scheduleReview(
        { intervalDays: 6, easeFactor: 2.5, repetitions: 2 },
        false,
        lateNight,
      )
      expect(missed.dueAt).toBe('2024-01-11T23:00:00.000Z')
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

function makeCard(overrides: Partial<DrillCard>): DrillCard {
  return {
    gameId: 'g1',
    sourceType: 'blunder',
    ply: 1,
    dueAt: '2024-01-01T00:00:00.000Z',
    intervalDays: 1,
    easeFactor: 2.5,
    repetitions: 0,
    lastReviewedAt: null,
    createdAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('selectSessionCards', () => {
  it('sorts by dueAt ascending (most overdue first)', () => {
    const late = makeCard({ ply: 1, dueAt: '2024-01-03T00:00:00.000Z' })
    const early = makeCard({ ply: 2, dueAt: '2024-01-01T00:00:00.000Z' })
    const mid = makeCard({ ply: 3, dueAt: '2024-01-02T00:00:00.000Z' })

    expect(selectSessionCards([late, early, mid], 10)).toEqual([early, mid, late])
  })

  it('caps the result at max', () => {
    const cards = Array.from({ length: 5 }, (_, i) =>
      makeCard({ ply: i + 1, dueAt: `2024-01-0${i + 1}T00:00:00.000Z` }),
    )
    expect(selectSessionCards(cards, 2)).toHaveLength(2)
  })
})

describe('getSessionSize', () => {
  it('accepts only the offered sizes, defaulting to 15', () => {
    expect(getSessionSize('25')).toBe(25)
    expect(getSessionSize(undefined)).toBe(15)
    expect(getSessionSize('1000')).toBe(15)
  })
})

describe('reconcileDrillDeck', () => {
  const now = new Date('2024-02-01T00:00:00.000Z')

  it('keeps matching cards with their schedule, prunes stale ones and adds new candidates', () => {
    const kept = makeCard({ ply: 3, repetitions: 4, dueAt: '2024-03-01T00:00:00.000Z' })
    const stale = makeCard({ ply: 5 })
    const {
      live,
      stale: pruned,
      added,
    } = reconcileDrillDeck(
      [kept, stale],
      [
        { gameId: 'g1', sourceType: 'blunder', ply: 3 },
        { gameId: 'g2', sourceType: 'deviation', ply: 2 },
      ],
      now,
    )

    expect(pruned).toEqual([stale])
    expect(added).toEqual([
      {
        gameId: 'g2',
        sourceType: 'deviation',
        ply: 2,
        ...newCardSchedule(now),
        createdAt: now.toISOString(),
      },
    ])
    expect(live).toEqual([kept, ...added])
  })

  it('treats the same ply from another source as a different card', () => {
    const { stale, added } = reconcileDrillDeck(
      [makeCard({ sourceType: 'blunder', ply: 3 })],
      [{ gameId: 'g1', sourceType: 'deviation', ply: 3 }],
      now,
    )
    expect(stale).toHaveLength(1)
    expect(added).toHaveLength(1)
  })
})

describe('dueDrillCards', () => {
  const now = new Date('2024-02-01T00:00:00.000Z')
  const due = makeCard({ gameId: 'g1', ply: 1, dueAt: '2024-02-01T00:00:00.000Z' })
  const future = makeCard({ gameId: 'g1', ply: 2, dueAt: '2024-02-02T00:00:00.000Z' })
  const deviation = makeCard({ gameId: 'g2', ply: 3, sourceType: 'deviation' })
  const orphan = makeCard({ gameId: 'gone', ply: 4 })
  const openingOf = (id: string) => ({ g1: 'Italian Game', g2: 'Sicilian Defense' })[id]
  const cards = [due, future, deviation, orphan]

  it('keeps cards due by now, including exactly now', () => {
    expect(dueDrillCards(cards, now, undefined, openingOf)).toEqual([due, deviation, orphan])
  })

  it('filters by source type and opening; a missing game fails the opening filter', () => {
    expect(dueDrillCards(cards, now, { sourceType: 'deviation' }, openingOf)).toEqual([deviation])
    expect(dueDrillCards(cards, now, { opening: 'Italian Game' }, openingOf)).toEqual([due])
  })
})

describe('drillRecall', () => {
  const now = new Date(2026, 9, 30, 12)
  const reviews = (n: number, correct: number, overrides: Partial<DrillReview> = {}) =>
    Array.from({ length: n }, (_, i) => ({
      day: '2026-10-30',
      previousDay: '2026-10-29',
      sourceType: 'blunder' as const,
      correct: i < correct,
      ...overrides,
    }))

  it('counts right answers per card type, and only types with enough of them', () => {
    expect(
      drillRecall(
        [
          ...reviews(12, 9),
          ...reviews(10, 0, { sourceType: 'deviation' }),
          ...reviews(9, 9, { sourceType: 'mate' }),
        ],
        now,
      ),
    ).toEqual([
      { sourceType: 'deviation', correct: 0, total: 10 },
      { sourceType: 'blunder', correct: 9, total: 12 },
    ])
    expect(drillRecall([], now)).toEqual([])
  })

  it('ignores first answers and same-day repeats', () => {
    expect(
      drillRecall(
        [
          ...reviews(10, 5),
          ...reviews(10, 0, { previousDay: null }),
          ...reviews(10, 10, { previousDay: '2026-10-30' }),
        ],
        now,
      ),
    ).toEqual([{ sourceType: 'blunder', correct: 5, total: 10 }])
  })

  it('covers 30 days, today included', () => {
    expect(recallSince(now)).toBe('2026-10-01')
    const old = { previousDay: '2026-09-01' }
    expect(
      drillRecall(
        [
          ...reviews(10, 10, { ...old, day: '2026-10-01' }),
          ...reviews(10, 0, { ...old, day: '2026-09-30' }),
        ],
        now,
      ),
    ).toEqual([{ sourceType: 'blunder', correct: 10, total: 10 }])
  })
})
