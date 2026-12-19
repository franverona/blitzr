import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasAnyUsername, siteAccount, siteUsername } from '@/lib/config'
import type { Account } from '@/lib/types'

const stored = vi.hoisted(() => ({ accounts: [] as Account[] }))
vi.mock('@/lib/db', () => ({
  getRepository: () => ({
    getAccount: async (site: string) => stored.accounts.find((a) => a.site === site),
  }),
}))

const lichessAccount: Account = {
  site: 'lichess',
  username: 'FromDb',
  playerId: null,
  syncFrom: '2026-06',
  addedAt: '2026-12-01T00:00:00.000Z',
}

afterEach(() => {
  vi.unstubAllEnvs()
  stored.accounts = []
})

describe('siteAccount', () => {
  it('reads the stored account', async () => {
    stored.accounts = [lichessAccount]
    expect(await siteAccount('lichess')).toEqual({
      username: 'FromDb',
      playerId: null,
      syncFrom: '2026-06',
    })
  })

  it('ignores the old username env vars', async () => {
    vi.stubEnv('LICHESS_USERNAME', 'fromEnv')
    expect(await siteAccount('lichess')).toBeUndefined()
    stored.accounts = [lichessAccount]
    expect(await siteUsername('lichess')).toBe('FromDb')
  })
})

describe('hasAnyUsername', () => {
  it('is true once either site is stored', async () => {
    expect(await hasAnyUsername()).toBe(false)
    stored.accounts = [lichessAccount]
    expect(await hasAnyUsername()).toBe(true)
    expect(await siteUsername('chesscom')).toBeUndefined()
  })
})
