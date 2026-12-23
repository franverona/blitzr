import { afterEach, describe, expect, it, vi } from 'vitest'
import { logSlow } from '@/lib/timing'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('logSlow', () => {
  it('logs only slow steps, and only when hosted', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(performance, 'now').mockReturnValue(1000)
    vi.stubEnv('TURSO_DATABASE_URL', '')
    logSlow('local', 0)
    vi.stubEnv('TURSO_DATABASE_URL', 'libsql://x')
    logSlow('fast', 950)
    expect(log).not.toHaveBeenCalled()
    logSlow('query', 0, '3 rows')
    logSlow('step', 800)
    expect(log.mock.calls).toEqual([['[slow] 1000ms query (3 rows)'], ['[slow] 200ms step']])
  })
})
