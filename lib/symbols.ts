import { Chess } from 'chess.js'
import { evalSymbol, whiteToMove, type EvalSymbol } from './analysis'
import { findGoodMoves, summarizeMoveQuality, type MoveQualityTier } from './moveQuality'
import { buildPositions } from './positions'
import type { Game, PositionEval, SymbolFormat, SymbolMode } from './types'

export const SYMBOL_MODES: readonly SymbolMode[] = ['rate', 'side', 'eval']
export const SYMBOL_FORMATS: readonly SymbolFormat[] = ['set', 'streak']
export const SYMBOL_SET_SIZES: readonly number[] = [10, 20]

/** A streak asks for this many at a time, topping up as it runs low. */
export const SYMBOL_STREAK_BATCH = 10
/** Questions per request at most, so a crafted call can't ask for the whole database. */
export const SYMBOL_MAX_BATCH = 20
/** A run saves at most this many answers; a longer streak keeps its first ones. */
export const SYMBOL_MAX_ANSWERS = 500

// Opening moves are mostly book, so they'd make dull questions.
const SKIP_PLIES = 8

export type MoveRating = 'good' | 'only' | 'fine' | 'inaccuracy' | 'mistake' | 'blunder'
export type SideAnswer = 'white' | 'equal' | 'black'
export type SymbolAnswer = MoveRating | EvalSymbol | SideAnswer

/** Display order of each mode's choices. */
export const MOVE_RATINGS: readonly MoveRating[] = [
  'good',
  'only',
  'fine',
  'inaccuracy',
  'mistake',
  'blunder',
]
// White's best to Black's best, so a band's neighbours are one step away.
export const EVAL_SYMBOLS: readonly EvalSymbol[] = ['+−', '±', '⩲', '=', '⩱', '∓', '−+']
export const SIDE_ANSWERS: readonly SideAnswer[] = ['white', 'equal', 'black']

/** Who's better; null for a slight edge, too fine a call to ask about. */
const SIDE_FROM_SYMBOL: Record<EvalSymbol, SideAnswer | null> = {
  '+−': 'white',
  '±': 'white',
  '⩲': null,
  '=': 'equal',
  '⩱': null,
  '∓': 'black',
  '−+': 'black',
}

const MOVE_RATING_SYMBOLS: Record<MoveRating, string> = {
  good: '!',
  only: '□',
  fine: '–',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
}

/** An answer's glyph: a move rating's symbol or the eval symbol itself; a side has none. */
export function symbolOf(answer: SymbolAnswer): string | null {
  if (SIDE_ANSWERS.includes(answer as SideAnswer)) return null
  return MOVE_RATING_SYMBOLS[answer as MoveRating] ?? answer
}

const ANSWERS: Record<SymbolMode, readonly SymbolAnswer[]> = {
  rate: MOVE_RATINGS,
  side: SIDE_ANSWERS,
  eval: EVAL_SYMBOLS,
}

/** A mode's answers in display order. */
export function symbolAnswersFor(mode: SymbolMode): readonly SymbolAnswer[] {
  return ANSWERS[mode]
}

const RATING_FROM_TIER: Record<MoveQualityTier, MoveRating> = {
  best: 'fine',
  excellent: 'fine',
  good: 'fine',
  inaccuracy: 'inaccuracy',
  mistake: 'mistake',
  blunder: 'blunder',
}

export interface SymbolSource {
  gameId: string
  initialFen: string
  movesSan: string[]
  evals: PositionEval[]
}

/** A game as questions' source, or null with no moves or no analysis covering every ply. */
export function toSymbolSource(
  game: Pick<Game, 'id' | 'initialFen' | 'movesSan'>,
  evals: PositionEval[] | undefined,
): SymbolSource | null {
  if (!game.movesSan || !evals || evals.length !== game.movesSan.length + 1) return null
  return { gameId: game.id, initialFen: game.initialFen, movesSan: game.movesSan, evals }
}

type Score = Pick<PositionEval, 'cp' | 'mate'>

export interface SymbolQuestion {
  /** `mode:gameId:ply`, to avoid asking it again. */
  key: string
  gameId: string
  /** The game page's ply for the position shown. */
  ply: number
  fen: string
  orientation: 'white' | 'black'
  choices: SymbolAnswer[]
  answer: SymbolAnswer
  /** Rate: the position before the move; otherwise the position asked about. */
  evalBefore: Score
  /** Rate only: after the move. */
  evalAfter?: Score
  /** Rate only, for a `!` or `□` answer: the runner-up's score. */
  secondBest?: Score
  /** Rate only: the move to judge. */
  move?: { san: string; from: string; to: string }
  /** The engine's choice in the position shown. */
  bestMove: { san: string; from: string; to: string } | null
}

interface Candidate {
  source: number
  ply: number
}

const score = ({ cp, mate }: Score): Score => ({ cp, mate })

// The mode is part of it: a rate question's ply is the move, the others' the position.
const questionKey = (mode: SymbolMode, gameId: string, ply: number) => `${mode}:${gameId}:${ply}`

function isDecided(evaluation: Score): boolean {
  const symbol = evalSymbol(evaluation)
  return symbol === '+−' || symbol === '−+'
}

