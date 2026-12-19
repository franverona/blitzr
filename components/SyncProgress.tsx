'use client'

import { getStrings } from '@/lib/i18n/strings'
import type { GameSite } from '@/lib/types'
import { ErrorText } from './ErrorText'
import { SiteIcon } from './SiteIcon'
import { buttonClass } from './styles'
import { useSync } from './SyncProvider'

const SITES: GameSite[] = ['chesscom', 'lichess']

/** "June 2026" for a `sync_state` key or `sync_from` ("lichess:2026-06" or "2026-06"). */
export function formatArchiveMonth(key: string): string {
  const [year, month] = key.replace('lichess:', '').split('-').map(Number)
  return getStrings().common.monthYear(month, year)
}

/**
 * The current (or last) sync from `SyncProvider`, per site: a bar of months done, the games added,
 * the month being fetched and each failed one with a Retry. `sites` limits it to some sites.
 */
export function SyncProgress({ sites = SITES }: { sites?: GameSite[] }) {
  const { months, isPending, listError, retry } = useSync()
  const s = getStrings()
  const groups = sites
    .map((site) => ({ site, months: months.filter((m) => m.site === site) }))
    .filter((g) => g.months.length > 0)

  return (
    <div className="flex flex-col gap-4">
      {groups.map(({ site, months: siteMonths }) => {
        const done = siteMonths.filter((m) => m.status === 'done').length
        const games = siteMonths.reduce((sum, m) => sum + m.games, 0)
        const current = siteMonths.find((m) => m.status === 'syncing')
        const failed = siteMonths.filter((m) => m.status === 'failed')
        return (
          <div key={site} className="flex flex-col gap-1.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-medium">
                <SiteIcon site={site} decorative />
                {s.common.site[site]}
              </span>
              <span className="text-zinc-600 tabular-nums dark:text-zinc-400">
                {s.sync.monthsDone(done, siteMonths.length)} · {s.sync.gamesAdded(games)}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={s.common.site[site]}
              aria-valuemin={0}
              aria-valuemax={siteMonths.length}
              aria-valuenow={done}
              className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
            >
              <div
                className="bg-accent h-full transition-[width]"
                style={{ width: `${(done / siteMonths.length) * 100}%` }}
              />
            </div>
            {current && (
              <p className="text-xs text-zinc-600 dark:text-zinc-500">
                {s.sync.syncingMonth(formatArchiveMonth(current.key))}
              </p>
            )}
            {failed.length > 0 && (
              <ul className="flex flex-col gap-1">
                {failed.map((m) => (
                  <li key={m.key} className="flex flex-wrap items-center gap-2">
                    <ErrorText className="text-xs">
                      {formatArchiveMonth(m.key)}: {m.error}
                    </ErrorText>
                    <button
                      type="button"
                      onClick={() => retry(m.key)}
                      disabled={isPending}
                      className={buttonClass({ size: 'xs' })}
                    >
                      {s.sync.retry}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
      {listError && <ErrorText className="text-xs">{listError}</ErrorText>}
    </div>
  )
}
