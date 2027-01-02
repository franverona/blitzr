import type { PieceSymbol } from 'chess.js'
import { findBlunders } from './analysis'
import { detectBlunderLoss } from './blunderLoss'
import {
  clockIncrementSeconds,
  clockShareBeforePly,
  initialClockSeconds,
  plyClocks,
  thinkSecondsForPly,
} from './clock'
import { formatDate } from './dates'
import { getStrings } from './i18n/strings'
import { isNearBestMove, whiteToMove } from './drill'
import { getLocale } from './i18n/locale'
import type { Locale } from './i18n/locale'
import { gamePhase, type GamePhase } from './material'
import { openingFamilyLabel, openingFamilyLabels } from './openings'
import { buildPositions } from './positions'
import { describeMove, pieceName, splitSanPiece } from './san'
import { detectBlunderReason } from './tactics'
import type {
  BlunderGroupStat,
  BlunderLoss,
  BlunderRateStat,
  BlunderReason,
  BlunderStats,
  Game,
  GameAnalysis,
  WorstBlunder,
} from './types'

const WORST_LIST_SIZE = 10

/** What a blunder's reason, phase and worst-list entry need, found by replaying its game. */
interface BlunderFacts {
  fenBefore: string
  fenAfter: string
  reason: BlunderReason | null
  phase: GamePhase
  /** Filled in only for the worst list's blunders: it replays two engine lines. */
  loss?: BlunderLoss | null
}

/**
 * Per game, its blunders' facts, valid while `key` (analysis, color, move count) matches: replaying
 * every game is most of /blunders' CPU. One entry per game, so it's bounded by the game count.
 */
export type BlunderFactsMemo = Map<string, { key: string; facts: Map<number, BlunderFacts> }>

function gameBlunderFacts(
  game: Game,
  movesSan: string[],
  analysis: GameAnalysis,
  plies: number[],
  memo: BlunderFactsMemo | undefined,
): Map<number, BlunderFacts> {
  const key = `${analysis.analyzedAt}|${game.myColor}|${movesSan.length}`
  const cached = memo?.get(game.id)
  if (cached?.key === key) return cached.facts
  const positions = buildPositions(game.initialFen, movesSan.slice(0, Math.max(...plies)))
  const facts = new Map(
    plies.map((ply) => {
      const fenBefore = positions[ply - 1]
      const fenAfter = positions[ply]
      return [
        ply,
        {
          fenBefore,
          fenAfter,
          reason: detectBlunderReason(fenBefore, fenAfter, game.myColor),
          phase: gamePhase(fenBefore),
        },
      ]
    }),
  )
  memo?.set(game.id, { key, facts })
  return facts
}

/** Descriptions are only computed for the entries that make the worst list. */
type BlunderCandidate = Omit<WorstBlunder, 'moveDescription' | 'reason' | 'loss' | 'fenBefore'>

interface GroupAcc {
  label: string
  count: number
  // Mate swings use a ±100,000 sentinel, so they're excluded from the average.
  swingSum: number
  swingCount: number
}

function accumulate(
  groups: Map<string, GroupAcc>,
  key: string,
  label: string,
  swingCp: number,
  isMateSwing: boolean,
) {
  const existing = groups.get(key) ?? { label, count: 0, swingSum: 0, swingCount: 0 }
  existing.count++
  if (!isMateSwing) {
    existing.swingSum += swingCp
    existing.swingCount++
  }
  groups.set(key, existing)
}

function toGroupStats(groups: Map<string, GroupAcc>): BlunderGroupStat[] {
  return Array.from(groups.entries())
    .map(([key, { label, count, swingSum, swingCount }]) => ({
      key,
      label,
      count,
      avgSwingCp: swingCount > 0 ? swingSum / swingCount : null,
    }))
    .sort((a, b) => b.count - a.count)
}

function pieceKey(moveSan: string, locale: Locale): { key: string; label: string } {
  if (moveSan.startsWith('O-O'))
    return { key: 'castle', label: locale === 'es' ? 'Enroque' : 'Castle' }
  const { piece } = splitSanPiece(moveSan)
  if (!piece) return { key: 'pawn', label: pieceName('p', locale) }
  return { key: piece, label: pieceName(piece.toLowerCase() as PieceSymbol, locale) }
}

