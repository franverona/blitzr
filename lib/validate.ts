import { Chess } from 'chess.js'
import { isBotElo } from './botStrength'
import type { ManualGameSide } from './manualGame'
import { buildPositions } from './positions'
import { BEST_LINE_PLIES } from './stockfish/client'
import {
  SYMBOL_FORMATS,
  SYMBOL_MAX_ANSWERS,
  SYMBOL_MODES,
  SYMBOL_POINTS,
  SYMBOL_SET_SIZES,
  gradeSymbolAnswer,
  symbolAnswersFor,
  type SymbolAnswer,
} from './symbols'
import type {
  GameSite,
  PositionEval,
  RepertoireNode,
  SymbolRunInput,
  VisionRunInput,
} from './types'
import {
  VISION_MAX_MISSED_SQUARES,
  VISION_MODES,
  VISION_TIME_LIMITS_MS,
  VISION_TIME_MODES,
  answersFor,
  missesAreSquares,
  sidesFor,
} from './vision'

// Server Actions are plain POST endpoints, so their arguments are untrusted.

const USERNAME_PATTERNS: Record<GameSite, RegExp> = {
  chesscom: /^[A-Za-z0-9_-]{3,25}$/,
  lichess: /^[A-Za-z0-9_-]{2,30}$/,
}

export function isGameSite(v: unknown): v is GameSite {
  return v === 'chesscom' || v === 'lichess'
}

/** The site's own username rules, checked before asking it whether the account exists. */
export function isValidUsername(site: GameSite, v: unknown): v is string {
  return typeof v === 'string' && USERNAME_PATTERNS[site].test(v)
}

const isNumberOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v))
const isString = (v: unknown) => typeof v === 'string'

function isPositionEval(v: unknown): v is PositionEval {
  if (typeof v !== 'object' || v === null) return false
  const { cp, mate, bestMove, secondBest } = v as Record<string, unknown>
  if (!isNumberOrNull(cp) || !isNumberOrNull(mate)) return false
  if (secondBest !== undefined && secondBest !== null) {
    if (typeof secondBest !== 'object') return false
    const second = secondBest as Record<string, unknown>
    if (!isNumberOrNull(second.cp) || !isNumberOrNull(second.mate)) return false
  }
  if (bestMove === null) return true
  if (typeof bestMove !== 'object') return false
  const { from, to, san, bestLine } = bestMove as Record<string, unknown>
  return (
    isString(from) &&
    isString(to) &&
    isString(san) &&
    Array.isArray(bestLine) &&
    bestLine.every(isString)
  )
}

/** One well-formed eval per position: the start plus one per move. */
export function isValidAnalysis(evals: unknown, moveCount: number, movetimeMs: unknown): boolean {
  return (
    Array.isArray(evals) &&
    evals.length === moveCount + 1 &&
    evals.every(isPositionEval) &&
    typeof movetimeMs === 'number' &&
    Number.isInteger(movetimeMs) &&
    movetimeMs > 0
  )
}

/**
 * `evals` rebuilt with each best move replayed from its position: one that isn't legal there
 * becomes null, and its line stops at its first illegal move (and at `BEST_LINE_PLIES`).
 */
export function replayBestMoves(
  initialFen: string,
  movesSan: string[],
  evals: PositionEval[],
): PositionEval[] {
  const positions = buildPositions(initialFen, movesSan)
  return evals.map(({ cp, mate, bestMove, secondBest }, i) => {
    // Rebuilt rather than spread, so a payload's extra keys aren't stored.
    const second =
      secondBest === undefined
        ? {}
        : { secondBest: secondBest && { cp: secondBest.cp, mate: secondBest.mate } }
    if (!bestMove) return { cp, mate, bestMove: null, ...second }
    const chess = new Chess(positions[i])
    let move
    try {
      move = chess.move(bestMove.san)
    } catch {
      return { cp, mate, bestMove: null, ...second }
    }
    const bestLine: string[] = []
    for (const san of bestMove.bestLine.slice(0, BEST_LINE_PLIES)) {
      try {
        bestLine.push(chess.move(san).san)
      } catch {
        break
      }
    }
    return {
      cp,
      mate,
      bestMove: { from: move.from, to: move.to, san: move.san, bestLine },
      ...second,
    }
  })
}

