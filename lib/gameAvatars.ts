import { fetchBotAvatar, fetchPlayerAvatar } from './chesscom/client'
import { isBareBotNameEvent, parsePgnHeaders } from './chesscom/normalize'
import { pgnSite } from './manualGame'
import type { Game, MyColor } from './types'

/** Whose Chess.com avatar to show for `color`'s player, or null for the letter badge. */
export function avatarAccount(
  game: Game,
  color: MyColor,
): { username: string; bot: boolean } | null {
  const opponent = color !== game.myColor
  // The bot in a practice game ("Stockfish 1600") has no Chess.com account to fetch.
  if (game.practiceOf && opponent) return null
  // Lichess has no profile pictures. Nor does a game pasted from elsewhere (no chess.com Site or
  // Link header): its names would match strangers'.
  if (game.site !== 'chesscom') return null
  if (game.archiveYm === 'manual' && pgnSite(game.pgn) !== 'chesscom') return null
  const username = color === 'white' ? game.whiteUsername : game.blackUsername
  // "Play vs Bot" opponents have a bare display name, not a real account.
  const bot = opponent && isBareBotNameEvent(parsePgnHeaders(game.pgn).Event)
  return { username, bot }
}

export type AvatarAccount = NonNullable<ReturnType<typeof avatarAccount>>

export function fetchAccountAvatar({ username, bot }: AvatarAccount): Promise<string | null> {
  return bot ? fetchBotAvatar(username) : fetchPlayerAvatar(username)
}

export async function fetchGameAvatar(game: Game, color: MyColor): Promise<string | null> {
  const account = avatarAccount(game, color)
  return account ? fetchAccountAvatar(account) : null
}
