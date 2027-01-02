import { getLocale } from './i18n/locale'
import type { Locale } from './i18n/locale'
import type {
  Game,
  GameAccuracy,
  MyResult,
  OpeningFamily,
  OpeningLine,
  OpeningStats,
} from './types'

/** Display label for games with no ECO code. */
export function unknownOpeningLabel(locale: Locale = getLocale()): string {
  return locale === 'es' ? 'Apertura desconocida' : 'Unknown opening'
}

interface ScoreAcc {
  games: number
  wins: number
  draws: number
  losses: number
}

function emptyScore(): ScoreAcc {
  return { games: 0, wins: 0, draws: 0, losses: 0 }
}

function addResult(acc: ScoreAcc, result: MyResult): void {
  acc.games++
  if (result === 'win') acc.wins++
  else if (result === 'draw') acc.draws++
  else acc.losses++
}

function score(acc: ScoreAcc): number {
  return acc.games === 0 ? 0 : (acc.wins + acc.draws * 0.5) / acc.games
}

/** The part of an eco name before the move list, e.g. "Sicilian Defense". */
export function ecoFamilyLabel(ecoName: string): string {
  return ecoName.split(':')[0].trim()
}

/**
 * One family label per ECO code: the most common `ecoFamilyLabel()` among `games` with that code.
 * Chess.com and Lichess name the same opening differently ("Closed Sicilian Defense Grand Prix
 * Attack" vs "Sicilian Defense: Closed Variation…"), so labelling by code keeps them one group.
 */
