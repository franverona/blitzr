import fs from 'node:fs'
import path from 'node:path'

// Shared with scripts/, which Node runs as plain TypeScript, so no `@/` imports here.

export const DEFAULT_BACKUPS_KEEP = 10

/** `pnpm backup` writes `blitzr-<time>.db`, a schema change `pre-migration-<time>.db`, and an
 *  account change or manual-game removal `pre-account-change-<time>.db`. */
export type BackupKind = 'manual' | 'pre-migration' | 'pre-account-change'

const STAMP = String.raw`\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z`
const PATTERNS: Record<BackupKind, RegExp> = {
  manual: new RegExp(`^blitzr-${STAMP}\\.db$`),
  'pre-migration': new RegExp(`^pre-migration-${STAMP}\\.db$`),
  'pre-account-change': new RegExp(`^pre-account-change-${STAMP}\\.db$`),
}

/** The `<time>` part of a backup's file name, sortable as a string. */
export function backupStamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-')
}

/** `BLITZR_BACKUPS_KEEP`: how many of each kind to keep; 0 keeps them all. */
export function backupsToKeep(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return DEFAULT_BACKUPS_KEEP
  const n = Number(value)
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_BACKUPS_KEEP
}

/**
 * Which of `files` to delete so only the newest `keep` backups of `kind` remain. Names that
 * aren't a backup of that kind are never picked, nor is `justWritten`.
 */
export function backupsToPrune(
  files: readonly string[],
  kind: BackupKind,
  keep: number,
  justWritten?: string,
): string[] {
  if (keep <= 0) return []
  const matching = files.filter((f) => PATTERNS[kind].test(f)).sort()
  return matching.slice(0, Math.max(0, matching.length - keep)).filter((f) => f !== justWritten)
}

/** Deletes old backups of `kind` in `dir`; returns the names deleted. */
export function pruneBackups(
  dir: string,
  kind: BackupKind,
  justWritten: string,
  keep: number = backupsToKeep(process.env.BLITZR_BACKUPS_KEEP),
): string[] {
  const doomed = backupsToPrune(fs.readdirSync(dir), kind, keep, justWritten)
  for (const name of doomed) fs.rmSync(path.join(dir, name), { force: true })
  return doomed
}
