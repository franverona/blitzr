import { findBlunders, moveWinDrop, whiteToMove } from './analysis'
import { classifyMoveQuality, summarizeMoveQuality } from './moveQuality'
export { whiteToMove }
import { addDays, formatDate, localDay, startOfDay } from './dates'
import { getStrings } from './i18n/strings'
import { moveBetween } from './legalMoves'
import { buildPositions } from './positions'
import { diffGameAgainstRepertoire } from './repertoire'
import { detectBlunderReason } from './tactics'
import type {
  DrillCard,
  DrillPrompt,
  DrillRecall,
  DrillReview,
  DrillSourceType,
  Game,
  GameAnalysis,
  MistakeTier,
  PositionEval,
  RepertoireColor,
  RepertoireNode,
} from './types'

export interface DrillCandidate {
  gameId: string
  sourceType: DrillSourceType
  ply: number
}

/**
 * Each game's first deviation from the repertoire, one card per position: games that
 * left the tree at the same point share a prompt, so only one gets the card. A game
 * that already has the card keeps it (an older game pasted later would otherwise reset
 * its schedule); otherwise the oldest wins.
 */
export function findDeviationCandidates(
  games: Game[],
  repertoireByColor: Map<RepertoireColor, RepertoireNode[]>,
  existingCards: DrillCard[] = [],
): DrillCandidate[] {
  const hasCard = new Set(
    existingCards.filter((c) => c.sourceType === 'deviation').map((c) => `${c.gameId}:${c.ply}`),
  )
  const owns = (c: { game: Game; ply: number }) => hasCard.has(`${c.game.id}:${c.ply}`)
  const better = (a: { game: Game; ply: number }, b: { game: Game; ply: number }) =>
    owns(a) !== owns(b)
      ? owns(a)
      : a.game.endTime !== b.game.endTime
        ? a.game.endTime < b.game.endTime
        : a.game.id < b.game.id
  const byPosition = new Map<string, { game: Game; ply: number }>()
  for (const game of games) {
    if (!game.movesSan) continue
    const nodes = repertoireByColor.get(game.myColor) ?? []
    if (nodes.length === 0) continue
    const { deviationPly } = diffGameAgainstRepertoire(game.movesSan, game.myColor, nodes)
    if (deviationPly === null) continue
    const key = `${game.myColor}:${game.movesSan.slice(0, deviationPly - 1).join(' ')}`
    const candidate = { game, ply: deviationPly }
    const kept = byPosition.get(key)
    if (!kept || better(candidate, kept)) byPosition.set(key, candidate)
  }
  return [...byPosition.values()].map(({ game, ply }) => ({
    gameId: game.id,
    sourceType: 'deviation',
    ply,
  }))
}

/**
 * Drops plies with no engine move to ask for, and those missing the same best move as the
 * previous own ply (a piece left en prise for several moves): only the first miss stays.
 */
function firstMisses(plies: number[], evals: PositionEval[]): number[] {
  const kept: number[] = []
  let previous: { ply: number; bestSan: string } | null = null
  for (const ply of plies) {
    const bestSan = evals[ply - 1]?.bestMove?.san
    if (!bestSan) continue
    const repeat = previous?.ply === ply - 2 && previous.bestSan === bestSan
    previous = { ply, bestSan }
    if (!repeat) kept.push(ply)
  }
  return kept
}

/** Blunders on the user's own plies only, one card per `firstMisses()`. */
export function findBlunderCandidates(
  games: Game[],
  analysesByGameId: Map<string, GameAnalysis>,
): DrillCandidate[] {
  const candidates: DrillCandidate[] = []
  for (const game of games) {
    if (!game.movesSan) continue
    const analysis = analysesByGameId.get(game.id)
    if (!analysis) continue
    const mine = findBlunders(analysis.evals, game.movesSan, game.initialFen)
      .map((b) => b.ply)
      .filter((ply) => whiteToMove(ply, game.initialFen) === (game.myColor === 'white'))
    for (const ply of firstMisses(mine, analysis.evals)) {
      candidates.push({ gameId: game.id, sourceType: 'blunder', ply })
    }
  }
  return candidates
}

/**
 * The user's replies to an opponent's blunder that weren't near-best (`isNearBestMove()`), so the
 * mistake went unpunished. A reply that was itself a blunder is left to its blunder card.
 */