const REASON_LABELS: Record<Locale, Record<BlunderReason['kind'] | 'none', string>> = {
  en: {
    'hanging-piece': 'Hanging piece',
    fork: 'Fork',
    pin: 'Pin',
    skewer: 'Skewer',
    none: 'No simple pattern',
  },
  es: {
    'hanging-piece': 'Pieza colgada',
    fork: 'Horquilla',
    pin: 'Clavada',
    skewer: 'Enfilada',
    none: 'Sin patrón simple',
  },
}
const PHASE_LABELS: Record<Locale, Record<GamePhase, string>> = {
  en: { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' },
  es: { opening: 'Apertura', middlegame: 'Medio juego', endgame: 'Final' },
}
const PHASE_ORDER: GamePhase[] = ['opening', 'middlegame', 'endgame']

type ClockBucket = 'plenty' | 'some' | 'short'
const CLOCK_ORDER: ClockBucket[] = ['plenty', 'some', 'short']
const CLOCK_LABELS: Record<Locale, Record<ClockBucket, string>> = {
  en: { plenty: 'Over half your time', some: 'A fifth to half', short: 'Under a fifth' },
  es: {
    plenty: 'Más de la mitad del tiempo',
    some: 'De un quinto a la mitad',
    short: 'Menos de un quinto',
  },
}

function clockBucket(share: number): ClockBucket {
  return share > 0.5 ? 'plenty' : share >= 0.2 ? 'some' : 'short'
}

type ThinkBucket = 'hasty' | 'normal' | 'long'
const THINK_ORDER: ThinkBucket[] = ['hasty', 'normal', 'long']
const THINK_LABELS: Record<Locale, Record<ThinkBucket, string>> = {
  en: { hasty: 'Under 5 seconds', normal: '5 to 30 seconds', long: 'Over 30 seconds' },
  es: { hasty: 'Menos de 5 segundos', normal: 'De 5 a 30 segundos', long: 'Más de 30 segundos' },
}

// Hasty blunders want slowing down; long-think ones, calculating better.
function thinkBucket(seconds: number): ThinkBucket {
  return seconds < 5 ? 'hasty' : seconds <= 30 ? 'normal' : 'long'
}

/**
 * Cross-game aggregate of the user's own blunders over analyzed games. The
 * caller merges in `trend`.
 */
export function buildBlunderStats(
  games: Game[],
  analysesByGameId: Map<string, GameAnalysis>,
  locale: Locale = getLocale(),
  /** `openingFamilyLabels()` of every game, so a date range can't rename an opening. */
  familyLabels: Map<string, string> = openingFamilyLabels(games),
  /** Kept across calls by the caller; without it every game is replayed. */
  memo?: BlunderFactsMemo,
): Omit<BlunderStats, 'trend' | 'thrownWins' | 'castling'> {
  const byOpening = new Map<string, GroupAcc>()
  const byPiece = new Map<string, GroupAcc>()
  const byReason = new Map<string, GroupAcc>()
  const byPhase = new Map<string, GroupAcc>()
  const byClock = new Map<string, GroupAcc>()
  const byThinkTime = new Map<string, GroupAcc>()
  // Per analyzed game, not raw counts: you rarely play as many games of each.
  const byColor = new Map<string, BlunderRateStat>()
  const byTimeClass = new Map<string, BlunderRateStat>()
  const rateFor = (rates: Map<string, BlunderRateStat>, key: string) => {
    let rate = rates.get(key)
    // `score` holds points until the end.
    if (!rate) rates.set(key, (rate = { key, games: 0, blunders: 0, played: 0, score: 0 }))
    return rate
  }
  const worst: BlunderCandidate[] = []
  let analyzedGames = 0
  let totalBlunders = 0
  const punish = { chances: 0, punished: 0 }
  const factsByGame = new Map<string, Map<number, BlunderFacts>>()

  for (const game of games) {
    const colorRate = rateFor(byColor, game.myColor)
    const timeClassRate = rateFor(byTimeClass, game.timeClass)
    const points = game.myResult === 'win' ? 1 : game.myResult === 'draw' ? 0.5 : 0
    for (const rate of [colorRate, timeClassRate]) {
      rate.played++
      rate.score += points
    }

    if (!game.movesSan) continue
    const analysis = analysesByGameId.get(game.id)
    if (!analysis) continue
    analyzedGames++
    colorRate.games++
    timeClassRate.games++

    const opponent = game.myColor === 'white' ? game.blackUsername : game.whiteUsername
    const gameLabel = getStrings().common.vsOpponent(opponent, formatDate(game.endTime))
    const blunders = findBlunders(analysis.evals, game.movesSan, game.initialFen)
    const isMine = (ply: number) => whiteToMove(ply, game.initialFen) === (game.myColor === 'white')
    const myPlies = blunders.filter((b) => isMine(b.ply)).map((b) => b.ply)
    const facts =
      myPlies.length > 0
        ? gameBlunderFacts(game, game.movesSan, analysis, myPlies, memo)
        : new Map<number, BlunderFacts>()
    factsByGame.set(game.id, facts)
    const initialClock = initialClockSeconds(game.timeControl)
    const clocks = initialClock ? plyClocks(game.pgn, game.movesSan.length) : null
    const increment = clockIncrementSeconds(game.timeControl)

    for (const blunder of blunders) {
      if (!isMine(blunder.ply)) {
        // Same bar as a punish card (findPunishCandidates()); a blunder that ended the game had no reply.
        const replyEval = analysis.evals[blunder.ply + 1]
        if (blunder.ply < game.movesSan.length && replyEval) {
          punish.chances++
          if (isNearBestMove(game.myColor === 'white', blunder.evalAfter, replyEval))
            punish.punished++
        }
        continue
      }
      totalBlunders++
      colorRate.blunders++
      timeClassRate.blunders++

      const isMateSwing = blunder.evalBefore.mate !== null || blunder.evalAfter.mate !== null

      // By name, not ECO code: one family spans several codes, and /drill?opening= (linked
      // from Today's weak spot) filters by this same label. Named per code, so sites agree.
      const ecoLabel = openingFamilyLabel(game, familyLabels, locale)
      accumulate(byOpening, ecoLabel, ecoLabel, blunder.swingCp, isMateSwing)

      const { key, label } = pieceKey(blunder.moveSan, locale)
      accumulate(byPiece, key, label, blunder.swingCp, isMateSwing)

      const fact = facts.get(blunder.ply)!
      const reasonKind = fact.reason?.kind ?? 'none'
      const reasonLabel = REASON_LABELS[locale][reasonKind]
      accumulate(byReason, reasonKind, reasonLabel, blunder.swingCp, isMateSwing)
      const phase = fact.phase
      accumulate(byPhase, phase, PHASE_LABELS[locale][phase], blunder.swingCp, isMateSwing)
      if (clocks && initialClock) {
        const bucket = clockBucket(clockShareBeforePly(clocks, blunder.ply, initialClock))
        accumulate(byClock, bucket, CLOCK_LABELS[locale][bucket], blunder.swingCp, isMateSwing)
        const think = thinkBucket(thinkSecondsForPly(clocks, blunder.ply, initialClock, increment))
        accumulate(byThinkTime, think, THINK_LABELS[locale][think], blunder.swingCp, isMateSwing)
      }

      worst.push({
        gameId: game.id,
        gameLabel,
        initialFen: game.initialFen,
        myColor: game.myColor,
        ply: blunder.ply,
        moveSan: blunder.moveSan,
        swingCp: blunder.swingCp,
        winDrop: blunder.winDrop,
        evalBefore: blunder.evalBefore,
        evalAfter: blunder.evalAfter,
      })
    }
  }

  worst.sort((a, b) => b.winDrop - a.winDrop)

  const topWorst: WorstBlunder[] = worst.slice(0, WORST_LIST_SIZE).map((entry) => {
    // `worst` only holds the user's own moves, so each has its facts.
    const fact = factsByGame.get(entry.gameId)?.get(entry.ply)
    if (fact && fact.loss === undefined) {
      const { evalBefore, evalAfter, myColor } = entry
      fact.loss = detectBlunderLoss(fact.fenBefore, fact.fenAfter, evalBefore, evalAfter, myColor)
    }
    return {
      ...entry,
      moveDescription: fact ? describeMove(fact.fenBefore, entry.moveSan, locale) : entry.moveSan,
      reason: fact?.reason ?? null,
      loss: fact?.loss ?? null,
      fenBefore: fact ? fact.fenBefore : null,
    }
  })

  return {
    totalGames: games.length,
    analyzedGames,
    totalBlunders,
    punish,
    byOpening: toGroupStats(byOpening),
    byPiece: toGroupStats(byPiece),
    byReason: toGroupStats(byReason),
    // Game order, not count order: the point is where in the game they happen.
    byPhase: toGroupStats(byPhase).sort(
      (a, b) => PHASE_ORDER.indexOf(a.key as GamePhase) - PHASE_ORDER.indexOf(b.key as GamePhase),
    ),
    // Most time left first; only games whose PGN has a clock for every move.
    byClock: toGroupStats(byClock).sort(
      (a, b) =>
        CLOCK_ORDER.indexOf(a.key as ClockBucket) - CLOCK_ORDER.indexOf(b.key as ClockBucket),
    ),
    // Quickest first; the same games as `byClock`.
    byThinkTime: toGroupStats(byThinkTime).sort(
      (a, b) =>
        THINK_ORDER.indexOf(a.key as ThinkBucket) - THINK_ORDER.indexOf(b.key as ThinkBucket),
    ),
    byColor: (['white', 'black'] as const).flatMap((color) => {
      const rate = byColor.get(color)
      return rate ? [{ ...rate, score: rate.score / rate.played }] : []
    }),
    byTimeClass: [...byTimeClass.values()]
      .map((rate) => ({ ...rate, score: rate.score / rate.played }))
      .sort((a, b) => b.played - a.played),
    worst: topWorst,
  }
}
