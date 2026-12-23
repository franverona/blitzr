'use client'

import { formatDateTime, timeAgo } from '@/lib/dates'
import { getStrings } from '@/lib/i18n/strings'
import { RefreshCwIcon } from './NavIcons'
import { useSync } from './SyncProvider'

/**
 * Today's "Last synced". A sync that finds nothing new doesn't refresh the page, so a newer one
 * comes from `SyncProvider`. `ago` is the server's text, so hydration can't differ by a minute.
 */
export function SyncBadge({
  syncedAt,
  ago,
  fresh,
}: {
  syncedAt: string
  ago: string
  fresh: boolean
}) {
  const { lastSyncedAt } = useSync()
  const newer = lastSyncedAt !== null && lastSyncedAt > syncedAt ? lastSyncedAt : null
  return (
    <p
      title={formatDateTime(Date.parse(newer ?? syncedAt) / 1000)}
      className="flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
    >
      <span
        aria-hidden
        className={`size-1.5 rounded-full ${newer || fresh ? 'bg-emerald-500' : 'bg-amber-500'}`}
      />
      <RefreshCwIcon className="size-3.5 shrink-0" />
      {getStrings().today.lastSynced(newer ? timeAgo(newer) : ago)}
    </p>
  )
}