/** Every askable ply, grouped by its right answer. */
function candidatesByAnswer(
  sources: readonly SymbolSource[],
  mode: SymbolMode,
  exclude: ReadonlySet<string>,
): Map<SymbolAnswer, Candidate[]> {
  const groups = new Map<SymbolAnswer, Candidate[]>()
  const add = (answer: SymbolAnswer, candidate: Candidate) => {
    if (exclude.has(questionKey(mode, sources[candidate.source].gameId, candidate.ply))) return
    const group = groups.get(answer)
    if (group) group.push(candidate)
    else groups.set(answer, [candidate])
  }

  sources.forEach(({ initialFen, movesSan, evals }, source) => {
    if (evals.length !== movesSan.length + 1) return
    if (mode !== 'rate') {
      for (let ply = SKIP_PLIES; ply <= movesSan.length; ply++) {
        // No best move: the game is over there (mate or stalemate).
        if (!evals[ply].bestMove) continue
        const symbol = evalSymbol(evals[ply])
        const answer = mode === 'side' ? SIDE_FROM_SYMBOL[symbol] : symbol
        if (answer) add(answer, { source, ply })
      }
      return
    }

    const tiers = new Map<number, MoveQualityTier>()
    const summary = summarizeMoveQuality(evals, movesSan, initialFen)
    for (const side of [summary.white, summary.black]) {
      for (const [tier, plies] of Object.entries(side.plies)) {
        for (const ply of plies) tiers.set(ply, tier as MoveQualityTier)
      }
    }
    const goodMoves = findGoodMoves(evals, movesSan, initialFen)
    for (let ply = SKIP_PLIES + 1; ply <= movesSan.length; ply++) {
      const tier = tiers.get(ply)
      if (!tier || isDecided(evals[ply - 1]) || movesSan[ply - 1].endsWith('#')) continue
      // A forced move (null runner-up: one legal move) is always fine, so there's nothing to judge.
      if (evals[ply - 1].secondBest === null) continue
      add(goodMoves.get(ply) ?? RATING_FROM_TIER[tier], { source, ply })
    }
  })
  return groups
}

function buildQuestion(
  source: SymbolSource,
  positions: string[],
  mode: SymbolMode,
  ply: number,
  answer: SymbolAnswer,
): SymbolQuestion {
  const { gameId, initialFen, movesSan, evals } = source
  const best = (evaluation: PositionEval) =>
    evaluation.bestMove
      ? { san: evaluation.bestMove.san, from: evaluation.bestMove.from, to: evaluation.bestMove.to }
      : null

  if (mode !== 'rate') {
    return {
      key: questionKey(mode, gameId, ply),
      gameId,
      ply,
      fen: positions[ply],
      orientation: 'white',
      choices: [...symbolAnswersFor(mode)],
      answer,
      evalBefore: score(evals[ply]),
      bestMove: best(evals[ply]),
    }
  }

  const before = evals[ply - 1]
  const fen = positions[ply - 1]
  const played = new Chess(fen).move(movesSan[ply - 1])
  return {
    key: questionKey(mode, gameId, ply),
    gameId,
    ply: ply - 1,
    fen,
    orientation: whiteToMove(ply, initialFen) ? 'white' : 'black',
    // `!` and `□` only where the analysis can tell them apart from a plain good move.
    choices: before.secondBest ? [...MOVE_RATINGS] : MOVE_RATINGS.slice(2),
    answer,
    evalBefore: score(before),
    evalAfter: score(evals[ply]),
    ...(before.secondBest &&
      (answer === 'good' || answer === 'only') && { secondBest: score(before.secondBest) }),
    move: { san: played.san, from: played.from, to: played.to },
    bestMove: best(before),
  }
}

/**
 * Up to `count` questions from the user's analyzed games, each answer equally likely among those
 * the games offer, so a run isn't nine "fine" moves and one blunder. `exclude` holds keys already
 * asked.
 */
export function chooseSymbolQuestions(
  sources: readonly SymbolSource[],
  mode: SymbolMode,
  count: number,
  exclude: readonly string[] = [],
  random: () => number = Math.random,
): SymbolQuestion[] {
  const groups = candidatesByAnswer(sources, mode, new Set(exclude))
  const positionsCache = new Map<number, string[]>()
  const questions: SymbolQuestion[] = []
  while (questions.length < count && groups.size > 0) {
    const answers = [...groups.keys()]
    const answer = answers[Math.floor(random() * answers.length)]
    const group = groups.get(answer)!
    const [candidate] = group.splice(Math.floor(random() * group.length), 1)
    if (group.length === 0) groups.delete(answer)

    const source = sources[candidate.source]
    let positions = positionsCache.get(candidate.source)
    if (!positions) {
      positions = buildPositions(source.initialFen, source.movesSan)
      positionsCache.set(candidate.source, positions)
    }
    questions.push(buildQuestion(source, positions, mode, candidate.ply, answer))
  }
  return questions
}

export type SymbolGrade = 'exact' | 'close' | 'miss'

/** Eval answers one band off (`±` for `⩲`, `=` for `⩱`) are close; other modes are exact or not. */
export function gradeSymbolAnswer(
  mode: SymbolMode,
  answer: SymbolAnswer,
  guess: SymbolAnswer,
): SymbolGrade {
  if (answer === guess) return 'exact'
  if (mode !== 'eval') return 'miss'
  const distance = Math.abs(
    EVAL_SYMBOLS.indexOf(answer as EvalSymbol) - EVAL_SYMBOLS.indexOf(guess as EvalSymbol),
  )
  return distance === 1 ? 'close' : 'miss'
}

export const SYMBOL_POINTS: Record<SymbolGrade, number> = { exact: 2, close: 1, miss: 0 }