/** `savePracticeGame()`'s payload shape; the moves themselves are replayed by the builder. */
export function isValidPracticePayload(
  sourceGameId: unknown,
  ply: unknown,
  movesSan: unknown,
  elo: unknown,
  resigned: unknown,
): boolean {
  return (
    isString(sourceGameId) &&
    typeof ply === 'number' &&
    Number.isInteger(ply) &&
    ply >= 0 &&
    Array.isArray(movesSan) &&
    movesSan.every(isString) &&
    isBotElo(elo) &&
    typeof resigned === 'boolean'
  )
}

export function isValidDrillAnswer(
  gameId: unknown,
  sourceType: unknown,
  ply: unknown,
  correct: unknown,
): boolean {
  return (
    isString(gameId) &&
    (sourceType === 'deviation' ||
      sourceType === 'blunder' ||
      sourceType === 'punish' ||
      sourceType === 'mate') &&
    typeof ply === 'number' &&
    Number.isInteger(ply) &&
    ply > 0 &&
    typeof correct === 'boolean'
  )
}

const isIsoDate = (v: unknown) => isString(v) && !Number.isNaN(Date.parse(v))
const isCount = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0

/** A schedule `submitDrillAnswer()` returned, sent back to undo that answer. */
export function isValidDrillUndo(v: unknown): boolean {
  if (typeof v !== 'object' || v === null) return false
  const { previous, reviewedAt, reviewId } = v as Record<string, unknown>
  if (
    !isCount(reviewId) ||
    !isIsoDate(reviewedAt) ||
    typeof previous !== 'object' ||
    previous === null
  )
    return false
  const { dueAt, intervalDays, easeFactor, repetitions, lastReviewedAt } = previous as Record<
    string,
    unknown
  >
  return (
    isIsoDate(dueAt) &&
    isCount(intervalDays) &&
    isCount(repetitions) &&
    typeof easeFactor === 'number' &&
    Number.isFinite(easeFactor) &&
    easeFactor > 0 &&
    (lastReviewedAt === null || isIsoDate(lastReviewedAt))
  )
}

/**
 * The node as the server will store it: its move must be legal from `parent`
 * (or the start), and the SAN and FEN are re-derived rather than trusted.
 * Returns null for anything else.
 */
export function normalizeRepertoireNode(
  node: RepertoireNode,
  parent: RepertoireNode | undefined,
): RepertoireNode | null {
  if (node.color !== 'white' && node.color !== 'black') return null
  if (!isString(node.id) || !isString(node.moveSan)) return null
  if (parent ? parent.color !== node.color : node.parentId !== null) return null
  if (node.ply !== (parent?.ply ?? 0) + 1) return null

  const chess = parent ? new Chess(parent.fen) : new Chess()
  try {
    const move = chess.move(node.moveSan)
    return { ...node, moveSan: move.san, fen: chess.fen(), createdAt: new Date().toISOString() }
  } catch {
    return null
  }
}

/** A game route's `[id]`, which Next hands over percent-encoded; null for a malformed escape. */
export function decodeGameIdParam(raw: string): string | null {
  try {
    return decodeURIComponent(raw)
  } catch {
    return null
  }
}

/** `addManualGame()`'s arguments: any string as the PGN (the parser judges it), a known side. */
export function isValidManualGame(pgn: unknown, side: unknown): side is ManualGameSide {
  return (
    isString(pgn) && (side === 'auto' || side === 'white' || side === 'black' || side === 'notMine')
  )
}

/** Keeps one `importPgnBatch()` call well under a Server Action's 1 MB body limit. */
export const PGN_BATCH_MAX_GAMES = 25
export const PGN_MAX_LENGTH = 30_000

/** `importPgnBatch()`'s games: 1 to `PGN_BATCH_MAX_GAMES` strings, each up to `PGN_MAX_LENGTH`. */
export function isValidPgnBatch(pgns: unknown): pgns is string[] {
  return (
    Array.isArray(pgns) &&
    pgns.length > 0 &&
    pgns.length <= PGN_BATCH_MAX_GAMES &&
    pgns.every((pgn) => isString(pgn) && pgn.length <= PGN_MAX_LENGTH)
  )
}

export const GAME_NOTE_MAX_LENGTH = 2000