export function openingFamilyLabels(games: Game[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>()
  for (const game of games) {
    if (!game.ecoCode || !game.ecoName) continue
    const label = ecoFamilyLabel(game.ecoName)
    const byLabel = counts.get(game.ecoCode) ?? new Map<string, number>()
    byLabel.set(label, (byLabel.get(label) ?? 0) + 1)
    counts.set(game.ecoCode, byLabel)
  }
  const labels = new Map<string, string>()
  for (const [code, byLabel] of counts) {
    const [best] = [...byLabel].reduce((a, b) => (b[1] > a[1] ? b : a))
    labels.set(code, best)
  }
  return labels
}

/** A game's family label: its ECO code's in `labels`, else its own name's. */
export function openingFamilyLabel(
  game: Game,
  labels: Map<string, string>,
  locale: Locale = getLocale(),
): string {
  const byCode = game.ecoCode ? labels.get(game.ecoCode) : undefined
  return byCode ?? (game.ecoName ? ecoFamilyLabel(game.ecoName) : unknownOpeningLabel(locale))
}

/** Results, per-color scores, mean accuracy and mean opening eval shared by a family and each of its lines. */
interface StatsAcc {
  /** Coach games included, unlike the rest. */
  games: number
  overall: ScoreAcc
  white: ScoreAcc
  black: ScoreAcc
  accuracySum: number
  analyzedGames: number
  openingEvalSum: number
  openingEvalGames: number
}

function emptyStats(): StatsAcc {
  return {
    games: 0,
    overall: emptyScore(),
    white: emptyScore(),
    black: emptyScore(),
    accuracySum: 0,
    analyzedGames: 0,
    openingEvalSum: 0,
    openingEvalGames: 0,
  }
}

function addGame(
  stats: StatsAcc,
  game: Game,
  accuracy: number | undefined,
  openingEval: number | undefined,
): void {
  stats.games++
  // Mostly wins with help along the way: they'd drown out the other games.
  if (game.timeClass === 'coach') return
  addResult(stats.overall, game.myResult)
  addResult(game.myColor === 'white' ? stats.white : stats.black, game.myResult)
  if (accuracy !== undefined) {
    stats.accuracySum += accuracy
    stats.analyzedGames++
  }
  if (openingEval !== undefined) {
    stats.openingEvalSum += openingEval
    stats.openingEvalGames++
  }
}

function openingStats(stats: StatsAcc): OpeningStats {
  return {
    games: stats.games,
    wins: stats.overall.wins,
    draws: stats.overall.draws,
    losses: stats.overall.losses,
    whiteGames: stats.white.games,
    whiteScore: score(stats.white),
    blackGames: stats.black.games,
    blackScore: score(stats.black),
    analyzedGames: stats.analyzedGames,
    avgAccuracy: stats.analyzedGames > 0 ? stats.accuracySum / stats.analyzedGames : null,
    openingEvalGames: stats.openingEvalGames,
    avgOpeningEvalCp:
      stats.openingEvalGames > 0 ? stats.openingEvalSum / stats.openingEvalGames : null,
  }
}

/** Most plies shown to tell apart two families with the same label. */
const MAX_SHARED_PLIES = 6

/**
 * The opening moves most games in `games` start with, up to `MAX_SHARED_PLIES`. A majority rather
 * than all, since a transposition (1.e4 Nc6 2.Nf3 e5) gets the same ECO code.
 */
function sharedFirstMoves(games: Game[]): string[] {
  const shared: string[] = []
  let matching = games
  while (shared.length < MAX_SHARED_PLIES) {
    const counts = new Map<string, number>()
    for (const game of matching) {
      const move = game.movesSan?.[shared.length]
      if (move) counts.set(move, (counts.get(move) ?? 0) + 1)
    }
    const [best] = [...counts].sort((x, y) => y[1] - x[1])
    if (!best || best[1] * 2 <= games.length) break
    shared.push(best[0])
    matching = matching.filter((game) => game.movesSan?.[shared.length - 1] === best[0])
  }
  return shared
}

/**
 * Groups games by 3-char ECO family, with named lines nested underneath. Each family and line also
 * averages the own-side accuracy of its games in `accuracyByGameId` (the analyzed ones), and the
 * evals after move 12 in `openingEvalByGameId` (those that got there).
 */
export function buildOpeningFamilies(
  games: Game[],
  accuracyByGameId: Record<string, GameAccuracy> = {},
  openingEvalByGameId: Record<string, number> = {},
  locale: Locale = getLocale(),
): OpeningFamily[] {
  const families = new Map<
    string,
    {
      stats: StatsAcc
      games: Game[]
      labelCounts: Map<string, number>
      lines: Map<string, { ecoUrl: string | null; stats: StatsAcc }>
    }
  >()

  for (const game of games) {
    const code = game.ecoCode ?? 'Unknown'
    if (!families.has(code)) {
      families.set(code, {
        stats: emptyStats(),
        games: [],
        labelCounts: new Map(),
        lines: new Map(),
      })
    }
    const family = families.get(code)!
    const accuracy = accuracyByGameId[game.id]?.accuracy
    const openingEval = openingEvalByGameId[game.id]
    addGame(family.stats, game, accuracy, openingEval)
    family.games.push(game)

    const label = game.ecoName ? ecoFamilyLabel(game.ecoName) : unknownOpeningLabel(locale)
    family.labelCounts.set(label, (family.labelCounts.get(label) ?? 0) + 1)

    const lineKey = game.ecoName ?? unknownOpeningLabel(locale)
    if (!family.lines.has(lineKey)) {
      family.lines.set(lineKey, { ecoUrl: game.ecoUrl, stats: emptyStats() })
    }
    addGame(family.lines.get(lineKey)!.stats, game, accuracy, openingEval)
  }

  const result: OpeningFamily[] = []
  const membersOf = new Map<OpeningFamily, Game[]>()
  for (const [ecoCode, family] of families) {
    let bestLabel = unknownOpeningLabel(locale)
    let bestCount = -1
    for (const [label, count] of family.labelCounts) {
      if (count > bestCount) {
        bestLabel = label
        bestCount = count
      }
    }

    const lines: OpeningLine[] = Array.from(family.lines.entries())
      .map(([ecoName, { ecoUrl, stats }]) => ({ ecoName, ecoUrl, ...openingStats(stats) }))
      .sort((a, b) => b.games - a.games)

    const entry: OpeningFamily = {
      ecoCode: ecoCode === 'Unknown' ? null : ecoCode,
      label: bestLabel,
      firstMoves: null,
      ...openingStats(family.stats),
      lines,
    }
    result.push(entry)
    membersOf.set(entry, family.games)
  }

  const labelCounts = new Map<string, number>()
  for (const family of result) {
    labelCounts.set(family.label, (labelCounts.get(family.label) ?? 0) + 1)
  }
  for (const family of result) {
    if (labelCounts.get(family.label)! < 2) continue
    const moves = sharedFirstMoves(membersOf.get(family)!)
    family.firstMoves = moves.length > 0 ? moves : null
  }

  return result.sort((a, b) => b.games - a.games)
}
