import { cache } from 'react'
import { getRepository } from './db'
import type { Account, GameSite } from './types'

export type SiteAccount = Pick<Account, 'username' | 'playerId' | 'syncFrom'> & {
  /** Set by `CHESSCOM_USERNAME` / `LICHESS_USERNAME`, so not editable in the app. */
  fromEnv: boolean
}

function envUsername(site: GameSite): string | undefined {
  const raw = site === 'lichess' ? process.env.LICHESS_USERNAME : process.env.CHESSCOM_USERNAME
  return raw?.trim() || undefined
}

/**
 * The user's account on `site`, if set. The env var wins over the database, and an env-only site
 * syncs its whole history. `siteAccount()` is the same, memoized per request.
 */
export async function readSiteAccount(site: GameSite): Promise<SiteAccount | undefined> {
  const fromEnv = envUsername(site)
  if (fromEnv) return { username: fromEnv, playerId: null, syncFrom: null, fromEnv: true }
  const account = await getRepository().getAccount(site)
  return (
    account && {
      username: account.username,
      playerId: account.playerId,
      syncFrom: account.syncFrom,
      fromEnv: false,
    }
  )
}

export const siteAccount = cache(readSiteAccount)

/** The user's name on `site`, if set. Either site, or both, can be configured. */
export async function siteUsername(site: GameSite): Promise<string | undefined> {
  return (await siteAccount(site))?.username
}

/** At least one is needed: without either, the layout shows only the setup screen. */
export async function hasAnyUsername(): Promise<boolean> {
  const [chesscom, lichess] = await Promise.all([siteUsername('chesscom'), siteUsername('lichess')])
  return Boolean(chesscom || lichess)
}
