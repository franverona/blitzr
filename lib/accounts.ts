import { fetchPlayer, fetchPlayerRatings } from './chesscom/client'
import { fetchLichessUser } from './lichess/client'
import type { AccountRatings, GameDataCounts, GameSite } from './types'
import { isValidUsername } from './validate'

export type AccountLookup =
  | {
      ok: true
      username: string
      playerId: number | null
      /** Chess.com only: Lichess has no profile pictures. */
      avatarUrl: string | null
      ratings: AccountRatings
    }
  | { ok: false; reason: 'invalid' | 'notFound' | 'network' }

/**
 * Checks that `name` is an account on `site` before it's saved, so a typo can't start a sync that
 * fails every month. Returns the site's own casing, Chess.com's player id, and enough (avatar,
 * ratings) for the user to see it's the right account.
 */
export async function lookupAccount(site: GameSite, name: string): Promise<AccountLookup> {
  const trimmed = name.trim()
  if (!isValidUsername(site, trimmed)) return { ok: false, reason: 'invalid' }
  try {
    if (site === 'chesscom') {
      const player = await fetchPlayer(trimmed)
      if (!player) return { ok: false, reason: 'notFound' }
      return {
        ok: true,
        username: player.username,
        playerId: player.playerId,
        avatarUrl: player.avatarUrl,
        ratings: await fetchPlayerRatings(player.username),
      }
    }
    const user = await fetchLichessUser(trimmed)
    return user
      ? {
          ok: true,
          username: user.username,
          playerId: null,
          avatarUrl: null,
          ratings: user.ratings,
        }
      : { ok: false, reason: 'notFound' }
  } catch (err) {
    console.error(err)
    return { ok: false, reason: 'network' }
  }
}

/** A new or replaced account syncs this many months back; older ones are opt-in. */
export const ACCOUNT_SYNC_MONTHS = 6

/** "Sync older games" choices, in months back; null is the whole history. */
export const SYNC_RANGES = { year: 12, twoYears: 24, all: null } as const
export type SyncRange = keyof typeof SYNC_RANGES

/** The "YYYY-MM" `months` before `now`'s UTC month, as `sync_from`. */
export function syncFromMonths(now: Date, months: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function syncFromForRange(range: SyncRange, now: Date): string | null {
  const months = SYNC_RANGES[range]
  return months === null ? null : syncFromMonths(now, months)
}

/** Whether `next` reaches further back than `current`; null (the whole history) reaches furthest. */
export function isEarlierSyncFrom(current: string | null, next: string | null): boolean {
  if (current === null) return false
  return next === null || next < current
}

export type AccountChangeKind = 'same' | 'different' | 'unknown'

/**
 * Whether a new name on `site` is the same account renamed (its games are kept) or another one.
 * Lichess allows only a change of casing. Chess.com keeps `playerId` across renames; without both
 * ids it's `unknown`, for the user to say, since a wrong "same" would mix two people's games.
 */
export function detectAccountChange(
  site: GameSite,
  old: { username: string; playerId: number | null },
  next: { username: string; playerId: number | null },
): AccountChangeKind {
  if (old.username.toLowerCase() === next.username.toLowerCase()) return 'same'
  if (site === 'lichess') return 'different'
  if (old.playerId === null || next.playerId === null) return 'unknown'
  return old.playerId === next.playerId ? 'same' : 'different'
}

/** A site's row in Settings → Accounts; `username` is null when the site isn't set. */
export interface AccountSettingsRow {
  site: GameSite
  username: string | null
  fromEnv: boolean
  syncFrom: string | null
}

/** What an account change would do, from `previewAccountChange()`. `remove` deletes, as
 *  `different` does; `add` is a site with no row and no synced games. */
export type AccountChangePlan = 'add' | AccountChangeKind | 'remove'

/** Onboarding's word on a site whose games an earlier account synced (its env var since removed):
 *  whether the typed account is that one, and how many synced games ride on it. */
export interface OnboardingExisting {
  username: string
  games: number
  kind: AccountChangeKind
}

/** What onboarding saves for a site: the name, the plan its check showed, and the user's answer
 *  when that plan is `unknown`. */
export interface OnboardingChoice {
  name: string
  seen: 'add' | AccountChangeKind
  same: boolean
}

export interface AccountChangePreview {
  kind: AccountChangePlan
  /** The new name as the site cases it; null for `remove`. */
  username: string | null
  /** What `different` and `remove` delete (and `unknown`, if the user says it's another account). */
  deletes: GameDataCounts
  /** Pasted games of the site, which no account change touches. */
  manualGames: number
}
