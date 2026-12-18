import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookupAccount } from '@/lib/accounts'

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
  it("returns Chess.com's casing, from the profile URL, and the player id", async () => {
    const fetchMock = stubFetch(() =>
      Response.json({
        username: 'hikaru',
        url: 'https://www.chess.com/member/Hikaru',
        player_id: 15448422,
      }),
    )
    expect(await lookupAccount('chesscom', ' HIKARU ')).toEqual({
      ok: true,
      username: 'Hikaru',
      playerId: 15448422,
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.chess.com/pub/player/hikaru',
      expect.anything(),
    )
  })

  it("returns Lichess's casing, with no player id", async () => {
    stubFetch(() => Response.json({ id: 'drnykterstein', username: 'DrNykterstein' }))
    expect(await lookupAccount('lichess', 'drnykterstein')).toEqual({
      ok: true,
      username: 'DrNykterstein',
      playerId: null,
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
