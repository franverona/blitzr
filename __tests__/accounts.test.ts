import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  detectAccountChange,
  isEarlierSyncFrom,
  lookupAccount,
  syncFromForRange,
  syncFromMonths,
} from '@/lib/accounts'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function stubFetch(handler: (url: string) => Response) {
  const fetchMock = vi.fn(async (url: string) => handler(url))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('lookupAccount', () => {
  it("returns Chess.com's casing (from the profile URL), player id, avatar and ratings", async () => {
    const fetchMock = stubFetch((url) =>
      url.endsWith('/stats')
        ? Response.json({
            chess_blitz: { last: { rating: 3300 } },
            chess_rapid: { last: { rating: 2900 } },
            chess_daily: { last: { rating: 2000 } },
          })
        : Response.json({
            username: 'hikaru',
            url: 'https://www.chess.com/member/Hikaru',
            player_id: 15448422,
            avatar: 'https://img/h.png',
          }),
    )
    expect(await lookupAccount('chesscom', ' HIKARU ')).toEqual({
      ok: true,
      username: 'Hikaru',
      playerId: 15448422,
      avatarUrl: 'https://img/h.png',
      ratings: { blitz: 3300, rapid: 2900 },
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.chess.com/pub/player/hikaru',
      expect.anything(),
    )
  })

  it('still finds the account when its ratings fail', async () => {
    stubFetch((url) =>
      url.endsWith('/stats')
        ? new Response('', { status: 500 })
        : Response.json({ username: 'erik', player_id: 41 }),
    )
    expect(await lookupAccount('chesscom', 'erik')).toMatchObject({
      ok: true,
      username: 'erik',
      ratings: {},
    })
  })

  it("returns Lichess's casing and established ratings, with no player id or avatar", async () => {
    stubFetch(() =>
      Response.json({
        id: 'drnykterstein',
        username: 'DrNykterstein',
        perfs: {
          bullet: { rating: 3200 },
          blitz: { rating: 3100, prov: true },
          classical: { rating: 2500 },
        },
      }),
    )
    expect(await lookupAccount('lichess', 'drnykterstein')).toEqual({
      ok: true,
      username: 'DrNykterstein',
      playerId: null,
      avatarUrl: null,
      ratings: { bullet: 3200 },
    })
  })

  it('reports a missing or closed account as not found', async () => {
    stubFetch(() => new Response('', { status: 404 }))
    expect(await lookupAccount('chesscom', 'nobody')).toEqual({ ok: false, reason: 'notFound' })
    expect(await lookupAccount('lichess', 'nobody')).toEqual({ ok: false, reason: 'notFound' })
    stubFetch(() => Response.json({ id: 'gone', username: 'Gone', disabled: true }))
    expect(await lookupAccount('lichess', 'gone')).toEqual({ ok: false, reason: 'notFound' })
  })

  it('refuses an invalid name without asking the site', async () => {
    const fetchMock = stubFetch(() => Response.json({}))
    expect(await lookupAccount('chesscom', 'a b')).toEqual({ ok: false, reason: 'invalid' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('tells a network failure apart from a missing account', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFetch(() => new Response('', { status: 500 }))
    expect(await lookupAccount('lichess', 'someone')).toEqual({ ok: false, reason: 'network' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed')
      }),
    )
    expect(await lookupAccount('chesscom', 'someone')).toEqual({ ok: false, reason: 'network' })
  })
})

describe('detectAccountChange', () => {
  const named = (username: string, playerId: number | null = null) => ({ username, playerId })

  it('treats the same name in another casing as the same account, on both sites', () => {
    expect(detectAccountChange('lichess', named('Fran'), named('fran'))).toBe('same')
    expect(detectAccountChange('chesscom', named('Fran'), named('FRAN'))).toBe('same')
  })

  it('calls any other Lichess name a different account', () => {
    expect(detectAccountChange('lichess', named('fran'), named('frank'))).toBe('different')
  })

  it("goes by Chess.com's player id", () => {
    expect(detectAccountChange('chesscom', named('old', 1), named('new', 1))).toBe('same')
    expect(detectAccountChange('chesscom', named('old', 1), named('new', 2))).toBe('different')
  })

  it('leaves it to the user when an id is missing, rather than guess', () => {
    expect(detectAccountChange('chesscom', named('old'), named('new', 2))).toBe('unknown')
    expect(detectAccountChange('chesscom', named('old', 1), named('new'))).toBe('unknown')
  })
})

describe('sync ranges', () => {
  const now = new Date('2026-12-18T12:00:00Z')

  it('counts months back from the UTC month, across years', () => {
    expect(syncFromMonths(now, 6)).toBe('2026-06')
    expect(syncFromMonths(now, 12)).toBe('2025-12')
    expect(syncFromMonths(new Date('2027-01-01T00:30:00Z'), 1)).toBe('2026-12')
    expect(syncFromForRange('twoYears', now)).toBe('2024-12')
    expect(syncFromForRange('all', now)).toBeNull()
  })

  it('only ever moves back', () => {
    expect(isEarlierSyncFrom('2026-06', '2025-12')).toBe(true)
    expect(isEarlierSyncFrom('2026-06', null)).toBe(true)
    expect(isEarlierSyncFrom('2026-06', '2026-06')).toBe(false)
    expect(isEarlierSyncFrom('2026-06', '2026-09')).toBe(false)
    expect(isEarlierSyncFrom(null, '2020-01')).toBe(false)
    expect(isEarlierSyncFrom(null, null)).toBe(false)
  })
})
