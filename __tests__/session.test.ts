import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SESSION_COOKIE, signSession } from '@/lib/auth'
import { hasAccess } from '@/lib/session'

const SECRET = 'a'.repeat(32)
const request = vi.hoisted(() => ({ host: '', cookies: {} as Record<string, string> }))

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: request.host }),
  cookies: async () => ({
    get: (name: string) =>
      name in request.cookies ? { name, value: request.cookies[name] } : undefined,
  }),
}))

describe('hasAccess', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
    vi.stubEnv('BLITZR_AUTH_PASSWORD_HASH', 'b'.repeat(64))
    vi.stubEnv('BLITZR_SESSION_SECRET', SECRET)
    request.host = 'blitzr.test'
    request.cookies = {}
  })

  it('needs no session on loopback', async () => {
    request.host = 'localhost:3000'
    expect(await hasAccess()).toBe(true)
  })

  it('needs a valid session elsewhere, not just a cookie', async () => {
    expect(await hasAccess()).toBe(false)
    request.cookies = { [SESSION_COOKIE]: 'x' }
    expect(await hasAccess()).toBe(false)
    request.cookies = { [SESSION_COOKIE]: signSession(SECRET) }
    expect(await hasAccess()).toBe(true)
  })

  it('refuses a session when an auth var is missing', async () => {
    request.cookies = { [SESSION_COOKIE]: signSession(SECRET) }
    vi.stubEnv('BLITZR_AUTH_PASSWORD_HASH', '')
    expect(await hasAccess()).toBe(false)
  })
})
