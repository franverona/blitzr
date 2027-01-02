import { startsFromStandardPosition } from './positions'
import type { CastlingBucket, CastlingGroup, Game } from './types'

export const CASTLED_EARLY_BY_MOVE = 10
/** Of the user's own moves. Shorter games are left out of every bucket, not just `never`. */
export const CASTLING_MIN_MOVES = 20
export const CASTLING_MIN_GAMES = 10

const BUCKETS: CastlingBucket[] = ['early', 'later', 'never']

/** When the user castled, or null for a game that can't say. */
function castlingBucket(game: Game): CastlingBucket | null {
  if (!game.movesSan || !startsFromStandardPosition(game)) return null
  const parity = game.myColor === 'white' ? 0 : 1
  const mine = game.movesSan.filter((_, i) => i % 2 === parity)
  if (mine.length < CASTLING_MIN_MOVES) return null
  const index = mine.findIndex((san) => /^O-O(-O)?[+#]?$/.test(san))
  return index === -1 ? 'never' : index < CASTLED_EARLY_BY_MOVE ? 'early' : 'later'
}

/**
 * The user's score by when they castled. Coach games are their own group: they're mostly wins, so
 * many of them would hide the pattern in the rest. A group needs two buckets with enough games.
 */
export function buildCastlingStats(games: Game[]): CastlingGroup[] {
  const tally = () => ({
    early: { games: 0, points: 0 },
    later: { games: 0, points: 0 },
    never: { games: 0, points: 0 },
  })
  const groups = { other: tally(), coach: tally() }
  for (const game of games) {
    const key = castlingBucket(game)
    if (!key) continue
    const bucket = groups[game.timeClass === 'coach' ? 'coach' : 'other'][key]
    bucket.games++
    bucket.points += game.myResult === 'win' ? 1 : game.myResult === 'draw' ? 0.5 : 0
  }
  return (['other', 'coach'] as const)
    .map((key) => ({
      key,
      buckets: BUCKETS.map((bucket) => {
        const { games, points } = groups[key][bucket]
        return { key: bucket, games, score: games < CASTLING_MIN_GAMES ? null : points / games }
      }).filter((bucket) => bucket.games > 0),
    }))
    .filter(({ buckets }) => buckets.filter((b) => b.score !== null).length > 1)
}
