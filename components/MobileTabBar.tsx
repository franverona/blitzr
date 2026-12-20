'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import { NAV_HREFS, type NavKey } from '@/lib/sidebar'
import { BulkAnalysisIndicator } from './BulkAnalysisIndicator'
import { useBulkAnalysis } from './BulkAnalysisProvider'
import { Dialog } from './Dialog'
import { EllipsisIcon, LogOutIcon, SettingsIcon } from './NavIcons'
import { isLinkActive, NAV_ICONS } from './NavLinks'
import { PlayerAvatar } from './PlayerAvatar'
import { ProgressRing } from './ProgressRing'
import { useSettings } from './SettingsProvider'
import type { SidebarAccount } from './Sidebar'

const TAB_COUNT = 4

const TAB_CLASS =
  'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] leading-tight transition-colors'
const SHEET_ROW_CLASS =
  'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800'

export function MobileTabBar({
  accounts,
  showLogout,
}: {
  accounts: SidebarAccount[]
  showLogout: boolean
}) {
  const pathname = usePathname()
  const { sidebarLayout } = useSettings()
  const { progress } = useBulkAnalysis()
  const sheetRef = useRef<HTMLDialogElement>(null)
  const s = getStrings()

  // md:hidden only hides an open sheet: still modal, it would leave the sidebar inert.
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)')
    const close = () => {
      if (query.matches) sheetRef.current?.close()
    }
    query.addEventListener('change', close)
    return () => query.removeEventListener('change', close)
  }, [])

  const shown = sidebarLayout.filter((item) => !item.hidden).map((item) => item.key)
  const hidden = sidebarLayout.filter((item) => item.hidden).map((item) => item.key)
  const tabs = shown.slice(0, TAB_COUNT)
  const rest = [...shown.slice(TAB_COUNT), ...hidden]
  const moreActive = !tabs.some((key) => isLinkActive(pathname, NAV_HREFS[key]))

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
    <>
      <nav
        aria-label={s.nav.tabBar}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-300 bg-white pb-[env(safe-area-inset-bottom)] md:hidden dark:border-zinc-800 dark:bg-zinc-950"
      >
        <div className="flex h-14">
          {tabs.map((key) => {
            const Icon = NAV_ICONS[key]
            const active = isLinkActive(pathname, NAV_HREFS[key])
            return (
              <Link
                key={key}
                href={NAV_HREFS[key]}
                aria-current={active ? 'page' : undefined}
                className={`${TAB_CLASS} ${
                  active
                    ? 'font-medium text-zinc-900 dark:text-white'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Icon className={`size-5 shrink-0 ${active ? 'text-accent' : ''}`} />
                <span className="max-w-full truncate px-1">{s.nav[key]}</span>
              </Link>
            )
          })}
          <button
            type="button"
            onClick={() => sheetRef.current?.showModal()}
            aria-haspopup="dialog"
            className={`${TAB_CLASS} ${
              moreActive
                ? 'font-medium text-zinc-900 dark:text-white'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {progress ? (
              <ProgressRing
                done={progress.gamesDone}
                total={progress.gamesTotal}
                className="text-accent size-5"
                aria-hidden
              />
            ) : (
              <EllipsisIcon className={`size-5 shrink-0 ${moreActive ? 'text-accent' : ''}`} />
            )}
            <span>{s.nav.more}</span>
          </button>
        </div>
      </nav>

      <Dialog
        ref={sheetRef}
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
          {rest.length > 0 && <nav className="flex flex-col gap-0.5">{rest.map(sheetLink)}</nav>}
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
    </>
  )
}
