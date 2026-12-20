import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  authConfig,
  SESSION_MAX_AGE_S,
  signSession,
  verifyPassword,
  verifySession,
} from '@/lib/auth'

const secret = 'a'.repeat(32)
const hashOf = (pw: string) => createHash('sha256').update(pw).digest('hex')
const env = { BLITZR_AUTH_PASSWORD_HASH: hashOf('correct horse'), BLITZR_SESSION_SECRET: secret }

describe('authConfig', () => {
  it('reads a well-formed hash and secret', () => {
    expect(authConfig(env)).not.toBeNull()
    expect(
      authConfig({ ...env, BLITZR_AUTH_PASSWORD_HASH: hashOf('x').toUpperCase() }),
    ).not.toBeNull()
  })

  it('fails closed when either is missing or malformed', () => {
    expect(authConfig({})).toBeNull()
    expect(authConfig({ ...env, BLITZR_AUTH_PASSWORD_HASH: undefined })).toBeNull()
    expect(authConfig({ ...env, BLITZR_SESSION_SECRET: '' })).toBeNull()
    expect(authConfig({ ...env, BLITZR_SESSION_SECRET: 'short' })).toBeNull()
    expect(authConfig({ ...env, BLITZR_AUTH_PASSWORD_HASH: 'correct horse' })).toBeNull()
    expect(authConfig({ ...env, BLITZR_AUTH_PASSWORD_HASH: hashOf('x').slice(1) })).toBeNull()
  })
})

describe('verifyPassword', () => {
  const config = authConfig(env)!
  it('accepts only the password whose hash is configured', () => {
    expect(verifyPassword('correct horse', config)).toBe(true)
    expect(verifyPassword('correct horse ', config)).toBe(false)
    expect(verifyPassword('', config)).toBe(false)
  })
})

describe('signSession / verifySession', () => {
  const now = 1_700_000_000_000

  it('accepts its own token until it expires', () => {
    const token = signSession(secret, now)
    expect(verifySession(token, secret, now)).toBe(true)
    expect(verifySession(token, secret, now + SESSION_MAX_AGE_S * 1000 - 1)).toBe(true)
    expect(verifySession(token, secret, now + SESSION_MAX_AGE_S * 1000)).toBe(false)
  })

  it('rejects another secret, so rotating it signs everyone out', () => {
    expect(verifySession(signSession(secret, now), 'b'.repeat(32), now)).toBe(false)
  })

  it('rejects a tampered expiry or signature, and junk', () => {
    const [expiresAt, signature] = signSession(secret, now).split('.')
    expect(verifySession(`${Number(expiresAt) + 1}.${signature}`, secret, now)).toBe(false)
    expect(verifySession(`${expiresAt}.${signature.slice(1)}`, secret, now)).toBe(false)
    expect(verifySession(`${expiresAt}.${signature}.x`, secret, now)).toBe(false)
    expect(verifySession(`${expiresAt}.`, secret, now)).toBe(false)
    expect(verifySession('', secret, now)).toBe(false)
    expect(verifySession(undefined, secret, now)).toBe(false)
  })
})
