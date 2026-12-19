'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { toast } from 'react-hot-toast'
import { extendSyncFrom } from '@/app/actions'
import {
  isEarlierSyncFrom,
  SYNC_RANGES,
  syncFromForRange,
  type AccountSettingsRow,
  type SyncRange,
} from '@/lib/accounts'
import { getStrings } from '@/lib/i18n/strings'
import { profileUrl } from '@/lib/share'
import type { GameSite } from '@/lib/types'
import { AccountChangeDialog } from './AccountChangeDialog'
import { useBulkAnalysis } from './BulkAnalysisProvider'
import { SiteIcon } from './SiteIcon'
import { buttonClass, LINK_CLASS } from './styles'
import { formatArchiveMonth, SyncProgress } from './SyncProgress'
import { useSync } from './SyncProvider'

const TOAST_ID = 'account-change'
const HINT_CLASS = 'text-xs text-zinc-600 dark:text-zinc-500'

/**
 * Settings → Accounts: each site's username, set by env var (read-only) or stored, and the
 * dialogs that add, change or remove one. Nothing can change while a sync or bulk analysis runs.
 */
export function AccountSettings({
  rows,
  onShowData,
}: {
  rows: AccountSettingsRow[]
  onShowData: () => void
}) {
  const s = getStrings()
  const a = s.settings.accounts
  const router = useRouter()
  const sync = useSync()
  const bulk = useBulkAnalysis()
  const busy = sync.isPending || bulk.progress !== null
  const [dialog, setDialog] = useState<{ site: GameSite; mode: 'edit' | 'remove'; n: number }>()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [isPending, startTransition] = useTransition()
  // The site whose older games are syncing (or last synced), to show their progress under it.
  const [olderSite, setOlderSite] = useState<GameSite | null>(null)
  const setSites = rows.filter((r) => r.username).length

  useEffect(() => {
    if (dialog) dialogRef.current?.showModal()
  }, [dialog])

  function open(site: GameSite, mode: 'edit' | 'remove') {
    // A fresh key per opening resets the dialog's state.
    setDialog({ site, mode, n: (dialog?.n ?? 0) + 1 })
  }

  function done(removed: boolean) {
    dialogRef.current?.close()
    router.refresh()
    toast(removed ? a.removed : a.saved, { id: TOAST_ID })
    if (!removed) sync.sync()
  }

  function syncOlder(site: GameSite, range: SyncRange) {
    startTransition(async () => {
      const result = await extendSyncFrom(site, range).catch(() => null)
      if (!result?.ok) {
        toast.error(result?.error ?? a.syncOlderFailed, { id: TOAST_ID })
        return
      }
      router.refresh()
      setOlderSite(site)
      sync.sync()
    })
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className={HINT_CLASS}>{a.intro}</p>
      {rows.map((row) => {
        const earlier = (Object.keys(SYNC_RANGES) as SyncRange[]).filter((range) =>
          isEarlierSyncFrom(row.syncFrom, syncFromForRange(range, new Date())),
        )
        const stored = row.username !== null && !row.fromEnv
        return (
          <div
            key={row.site}
            className="flex flex-col gap-2 border-t border-zinc-200 pt-4 first-of-type:border-t-0 first-of-type:pt-0 dark:border-zinc-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <SiteIcon site={row.site} decorative />
                <span className="font-medium">{s.common.site[row.site]}</span>
                {row.username ? (
                  <a
                    href={profileUrl(row.site, row.username)}
                    target="_blank"
                    rel="noreferrer"
                    className={`truncate ${LINK_CLASS}`}
                  >
                    {row.username}
                  </a>
                ) : (
                  <span className="text-zinc-600 dark:text-zinc-500">{a.notSet}</span>
                )}
              </div>
              {!row.fromEnv && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => open(row.site, 'edit')}
                    disabled={busy}
                    className={buttonClass({ size: 'sm' })}
                  >
                    {row.username ? a.change : a.add}
                  </button>
                  {stored && (
                    <button
                      type="button"
                      onClick={() => open(row.site, 'remove')}
                      disabled={busy || setSites < 2}
                      title={setSites < 2 ? a.lastSite : undefined}
                      className={buttonClass({ size: 'sm', variant: 'danger' })}
                    >
                      {a.remove}
                    </button>
                  )}
                </div>
              )}
            </div>
            {row.fromEnv && (
              <p className={HINT_CLASS}>
                {a.envManaged(row.site === 'lichess' ? 'LICHESS_USERNAME' : 'CHESSCOM_USERNAME')}
              </p>
            )}
            {stored && (
              <p className={HINT_CLASS}>
                {row.syncFrom ? a.syncedSince(formatArchiveMonth(row.syncFrom)) : a.allSynced}
              </p>
            )}
            {stored && earlier.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className={HINT_CLASS}>{a.syncOlder}:</span>
                {earlier.map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => syncOlder(row.site, range)}
                    disabled={busy || isPending}
                    className={buttonClass({ size: 'xs' })}
                  >
                    {a.syncRanges[range]}
                  </button>
                ))}
              </div>
            )}
            {olderSite === row.site && <SyncProgress sites={[row.site]} />}
          </div>
        )
      })}
      {busy && <p className="text-xs text-amber-700 dark:text-amber-400">{a.busy}</p>}
      {dialog && (
        <AccountChangeDialog
          key={dialog.n}
          ref={dialogRef}
          site={dialog.site}
          mode={dialog.mode}
          hasAccount={rows.some((r) => r.site === dialog.site && r.username)}
          busy={busy}
          onDone={done}
          onShowData={() => {
            dialogRef.current?.close()
            onShowData()
          }}
        />
      )}
    </div>
  )
}
