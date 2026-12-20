import { describe, expect, it } from 'vitest'
import { allowedHosts, isAllowedHost, isLoopbackHost } from '@/lib/localHost'

describe('isLoopbackHost', () => {
  it('accepts loopback names on any port', () => {
    expect(isLoopbackHost('localhost:3000')).toBe(true)
    expect(isLoopbackHost('127.0.0.1:9877')).toBe(true)
    expect(isLoopbackHost('[::1]:9877')).toBe(true)
    expect(isLoopbackHost('LOCALHOST')).toBe(true)
  })

  it('rejects other names, including rebound ones and lookalikes', () => {
    expect(isLoopbackHost('evil.example:9877')).toBe(false)
    expect(isLoopbackHost('localhost.evil.example')).toBe(false)
    expect(isLoopbackHost('192.168.1.70:3000')).toBe(false)
    expect(isLoopbackHost('')).toBe(false)
    expect(isLoopbackHost(null)).toBe(false)
    expect(isLoopbackHost('bad host')).toBe(false)
  })
})

describe('isAllowedHost', () => {
  const env = { BLITZR_ALLOWED_HOSTS: ' Blitzr.Example.com , other.example:443,,' }

  it('is loopback only when BLITZR_ALLOWED_HOSTS is unset', () => {
    expect(isAllowedHost('localhost:3000', {})).toBe(true)
    expect(isAllowedHost('blitzr.example.com', {})).toBe(false)
    expect(allowedHosts({}).size).toBe(0)
  })

  it('adds the listed hostnames, any case or port', () => {
    expect([...allowedHosts(env)]).toEqual(['blitzr.example.com', 'other.example'])
    expect(isAllowedHost('BLITZR.example.com:443', env)).toBe(true)
    expect(isAllowedHost('127.0.0.1:9877', env)).toBe(true)
  })

  it('rejects other names, including preview and lookalike hosts', () => {
    expect(isAllowedHost('blitzr-git-main.vercel.app', env)).toBe(false)
    expect(isAllowedHost('blitzr.example.com.evil.example', env)).toBe(false)
    expect(isAllowedHost('evil.example.com', env)).toBe(false)
    expect(isAllowedHost(null, env)).toBe(false)
  })

  it('never lists loopback, which skips the login', () => {
    expect(allowedHosts({ BLITZR_ALLOWED_HOSTS: 'localhost,blitzr.example.com' })).toEqual(
      new Set(['blitzr.example.com']),
    )
  })
})