export function findPunishCandidates(
  games: Game[],
  analysesByGameId: Map<string, GameAnalysis>,
): DrillCandidate[] {
  const candidates: DrillCandidate[] = []
  for (const game of games) {
    if (!game.movesSan) continue
    const analysis = analysesByGameId.get(game.id)
    if (!analysis) continue
    const blunders = findBlunders(analysis.evals, game.movesSan, game.initialFen)
    const blunderPlies = new Set(blunders.map((b) => b.ply))
    for (const blunder of blunders) {
      const theirs = whiteToMove(blunder.ply, game.initialFen) !== (game.myColor === 'white')
      const reply = blunder.ply + 1
      if (!theirs || reply > game.movesSan.length || blunderPlies.has(reply)) continue
      const evalBefore = analysis.evals[reply - 1]
      if (!evalBefore?.bestMove) continue
      const evalAfter = analysis.evals[reply]
      if (evalAfter && isNearBestMove(game.myColor === 'white', evalBefore, evalAfter)) continue
      candidates.push({ gameId: game.id, sourceType: 'punish', ply: reply })
    }
  }
  return candidates
}

/** Longest forced mate a missed-mate card asks for. */
export const MISSED_MATE_MAX_MOVES = 3

/** Whether `evaluation` (White's perspective) is a forced mate for the side that just moved. */
export function keepsForcedMate(whiteMoved: boolean, evaluation: PositionEval): boolean {
  return evaluation.mate !== null && evaluation.mate > 0 === whiteMoved
}

/**
 * The user's own moves that let a forced mate in `MISSED_MATE_MAX_MOVES` or fewer go. The win-%
 * curve saturates (any mate is 99%), so a move from M2 into +8 isn't a blunder and passes as a
 * punishment. Plies that already have a blunder or punish card are left to it.
 */
export function findMissedMateCandidates(
  games: Game[],
  analysesByGameId: Map<string, GameAnalysis>,
): DrillCandidate[] {
  const candidates: DrillCandidate[] = []
  for (const game of games) {
    if (!game.movesSan) continue
    const analysis = analysesByGameId.get(game.id)
    if (!analysis) continue
    const covered = new Set([
      ...findBlunders(analysis.evals, game.movesSan, game.initialFen).map((b) => b.ply),
      ...findPunishCandidates([game], analysesByGameId).map((c) => c.ply),
    ])
    const white = game.myColor === 'white'
    for (let ply = 1; ply <= game.movesSan.length; ply++) {
      if (whiteToMove(ply, game.initialFen) !== white || covered.has(ply)) continue
      const evalBefore = analysis.evals[ply - 1]
      const evalAfter = analysis.evals[ply]
      if (!evalBefore?.bestMove || !evalAfter || !keepsForcedMate(white, evalBefore)) continue
      if (Math.abs(evalBefore.mate!) > MISSED_MATE_MAX_MOVES) continue
      if (keepsForcedMate(white, evalAfter)) continue
      candidates.push({ gameId: game.id, sourceType: 'mate', ply })
    }
  }
  return candidates
}

type PromptPosition = Omit<
  DrillPrompt,
  'sourceType' | 'correctMoves' | 'evalBefore' | 'opponentMistake' | 'mistake'
>

function promptPosition(game: Game, positions: string[], ply: number): PromptPosition {
  const opponent = game.myColor === 'white' ? game.blackUsername : game.whiteUsername
  const fen = positions[ply - 1]
  return {
    gameId: game.id,
    ply,
    fen,
    color: game.myColor,
    lastMove: moveBetween(positions[ply - 2], fen),
    gameLabel: getStrings().common.vsOpponent(opponent, formatDate(game.endTime)),
    opponentUsername: opponent,
    opponentAvatarUrl: null,
    ...(game.note && { gameNote: game.note }),
  }
}

/**
 * Re-derives a stored card's FEN and accepted moves from source data.
 * Returns null if the card no longer matches its source, so it gets pruned.
 */
