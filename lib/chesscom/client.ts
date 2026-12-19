import { RATED_CLASSES, type AccountRatings } from '../types'

const BASE_URL = 'https://api.chess.com/pub'

// Chess.com throttles requests without a descriptive User-Agent.
const USER_AGENT =
  'Blitzr/0.1 (personal chess repertoire trainer; https://github.com/franverona/blitzr)'

export interface ChesscomPlayerResult {
  rating?: number
  result: string
  username: string
  uuid: string
}

export interface ChesscomGame {
  url: string
  pgn: string
  time_control: string
  end_time: number
  rated: boolean
  uuid: string
  initial_setup: string
  fen: string
  time_class: string
  rules: string
  white: ChesscomPlayerResult
  black: ChesscomPlayerResult
  eco?: string
}

/** Carries the HTTP status so callers can show a localized reason. */
export class ChesscomApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Also bounds reading the body: a big month is a few MB.
const REQUEST_TIMEOUT_MS = 30_000

async function getJson<T>(url: string, attempt = 1): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  if (res.status === 429) {
    if (attempt > 5) {
      throw new ChesscomApiError(
        `Chess.com API rate-limited too many times, giving up: ${url}`,
        429,
      )
    }
    const retryAfterSeconds = Number(res.headers.get('retry-after')) || 5
    await sleep(retryAfterSeconds * 1000)
    return getJson<T>(url, attempt + 1)
  }

  if (!res.ok) {
    throw new ChesscomApiError(
      `Chess.com API request failed (${res.status} ${res.statusText}): ${url}`,
      res.status,
    )
  }

  return res.json() as Promise<T>
}

export async function fetchArchives(username: string): Promise<string[]> {
  const data = await getJson<{ archives: string[] }>(
    `${BASE_URL}/player/${encodeURIComponent(username)}/games/archives`,
  )
  return data.archives
}

export async function fetchArchiveMonth(
  username: string,
  year: string,
  month: string,
): Promise<ChesscomGame[]> {
  const data = await getJson<{ games: ChesscomGame[] }>(
    `${BASE_URL}/player/${encodeURIComponent(username)}/games/${year}/${month}`,
  )
  return data.games
}

export interface ChesscomPlayer {
  /** As the site cases it. */
  username: string
  playerId: number
  avatarUrl: string | null
}

/** The profile behind `username`, or null if there's no such account. */
export async function fetchPlayer(username: string): Promise<ChesscomPlayer | null> {
  let data: { username: string; url?: string; player_id: number; avatar?: string }
  try {
    // Lowercase: Chess.com 301-redirects any other case.
    data = await getJson(`${BASE_URL}/player/${encodeURIComponent(username.toLowerCase())}`)
  } catch (err) {
    if (err instanceof ChesscomApiError && err.status === 404) return null
    throw err
  }
  // `username` comes lowercased; the profile URL keeps the account's own casing.
  const fromUrl = data.url?.match(/\/member\/([^/?#]+)$/)?.[1]
  return {
    username:
      fromUrl && fromUrl.toLowerCase() === data.username.toLowerCase() ? fromUrl : data.username,
    playerId: data.player_id,
    avatarUrl: data.avatar ?? null,
  }
}

/** The account's latest rating per time class; decorative, so any failure is no ratings. */
export async function fetchPlayerRatings(username: string): Promise<AccountRatings> {
  try {
    const stats = await getJson<Record<string, { last?: { rating?: number } } | undefined>>(
      `${BASE_URL}/player/${encodeURIComponent(username.toLowerCase())}/stats`,
    )
    const ratings: AccountRatings = {}
    for (const c of RATED_CLASSES) {
      const rating = stats[`chess_${c}`]?.last?.rating
      if (typeof rating === 'number') ratings[c] = rating
    }
    return ratings
  } catch {
    return {}
  }
}

const AVATAR_TIMEOUT_MS = 2000
const AVATAR_TTL_MS = 60 * 60 * 1000
const AVATAR_FAILURE_TTL_MS = 5 * 60 * 1000
// A heavy render can block the event loop past the timeout even when Chess.com answered in time.
const AVATAR_TIMEOUT_TTL_MS = 30 * 1000
const AVATAR_CACHE_MAX = 1000
// On globalThis so instrumentation.ts's warm-up fills the same cache the pages read.
const globalForAvatars = globalThis as typeof globalThis & {
  chesscomAvatarCache?: Map<string, { url: string | null; expires: number }>
}
const avatarCache = (globalForAvatars.chesscomAvatarCache ??= new Map())

/** Decorative, so no retries and any failure returns null. */
export async function fetchPlayerAvatar(username: string): Promise<string | null> {
  const key = username.toLowerCase()
  const cached = avatarCache.get(key)
  if (cached && cached.expires > Date.now()) return cached.url

  let url: string | null = null
  let ok = false
  let threw = false
  try {
    // Lowercase: Chess.com 301-redirects any other case, a round trip eating into the timeout.
    const res = await fetch(`${BASE_URL}/player/${encodeURIComponent(key)}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(AVATAR_TIMEOUT_MS),
    })
    ok = res.ok || res.status === 404
    if (res.ok) url = ((await res.json()) as { avatar?: string }).avatar ?? null
  } catch {
    ok = false
    threw = true
  }
  // A blip (timeout, 429) keeps the last known avatar rather than blanking it for the failure TTL.
  if (!ok && cached) url = cached.url
  // Map keeps insertion order, so delete-then-set makes the first key the oldest.
  avatarCache.delete(key)
  avatarCache.set(key, {
    url,
    expires:
      Date.now() + (ok ? AVATAR_TTL_MS : threw ? AVATAR_TIMEOUT_TTL_MS : AVATAR_FAILURE_TTL_MS),
  })
  if (avatarCache.size > AVATAR_CACHE_MAX) avatarCache.delete(avatarCache.keys().next().value!)
  return url
}

/** Bot display names (e.g. "Hans") can match unrelated real users, so try
 *  Chess.com's observed, undocumented "<Name>-BOT" account instead. The site's archive
 *  downloads already name that account ("Faye-Webster-BOT"). */
export async function fetchBotAvatar(displayName: string): Promise<string | null> {
  return fetchPlayerAvatar(/-bot$/i.test(displayName) ? displayName : `${displayName}-bot`)
}
