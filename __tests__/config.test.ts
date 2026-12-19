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
  it('reads a site set only in the database', async () => {
    vi.stubEnv('LICHESS_USERNAME', '')
    stored.accounts = [lichessAccount]
    expect(await siteAccount('lichess')).toMatchObject({
      username: 'FromDb',
      syncFrom: '2026-06',
      fromEnv: false,
    })
  })

  it('lets the env var win, with the whole history', async () => {
    vi.stubEnv('LICHESS_USERNAME', ' fromEnv ')
    stored.accounts = [lichessAccount]
    expect(await siteAccount('lichess')).toEqual({
      username: 'fromEnv',
      playerId: null,
      syncFrom: null,
      fromEnv: true,
    })
  })
})

describe('hasAnyUsername', () => {
  it('is true for either source, false for neither', async () => {
    vi.stubEnv('CHESSCOM_USERNAME', '')
    vi.stubEnv('LICHESS_USERNAME', '')
    expect(await hasAnyUsername()).toBe(false)
    stored.accounts = [lichessAccount]
    expect(await hasAnyUsername()).toBe(true)
    expect(await siteUsername('chesscom')).toBeUndefined()
    stored.accounts = []
    vi.stubEnv('CHESSCOM_USERNAME', 'me')
    expect(await hasAnyUsername()).toBe(true)
  })
})
