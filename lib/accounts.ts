import { fetchPlayer } from './chesscom/client'
import { fetchLichessUsername } from './lichess/client'
import type { GameSite } from './types'
import { isValidUsername } from './validate'

export type AccountLookup =
  | { ok: true; username: string; playerId: number | null }
  | { ok: false; reason: 'invalid' | 'notFound' | 'network' }

/**
 * Checks that `name` is an account on `site` before it's saved, so a typo can't start a sync that
 * fails every month. Returns the site's own casing, and Chess.com's player id.
 */
export async function lookupAccount(site: GameSite, name: string): Promise<AccountLookup> {
  const trimmed = name.trim()
  if (!isValidUsername(site, trimmed)) return { ok: false, reason: 'invalid' }
  try {
    if (site === 'chesscom') {
      const player = await fetchPlayer(trimmed)
      return player
        ? { ok: true, username: player.username, playerId: player.playerId }
        : { ok: false, reason: 'notFound' }
    }
    const username = await fetchLichessUsername(trimmed)
    return username ? { ok: true, username, playerId: null } : { ok: false, reason: 'notFound' }
  } catch (err) {
    console.error(err)
    return { ok: false, reason: 'network' }
  }
}
