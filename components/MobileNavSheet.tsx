'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { RefObject } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import { NAV_HREFS, type NavKey } from '@/lib/sidebar'
import { BulkAnalysisIndicator } from './BulkAnalysisIndicator'
import { useBulkAnalysis } from './BulkAnalysisProvider'
import { Dialog, useCloseAtMd } from './Dialog'
import { EllipsisIcon, LogOutIcon, SettingsIcon } from './NavIcons'
import { isLinkActive, NAV_ICONS } from './NavLinks'
import { PlayerAvatar } from './PlayerAvatar'
import { ProgressRing } from './ProgressRing'
import type { SidebarAccount } from './Sidebar'

const SHEET_ROW_CLASS =
  'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800'

/** The icon of a button opening the sheet: a bulk run's progress while one is going. */
export function MobileNavTriggerIcon({ active = false }: { active?: boolean }) {
  const { progress } = useBulkAnalysis()
  return progress ? (
    <ProgressRing
      done={progress.gamesDone}
      total={progress.gamesTotal}
      className="text-accent size-5"
      aria-hidden
    />
  ) : (
    <EllipsisIcon className={`size-5 shrink-0 ${active ? 'text-accent' : ''}`} />
  )
}

export function MobileNavSheet({
  ref,
  sections,
  accounts,
  showLogout,
}: {
  ref: RefObject<HTMLDialogElement | null>
  sections: NavKey[]
  accounts: SidebarAccount[]
  showLogout: boolean
}) {
  const pathname = usePathname()
  const s = getStrings()

  useCloseAtMd(ref)

  function sheetLink(key: NavKey) {
    const Icon = NAV_ICONS[key]
    const active = isLinkActive(pathname, NAV_HREFS[key])
    return (
      <Link
        key={key}
        href={NAV_HREFS[key]}
        aria-current={active ? 'page' : undefined}
        className={`${SHEET_ROW_CLASS} ${active ? 'bg-accent/20 font-medium' : ''}`}
      >
        <Icon className={`size-5 shrink-0 ${active ? 'text-accent' : ''}`} />
        {s.nav[key]}
      </Link>
    )
  }

  const settingsActive = isLinkActive(pathname, '/settings')

  return (
    <Dialog
      ref={ref}
      title={s.nav.more}
      placement="bottom"
      className="overflow-y-auto md:hidden"
      bodyClassName="gap-3 p-4"
    >
      <div
        className="flex flex-col gap-3"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a')) e.currentTarget.closest('dialog')?.close()
        }}
      >
        {sections.length > 0 && (
          <nav className="flex flex-col gap-0.5">{sections.map(sheetLink)}</nav>
        )}
        <div className="flex flex-col gap-0.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <Link
            href="/settings"
            aria-current={settingsActive ? 'page' : undefined}
            className={`${SHEET_ROW_CLASS} ${settingsActive ? 'bg-accent/20 font-medium' : ''}`}
          >
            <SettingsIcon className={`size-5 shrink-0 ${settingsActive ? 'text-accent' : ''}`} />
            {s.settings.trigger}
          </Link>
          {showLogout && (
            <form method="post" action="/logout">
              <button type="submit" className={`w-full ${SHEET_ROW_CLASS}`}>
                <LogOutIcon className="size-5 shrink-0" />
                {s.auth.logOut}
              </button>
            </form>
          )}
        </div>
        <BulkAnalysisIndicator />
        {accounts.length > 0 && (
          <ul className="flex flex-col gap-1 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            {accounts.map(({ site, username, avatarUrl, profileUrl }) => (
              <li key={site}>
                <a
                  href={profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <PlayerAvatar username={username} avatarUrl={avatarUrl} />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      {username}
                    </span>
                    <span className="block truncate text-xs text-zinc-600 dark:text-zinc-400">
                      {s.common.site[site]}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