/** `setGameNote()`'s note: a string, at most `GAME_NOTE_MAX_LENGTH` once trimmed. */
export function isValidGameNote(note: unknown): note is string {
  return isString(note) && note.trim().length <= GAME_NOTE_MAX_LENGTH
}

/** A whole day of answers is far past any real run. */
const VISION_MAX_COUNT = 100_000
const VISION_MAX_DURATION_MS = 24 * 60 * 60 * 1000

const isCountUpTo = (v: unknown, max: number) => isCount(v) && (v as number) <= max
const isSquare = (v: unknown) => typeof v === 'string' && /^[a-h][1-8]$/.test(v)

export function isValidVisionRun(v: unknown): v is VisionRunInput {
  if (typeof v !== 'object' || v === null) return false
  const { mode, answer, side, timeMode, score, mistakes, durationMs, missedSquares } = v as Record<
    string,
    unknown
  >
  return (
    VISION_MODES.includes(mode as VisionRunInput['mode']) &&
    answersFor(mode as VisionRunInput['mode']).includes(answer as VisionRunInput['answer']) &&
    sidesFor(mode as VisionRunInput['mode']).includes(side as VisionRunInput['side']) &&
    VISION_TIME_MODES.includes(timeMode as VisionRunInput['timeMode']) &&
    isCountUpTo(score, VISION_MAX_COUNT) &&
    // A streak ends on its first miss.
    isCountUpTo(mistakes, timeMode === 'streak' ? 1 : VISION_MAX_COUNT) &&
    isCountUpTo(durationMs, VISION_MAX_DURATION_MS) &&
    // Only finished time trials are saved, so they last exactly their limit.
    (timeMode !== 'time' || VISION_TIME_LIMITS_MS.includes(durationMs as number)) &&
    Array.isArray(missedSquares) &&
    missedSquares.every(
      (m) =>
        typeof m === 'object' &&
        m !== null &&
        isSquare(m.square) &&
        (side === 'both' ? m.color === 'white' || m.color === 'black' : m.color === side),
    ) &&
    // At most one per miss; a game mode's click miss is a move, not a square.
    missedSquares.length <=
      (missesAreSquares(mode as VisionRunInput['mode'], answer as VisionRunInput['answer'])
        ? Math.min(mistakes as number, VISION_MAX_MISSED_SQUARES)
        : 0)
  )
}

/** A finished /symbols run: a set's full length or a streak, and a score its answers allow. */
export function isValidSymbolRun(v: unknown): v is SymbolRunInput {
  if (typeof v !== 'object' || v === null) return false
  const { mode, format, setSize, score, answered, correct, answers } = v as Record<string, unknown>
  if (
    !SYMBOL_MODES.includes(mode as SymbolRunInput['mode']) ||
    !SYMBOL_FORMATS.includes(format as SymbolRunInput['format']) ||
    !isCountUpTo(answered, VISION_MAX_COUNT) ||
    !isCountUpTo(correct, answered as number) ||
    !isCountUpTo(score, (answered as number) * SYMBOL_POINTS.exact)
  ) {
    return false
  }
  if (format === 'set' ? !SYMBOL_SET_SIZES.includes(setSize as number) : setSize !== null) {
    return false
  }
  if (format === 'set' && answered !== setSize) return false
  // Only an eval answer one band off scores without counting as correct.
  const exactPoints = (correct as number) * SYMBOL_POINTS.exact
  if (mode === 'eval' ? (score as number) < exactPoints : score !== exactPoints) return false

  const choices = symbolAnswersFor(mode as SymbolRunInput['mode'])
  const isChoice = (a: unknown) => choices.includes(a as SymbolAnswer)
  if (
    !Array.isArray(answers) ||
    answers.length !== Math.min(answered as number, SYMBOL_MAX_ANSWERS) ||
    !answers.every(
      (a) => typeof a === 'object' && a !== null && isChoice(a.asked) && isChoice(a.given),
    )
  ) {
    return false
  }
  // Past the cap the totals cover answers that weren't sent.
  if (answers.length < (answered as number)) return true
  const grades = (answers as SymbolRunInput['answers']).map((a) =>
    gradeSymbolAnswer(mode as SymbolRunInput['mode'], a.asked, a.given),
  )
  return (
    grades.filter((g) => g === 'exact').length === correct &&
    grades.reduce((sum, g) => sum + SYMBOL_POINTS[g], 0) === score
  )
}
