const SLOW_MS = 100

/** Logs a step that took over 100 ms since `startedAt` (`performance.now()`), hosted only. */
export function logSlow(label: string, startedAt: number, detail = ''): void {
  if (!process.env.TURSO_DATABASE_URL) return
  const ms = Math.round(performance.now() - startedAt)
  if (ms >= SLOW_MS) console.log(`[slow] ${ms}ms ${label}${detail && ` (${detail})`}`)
}
