import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE = '__Host-blitzr-session'
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60

export interface AuthConfig {
  passwordHash: Buffer
  secret: string
}

/** Null when either var is missing or malformed: the proxy then refuses every hosted request. */
export function authConfig(
  env: Record<string, string | undefined> = process.env,
): AuthConfig | null {
  const hash = env.BLITZR_AUTH_PASSWORD_HASH?.trim().toLowerCase()
  const secret = env.BLITZR_SESSION_SECRET?.trim()
  if (!hash || !/^[0-9a-f]{64}$/.test(hash) || !secret || secret.length < 32) return null
  return { passwordHash: Buffer.from(hash, 'hex'), secret }
}

// SHA-256, not a slow KDF: the password is long and random, and every guess would spend Vercel's
// Active CPU quota.
export function verifyPassword(password: string, config: AuthConfig): boolean {
  const hash = createHash('sha256').update(password).digest()
  return timingSafeEqual(hash, config.passwordHash)
}

function mac(secret: string, expiresAt: string): Buffer {
  return createHmac('sha256', secret).update(expiresAt).digest()
}

export function signSession(secret: string, now = Date.now()): string {
  const expiresAt = String(now + SESSION_MAX_AGE_S * 1000)
  return `${expiresAt}.${mac(secret, expiresAt).toString('base64url')}`
}

export function verifySession(
  token: string | undefined,
  secret: string,
  now = Date.now(),
): boolean {
  if (!token) return false
  const [expiresAt, signature, ...rest] = token.split('.')
  if (rest.length > 0 || !/^\d{1,15}$/.test(expiresAt ?? '') || !signature) return false
  const given = Buffer.from(signature, 'base64url')
  const expected = mac(secret, expiresAt)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false
  return Number(expiresAt) > now
}
