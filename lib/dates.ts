// Hand-formatted (not Intl) so server and client output match. DD/MM/YYYY, 24h.
export function formatDate(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${d.getFullYear()}`
}

export function formatDateTime(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')
  return `${formatDate(unixSeconds)}, ${hours}:${minutes}`
}

// `<input type="date">` value -> inclusive day bounds in local time, matching
// formatDate().
export function startOfDaySeconds(dateStr: string): number {
  return Math.floor(new Date(`${dateStr}T00:00:00`).getTime() / 1000)
}

export function endOfDaySeconds(dateStr: string): number {
  return Math.floor(new Date(`${dateStr}T23:59:59.999`).getTime() / 1000)
}

/** Local `<input type="date">` value for `n` days before `now`; 0 is today. */
export function daysAgo(n: number, now = new Date()): string {
  const d = new Date(now)
  d.setDate(d.getDate() - n)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

/** Today and the six days before it: /blunders' "Last week" preset and default range. */
export const LAST_WEEK_SINCE_DAYS = 6
