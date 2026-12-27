import { getLocale } from './i18n/locale'

// Every "local" date and day goes through here, in the owner's zone: `BLITZR_TIME_ZONE` (an IANA
// name, inlined into client code by next.config.ts) or, unset, the runtime's own zone. Hosted,
// the server runs in UTC, so without it days would start at UTC midnight and a client component
// would render one date on the server and another once hydrated.

/** The configured IANA zone, or undefined for the runtime's own. */
export function configuredTimeZone(): string | undefined {
  return process.env.BLITZR_TIME_ZONE || undefined
}

export interface ZonedParts {
  year: number
  /** 1-12. */
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatters.set(timeZone, f)
  }
  return f
}

/** The wall-clock reading of `date` in `timeZone`. */
export function zonedParts(date: Date, timeZone = configuredTimeZone()): ZonedParts {
  if (!timeZone) {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
    }
  }
  const parts: Record<string, number> = {}
  for (const { type, value } of formatter(timeZone).formatToParts(date)) {
    if (type !== 'literal') parts[type] = Number(value)
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  }
}

/**
 * Epoch ms of a wall-clock time in `timeZone`. As in `new Date()`, out-of-range fields roll over,
 * a time skipped by a DST change moves forward, and an invalid date is NaN.
 */
export function zonedTime(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  timeZone = configuredTimeZone(),
): number {
  if (!timeZone) return new Date(year, month - 1, day, hour, minute, second).getTime()
  const wall = Date.UTC(year, month - 1, day, hour, minute, second)
  const offsetAt = (t: number) => {
    const date = new Date(t)
    if (Number.isNaN(date.getTime())) return NaN
    const p = zonedParts(date, timeZone)
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t
  }
  const guess = wall - offsetAt(wall)
  // Near a DST change the offset at the guess can differ from the one at `wall`.
  const offset = offsetAt(guess)
  const time = wall - offset
  // Neither offset reads back as `wall`: the change skipped it.
  return offsetAt(time) === offset ? time : Math.max(guess, time)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day, "YYYY-MM-DD". */
export function localDay(date: Date, timeZone = configuredTimeZone()): string {
  const { year, month, day } = zonedParts(date, timeZone)
  return `${year}-${pad(month)}-${pad(day)}`
}

/** "YYYY-MM-DD" moved by `n` calendar days. */
export function addDays(dateStr: string, n: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(Date.UTC(year, month - 1, day + n))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Calendar days from `from`'s local day to `to`'s. */
export function daysBetween(from: Date, to: Date, timeZone = configuredTimeZone()): number {
  const utcDay = (date: Date) => Date.parse(`${localDay(date, timeZone)}T00:00:00Z`)
  return Math.round((utcDay(to) - utcDay(from)) / (24 * 60 * 60 * 1000))
}

/** Epoch ms of the local midnight starting "YYYY-MM-DD". */
export function startOfDay(dateStr: string, timeZone = configuredTimeZone()): number {
  const [year, month, day] = dateStr.split('-').map(Number)
  return zonedTime(year, month, day, 0, 0, 0, timeZone)
}

// Hand-formatted (not Intl's locale output) so server and client output match. DD/MM/YYYY, 24h.
export function formatDate(unixSeconds: number, timeZone = configuredTimeZone()): string {
  const { year, month, day } = zonedParts(new Date(unixSeconds * 1000), timeZone)
  return `${pad(day)}/${pad(month)}/${year}`
}

export function formatDateTime(unixSeconds: number, timeZone = configuredTimeZone()): string {
  const { hour, minute } = zonedParts(new Date(unixSeconds * 1000), timeZone)
  return `${formatDate(unixSeconds, timeZone)}, ${pad(hour)}:${pad(minute)}`
}

// `<input type="date">` value -> inclusive day bounds in local time, matching formatDate().
export function startOfDaySeconds(dateStr: string, timeZone = configuredTimeZone()): number {
  return Math.floor(startOfDay(dateStr, timeZone) / 1000)
}

export function endOfDaySeconds(dateStr: string, timeZone = configuredTimeZone()): number {
  return Math.floor((startOfDay(addDays(dateStr, 1), timeZone) - 1) / 1000)
}

/** Local `<input type="date">` value for `n` days before `now`; 0 is today. */
export function daysAgo(n: number, now = new Date(), timeZone = configuredTimeZone()): string {
  return addDays(localDay(now, timeZone), -n)
}

/** Today and the six days before it: /blunders' "Last week" preset and default range. */
export const LAST_WEEK_SINCE_DAYS = 6

/** "5 minutes ago", "yesterday". */
export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.parse(iso) - Date.now()) / 60000)
  const format = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' })
  if (Math.abs(minutes) < 60) return format.format(minutes, 'minute')
  if (Math.abs(minutes) < 60 * 24) return format.format(Math.round(minutes / 60), 'hour')
  return format.format(Math.round(minutes / (60 * 24)), 'day')
}
