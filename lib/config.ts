import { cache } from 'react'
import { getRepository } from './db'
import type { Account, GameSite } from './types'

export type SiteAccount = Pick<Account, 'username' | 'playerId' | 'syncFrom'>

/** The user's account on `site`, if set. `siteAccount()` is the same, memoized per request. */
export async function readSiteAccount(site: GameSite): Promise<SiteAccount | undefined> {
  const account = await getRepository().getAccount(site)
  return (
    account && {
      username: account.username,
      playerId: account.playerId,
      syncFrom: account.syncFrom,
    }
  )
}

export const siteAccount = cache(readSiteAccount)

/** The user's name on `site`, if set. Either site, or both, can be configured. */
export async function siteUsername(site: GameSite): Promise<string | undefined> {
  return (await siteAccount(site))?.username
}

/** At least one is needed: without either, the layout shows only onboarding. */
export async function hasAnyUsername(): Promise<boolean> {
  const [chesscom, lichess] = await Promise.all([siteUsername('chesscom'), siteUsername('lichess')])
  return Boolean(chesscom || lichess)
}
