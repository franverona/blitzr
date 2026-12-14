import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchArchives, fetchBotAvatar, fetchPlayerAvatar } from '@/lib/chesscom/client'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchPlayerAvatar', () => {
  it('caches per username, case-insensitively', async () => {
    const fetchMock = vi.fn(async () => Response.json({ avatar: 'https://img/a.png' }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await fetchPlayerAvatar('CacheUser')).toBe('https://img/a.png')
    expect(await fetchPlayerAvatar('cacheuser')).toBe('https://img/a.png')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('evicts the oldest entry past 1000 usernames', async () => {
    const fetchMock = vi.fn(async () => Response.json({ avatar: 'https://img/a.png' }))
    vi.stubGlobal('fetch', fetchMock)

    for (let i = 0; i <= 1000; i++) await fetchPlayerAvatar(`evict-${i}`)
    fetchMock.mockClear()

    await fetchPlayerAvatar('evict-1000')
    expect(fetchMock).not.toHaveBeenCalled()
    await fetchPlayerAvatar('evict-0')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('returns null on 429 without retrying', async () => {
    const fetchMock = vi.fn(
      async () => new Response(null, { status: 429, headers: { 'retry-after': '30' } }),
    )
    vi.stubGlobal('fetch', fetchMock)

    expect(await fetchPlayerAvatar('rate-limited-user')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('returns null when the request throws (e.g. timeout)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('timed out', 'TimeoutError')
      }),
    )

    expect(await fetchPlayerAvatar('slow-user')).toBeNull()
  })

  it('retries a timeout after 30 s, but a 429 only after 5 min', async () => {
    vi.useFakeTimers()
    try {
      const timeout = vi.fn(async () => {
        throw new DOMException('timed out', 'TimeoutError')
      })
      vi.stubGlobal('fetch', timeout)
      await fetchPlayerAvatar('timeout-user')
      vi.advanceTimersByTime(31 * 1000)
      await fetchPlayerAvatar('timeout-user')
      expect(timeout).toHaveBeenCalledTimes(2)

      const limited = vi.fn(async () => new Response(null, { status: 429 }))
      vi.stubGlobal('fetch', limited)
      await fetchPlayerAvatar('limited-user')
      vi.advanceTimersByTime(31 * 1000)
      await fetchPlayerAvatar('limited-user')
      expect(limited).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the last known avatar when a refresh fails', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ avatar: 'https://img/k.png' })),
      )
      await fetchPlayerAvatar('kept-user')
      vi.advanceTimersByTime(2 * 60 * 60 * 1000)
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(null, { status: 429 })),
      )
      expect(await fetchPlayerAvatar('kept-user')).toBe('https://img/k.png')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('fetchBotAvatar', () => {
  it('adds -bot to a bare name, not to one that already has it', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({ avatar: 'https://img/b.png' }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await fetchBotAvatar('Hans')
    await fetchBotAvatar('Faye-Webster-BOT')
    expect(fetchMock.mock.calls.map(([url]) => String(url).split('/').pop())).toEqual([
      'hans-bot',
      'faye-webster-bot',
    ])
  })
})

describe('fetchArchives', () => {
  it('sends a timeout signal so a hung request fails the sync', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ archives: [] }))
    vi.stubGlobal('fetch', fetchMock)

    await fetchArchives('me')
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
  })
})
