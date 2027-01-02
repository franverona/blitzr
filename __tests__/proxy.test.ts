import { createHash } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import manifest from '@/app/manifest'
import { proxy } from '@/proxy'

const HOST = 'blitzr.test'

function send(path: string, init: { method?: string; headers?: Record<string, string> } = {}) {
  return proxy(
    new NextRequest(`https://${HOST}${path}`, {
      method: init.method,
      headers: { host: HOST, ...init.headers },
    }),
  )
}

const INSTALL_PATHS = [
  '/apple-icon.png',
  '/manifest.webmanifest',
  ...(manifest().icons ?? []).map((icon) => icon.src),
]

describe('proxy, signed out on a hosted site', () => {
  beforeEach(() => {
    vi.stubEnv('BLITZR_ALLOWED_HOSTS', HOST)
    vi.stubEnv('BLITZR_AUTH_PASSWORD_HASH', createHash('sha256').update('pw').digest('hex'))
    vi.stubEnv('BLITZR_SESSION_SECRET', 'a'.repeat(32))
  })
  afterEach(() => vi.unstubAllEnvs())

  it.each(INSTALL_PATHS)('serves %s, by GET only', async (path) => {
    expect((await send(path)).headers.get('x-middleware-next')).toBe('1')
    expect((await send(path, { method: 'POST' })).status).toBe(401)
    expect((await send(path, { headers: { 'next-action': 'x' } })).status).toBe(401)
  })

  it.each([
    '/',
    '/games',
    '/manifest.json',
    '/manifest.webmanifest/x',
    '/manifest.webmanifest.bak',
    '/icon',
    '/icon-192.png/games',
    '/icon-1024.png',
    '/icons/icon-192.png',
    '/apple-icon',
    '/apple-icon.png/..%2fgames',
    '/games/apple-icon.png',
    '/stockfish/missing',
    '/stockfish/stockfish-19-lite-single.js/x',
  ])('sends %s to the login', async (path) => {
    const response = await send(path)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(`https://${HOST}/login`)
  })

  it.each(['js', 'wasm'])('serves the engine .%s, by GET only', async (ext) => {
    const path = `/stockfish/stockfish-19-lite-single.${ext}`
    expect((await send(path)).headers.get('x-middleware-next')).toBe('1')
    expect((await send(path, { method: 'POST' })).status).toBe(401)
  })

  it('refuses the manifest to other hosts', async () => {
    const response = await send('/manifest.webmanifest', { headers: { host: 'other.test' } })
    expect(response.status).toBe(403)
  })
})
