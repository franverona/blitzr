import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  configuredTimeZone,
  daysAgo,
  daysBetween,
  endOfDaySeconds,
  formatDate,
  formatDateTime,
  localDay,
  startOfDaySeconds,
  zonedTime,
} from '@/lib/dates'

const MADRID = 'Europe/Madrid'
// 2026-12-20 23:30 UTC: already the 21st in Madrid (UTC+1).
const LATE_UTC = Date.UTC(2026, 11, 20, 23, 30) / 1000

describe('formatDate', () => {
  it('formats as DD/MM/YYYY with zero-padding', () => {
    // 2026-01-05T00:00:00 local time
    const unixSeconds = new Date(2026, 0, 5).getTime() / 1000
    expect(formatDate(unixSeconds)).toBe('05/01/2026')
  })
})

describe('formatDateTime', () => {
  it('appends a zero-padded 24h HH:MM after the date', () => {
    const unixSeconds = new Date(2026, 6, 21, 8, 5).getTime() / 1000
    expect(formatDateTime(unixSeconds)).toBe('21/07/2026, 08:05')
  })
})

describe('startOfDaySeconds / endOfDaySeconds', () => {
  it('bracket local midnight-to-midnight for the given calendar day', () => {
    const from = startOfDaySeconds('2026-03-15')
    const to = endOfDaySeconds('2026-03-15')
    expect(new Date(from * 1000)).toEqual(new Date(2026, 2, 15, 0, 0, 0))
    expect(to).toBeGreaterThan(from)
    // A timestamp anywhere within the day falls inside the range...
    expect(new Date(2026, 2, 15, 23, 0).getTime() / 1000).toBeLessThanOrEqual(to)
    // ...and the next day's midnight falls just outside it.
    expect(new Date(2026, 2, 16, 0, 0, 0).getTime() / 1000).toBeGreaterThan(to)
  })
})

describe('daysAgo', () => {
  it('counts back local calendar days across a month boundary', () => {
    const now = new Date(2026, 2, 3, 0, 30)
    expect(daysAgo(0, now)).toBe('2026-03-03')
    expect(daysAgo(6, now)).toBe('2026-02-25')
  })
})

describe('in a configured time zone', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('reads BLITZR_TIME_ZONE, treating empty as unset', () => {
    vi.stubEnv('BLITZR_TIME_ZONE', '')
    expect(configuredTimeZone()).toBeUndefined()
    vi.stubEnv('BLITZR_TIME_ZONE', MADRID)
    expect(configuredTimeZone()).toBe(MADRID)
    expect(formatDate(LATE_UTC)).toBe('21/12/2026')
  })

  it('formats in that zone, whatever the runtime one', () => {
    expect(formatDate(LATE_UTC, MADRID)).toBe('21/12/2026')
    expect(formatDateTime(LATE_UTC, MADRID)).toBe('21/12/2026, 00:30')
    expect(formatDateTime(LATE_UTC, 'UTC')).toBe('20/12/2026, 23:30')
    expect(localDay(new Date(LATE_UTC * 1000), MADRID)).toBe('2026-12-21')
  })

  it("bounds a day at that zone's midnights, DST included", () => {
    expect(startOfDaySeconds('2026-12-21', MADRID)).toBe(Date.UTC(2026, 11, 20, 23) / 1000)
    expect(endOfDaySeconds('2026-12-21', MADRID)).toBe(Date.UTC(2026, 11, 21, 22, 59, 59) / 1000)
    // 29 March 2026 is 23 hours long in Madrid (CET -> CEST).
    expect(startOfDaySeconds('2026-03-29', MADRID)).toBe(Date.UTC(2026, 2, 28, 23) / 1000)
    expect(endOfDaySeconds('2026-03-29', MADRID)).toBe(Date.UTC(2026, 2, 29, 21, 59, 59) / 1000)
  })

  it('converts a wall-clock time either side of a DST change', () => {
    expect(zonedTime(2026, 3, 29, 1, 30, 0, MADRID)).toBe(Date.UTC(2026, 2, 29, 0, 30))
    expect(zonedTime(2026, 3, 29, 3, 30, 0, MADRID)).toBe(Date.UTC(2026, 2, 29, 1, 30))
    expect(zonedTime(2026, 10, 25, 12, 0, 0, MADRID)).toBe(Date.UTC(2026, 9, 25, 11))
  })

  it('counts days from the local day, not 24-hour spans', () => {
    const now = new Date(LATE_UTC * 1000)
    expect(daysAgo(0, now, MADRID)).toBe('2026-12-21')
    expect(daysAgo(0, now, 'UTC')).toBe('2026-12-20')
    expect(daysBetween(new Date(Date.UTC(2026, 11, 20, 22)), now, MADRID)).toBe(1)
    expect(daysBetween(new Date(Date.UTC(2026, 11, 20, 22)), now, 'UTC')).toBe(0)
  })
})

describe('addDays', () => {
  it('moves across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})