export function buildDrillPrompt(
  card: Pick<DrillCard, 'gameId' | 'sourceType' | 'ply'>,
  game: Game,
  repertoireByColor: Map<RepertoireColor, RepertoireNode[]>,
  analysesByGameId: Map<string, GameAnalysis>,
): DrillPrompt | null {
  if (!game.movesSan) return null
  const positions = buildPositions(game.initialFen, game.movesSan.slice(0, card.ply - 1))
  const fen = positions[card.ply - 1]
  if (!fen) return null

  const color = game.myColor
  const position = promptPosition(game, positions, card.ply)

  if (card.sourceType === 'deviation') {
    const nodes = repertoireByColor.get(color) ?? []
    const diff = diffGameAgainstRepertoire(game.movesSan, color, nodes)
    if (diff.deviationPly !== card.ply || !diff.expectedMoves) return null
    return {
      ...position,
      sourceType: 'deviation',
      correctMoves: diff.expectedMoves,
      evalBefore: null,
    }
  }

  const analysis = analysesByGameId.get(game.id)
  const findCandidates =
    card.sourceType === 'punish'
      ? findPunishCandidates
      : card.sourceType === 'mate'
        ? findMissedMateCandidates
        : null
  const evalBefore = findCandidates
    ? findCandidates([game], analysesByGameId).some((c) => c.ply === card.ply)
      ? analysis?.evals[card.ply - 1]
      : undefined
    : analysis
      ? findBlunders(analysis.evals, game.movesSan, game.initialFen).find((b) => b.ply === card.ply)
          ?.evalBefore
      : undefined
  const bestMove = evalBefore?.bestMove
  if (!evalBefore || !bestMove) return null
  // The opponent's blunder is the ply before the card's, from the position before that.
  const beforeBlunder = positions[card.ply - 2]
  return {
    ...position,
    sourceType: card.sourceType,
    correctMoves: [bestMove.san],
    evalBefore,
    ...(card.sourceType === 'punish' && {
      opponentMistake: beforeBlunder
        ? detectBlunderReason(beforeBlunder, fen, color === 'white' ? 'black' : 'white')
        : null,
    }),
  }
}

/**
 * The user's own `?` and `??` plies in one game to try again, in game order, one per
 * `firstMisses()`. A mistake can also be the engine's own choice (its evals wobble between
 * plies); there's no better move to find there.
 */
export function findRetryPlies(
  game: Pick<Game, 'initialFen' | 'myColor'> & { movesSan: string[] },
  evals: PositionEval[],
): { ply: number; tier: MistakeTier }[] {
  const { mistake, blunder } = summarizeMoveQuality(evals, game.movesSan, game.initialFen)[
    game.myColor
  ].plies
  const blunders = new Set(blunder)
  const plies = [...mistake, ...blunder]
    .filter((ply) => evals[ply - 1].bestMove?.san !== game.movesSan[ply - 1])
    .sort((a, b) => a - b)
  return firstMisses(plies, evals).map((ply) => ({
    ply,
    tier: blunders.has(ply) ? 'blunder' : 'mistake',
  }))
}

/** `/drill?game=`: prompts for `findRetryPlies()`, graded like blunder cards but never stored. */
export function buildRetryPrompts(
  game: Game & { movesSan: string[] },
  evals: PositionEval[],
): DrillPrompt[] {
  const retries = findRetryPlies(game, evals)
  if (retries.length === 0) return []
  const positions = buildPositions(game.initialFen, game.movesSan)
  return retries.map(({ ply, tier }) => ({
    ...promptPosition(game, positions, ply),
    sourceType: 'blunder',
    correctMoves: [evals[ply - 1].bestMove!.san],
    evalBefore: evals[ply - 1],
    mistake: { san: game.movesSan[ply - 1], tier },
  }))
}

/** Whether a move other than the engine's still passes a blunder card: it must
 *  rate "good" or better, not merely avoid being a blunder. */
export function isNearBestMove(
  whiteMoved: boolean,
  evalBefore: PositionEval,
  evalAfter: PositionEval,
): boolean {
  const tier = classifyMoveQuality(moveWinDrop(evalBefore, evalAfter, whiteMoved))
  return tier === 'best' || tier === 'excellent' || tier === 'good'
}

const NEW_CARD_EASE_FACTOR = 2.5
const MIN_EASE_FACTOR = 1.3

/** Cards per drill session, picked in settings. */
export const SESSION_SIZES = [10, 15, 25] as const
export type SessionSize = (typeof SESSION_SIZES)[number]
export const DEFAULT_SESSION_SIZE: SessionSize = 15

export function getSessionSize(raw: string | undefined): SessionSize {
  const n = Number(raw)
  return SESSION_SIZES.find((size) => size === n) ?? DEFAULT_SESSION_SIZE
}

/** The `max` most-overdue cards. ISO `dueAt` strings sort chronologically. */
export function selectSessionCards(
  dueCards: DrillCard[],
  max: number = DEFAULT_SESSION_SIZE,
): DrillCard[] {
  return [...dueCards].sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, max)
}

function cardKey(c: DrillCandidate): string {
  return `${c.gameId}:${c.sourceType}:${c.ply}`
}

/** Matches stored cards to today's candidates: cards whose ply no longer
 *  qualifies are stale, unseen candidates are added with a fresh schedule. */
export function reconcileDrillDeck(
  existing: DrillCard[],
  candidates: DrillCandidate[],
  now: Date,
): { live: DrillCard[]; stale: DrillCard[]; added: DrillCard[] } {
  const candidateKeys = new Set(candidates.map(cardKey))
  const existingKeys = new Set(existing.map(cardKey))
  const added = candidates
    .filter((c) => !existingKeys.has(cardKey(c)))
    .map((c) => ({ ...c, ...newCardSchedule(now), createdAt: now.toISOString() }))
  return {
    live: [...existing.filter((c) => candidateKeys.has(cardKey(c))), ...added],
    stale: existing.filter((c) => !candidateKeys.has(cardKey(c))),
    added,
  }
}

/** Cards that pass the /drill filters. `openingOf` returns undefined for a card whose game is
 *  gone, which fails an opening filter. */
function filterDrillCards(
  cards: DrillCard[],
  filters: { sourceType?: DrillSourceType; opening?: string } | undefined,
  openingOf: (gameId: string) => string | undefined,
): DrillCard[] {
  return cards.filter(
    (c) =>
      (!filters?.sourceType || c.sourceType === filters.sourceType) &&
      (!filters?.opening || openingOf(c.gameId) === filters.opening),
  )
}

/** Cards due by `now` that pass the /drill filters. */
export function dueDrillCards(
  cards: DrillCard[],
  now: Date,
  filters: { sourceType?: DrillSourceType; opening?: string } | undefined,
  openingOf: (gameId: string) => string | undefined,
): DrillCard[] {
  const nowIso = now.toISOString()
  return filterDrillCards(cards, filters, openingOf).filter((c) => c.dueAt <= nowIso)
}

export function newCardSchedule(
  now: Date,
): Pick<DrillCard, 'dueAt' | 'intervalDays' | 'easeFactor' | 'repetitions' | 'lastReviewedAt'> {
  return {
    dueAt: now.toISOString(),
    intervalDays: 0,
    easeFactor: NEW_CARD_EASE_FACTOR,
    repetitions: 0,
    lastReviewedAt: null,
  }
}

/** SM-2 with binary (correct/incorrect) grading. */
export function scheduleReview(
  current: { intervalDays: number; easeFactor: number; repetitions: number },
  correct: boolean,
  now: Date,
): Pick<DrillCard, 'dueAt' | 'intervalDays' | 'easeFactor' | 'repetitions' | 'lastReviewedAt'> {
  let { intervalDays, easeFactor, repetitions } = current

  if (correct) {
    repetitions += 1
    intervalDays =
      repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(intervalDays * easeFactor)
    easeFactor = Math.max(MIN_EASE_FACTOR, easeFactor + 0.1)
  } else {
    repetitions = 0
    intervalDays = 1
    easeFactor = Math.max(MIN_EASE_FACTOR, easeFactor - 0.2)
  }

  // Due from the start of that local day, so a card missed in the evening is in the
  // next morning's session ("tomorrow") rather than 24 hours later.
  const due = startOfDay(addDays(localDay(now), intervalDays))
  return {
    dueAt: new Date(due).toISOString(),
    intervalDays,
    easeFactor,
    repetitions,
    lastReviewedAt: now.toISOString(),
  }
}

export const RECALL_DAYS = 30
/** Fewer answers than this make a percentage mostly noise. */
export const RECALL_MIN_ANSWERS = 10

/** First local day of the recall window, which ends today. */
export function recallSince(now: Date): string {
  return addDays(localDay(now), 1 - RECALL_DAYS)
}

/**
 * Right answers per card type, among cards last answered on an earlier day: a first answer has
 * nothing to recall, and a same-day repeat ("Shuffle and restart") was just shown the move. Types
 * with fewer than `RECALL_MIN_ANSWERS` are left out.
 */
export function drillRecall(reviews: DrillReview[], now: Date): DrillRecall[] {
  const since = recallSince(now)
  const recalls = reviews.filter(
    (r) => r.day >= since && r.previousDay !== null && r.previousDay < r.day,
  )
  const types: DrillSourceType[] = ['deviation', 'blunder', 'punish', 'mate']
  return types
    .map((sourceType) => {
      const own = recalls.filter((r) => r.sourceType === sourceType)
      return { sourceType, correct: own.filter((r) => r.correct).length, total: own.length }
    })
    .filter((r) => r.total >= RECALL_MIN_ANSWERS)
}
