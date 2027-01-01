'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { BulkAnalysisIndicator } from '@/components/BulkAnalysisIndicator'
import { NavLinks } from '@/components/NavLinks'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { getStrings } from '@/lib/i18n/strings'
import { homeHref } from '@/lib/sidebar'
import type { GameSite } from '@/lib/types'
import { ChevronLeftIcon, LogOutIcon, SettingsIcon } from './NavIcons'
import { useSettings } from './SettingsProvider'

// Duplicated in app/(app)/layout.tsx on purpose: a constant exported from a 'use client' module
// reads as undefined in a Server Component.
const COLLAPSED_COOKIE = 'blitzr-sidebar-collapsed'

export interface SidebarAccount {
  site: GameSite
  username: string
  avatarUrl: string | null
  profileUrl: string
}

export function Sidebar({
  accounts,
  initialCollapsed,
  showLogout,
}: {
  /** One per site with a username set. */
  accounts: SidebarAccount[]
  initialCollapsed: boolean
  /** Hosted, behind the login: proxy.ts handles the POST. */
  showLogout: boolean
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed)
  const { sidebarLayout } = useSettings()
  const settingsActive = usePathname() === '/settings'
  const s = getStrings()

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev
      document.cookie = `${COLLAPSED_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`
      return next
    })
  }

  const labelClassName = collapsed ? 'hidden' : ''
  // Icon-only rows need tighter padding or the icon gets clipped off-center.
  const iconRowClassName = collapsed ? 'justify-center px-1.5' : 'justify-start px-3'

  return (
    // The toggle sits on this wrapper because the <aside>'s overflow-y-auto
    // would clip it. `top-9` aligns it with the logo row.
    <div className={`relative hidden h-full shrink-0 md:flex ${collapsed ? 'w-14' : 'w-40'}`}>
      <aside className="flex w-full flex-col gap-4 overflow-y-auto border-r border-zinc-300 bg-white px-2 py-4 dark:border-zinc-800 dark:bg-transparent">
        <Link
          href={homeHref(sidebarLayout)}
          className={`flex h-10 min-w-0 items-center gap-2 text-lg font-semibold tracking-tight ${iconRowClassName}`}
        >
          <Image src="/icon.svg" alt="" width={24} height={24} className="shrink-0" />
          <span className={`truncate ${labelClassName}`}>Blitzr</span>
        </Link>
        <NavLinks collapsed={collapsed} />
        <div className={collapsed ? 'hidden' : ''}>
          <BulkAnalysisIndicator />
        </div>
        {/* One shared mt-auto: separate auto margins would split the free space. */}
        <div className="mt-auto flex flex-col">
          <Link
            href="/settings"
            aria-current={settingsActive ? 'page' : undefined}
            title={s.settings.trigger}
            className={`mb-2 flex items-center gap-2 rounded-md py-2 text-sm transition-colors ${iconRowClassName} ${
              settingsActive
                ? 'bg-accent/20 font-medium text-zinc-900 dark:text-white'
                : 'text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            <SettingsIcon className={`size-5 shrink-0 ${settingsActive ? 'text-accent' : ''}`} />
            <span className={labelClassName}>{s.settings.trigger}</span>
          </Link>
          {showLogout && (
            <form method="post" action="/logout" className="mb-2">
              <button
                type="submit"
                title={s.auth.logOut}
                className={`flex w-full items-center gap-2 rounded-md py-2 text-sm text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 ${iconRowClassName}`}
              >
                <LogOutIcon className="size-5 shrink-0" />
                <span className={labelClassName}>{s.auth.logOut}</span>
              </button>
            </form>
          )}
          {accounts.length > 0 && (
            <ul className="flex flex-col gap-1 border-t border-zinc-200 pt-2 dark:border-zinc-800">
              {accounts.map(({ site, username, avatarUrl, profileUrl }) => (
                <li key={site}>
                  <a
                    href={profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${username} · ${s.common.site[site]}`}
                    className="flex items-center gap-2 rounded-md p-1 transition-colors hover:bg-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <PlayerAvatar username={username} avatarUrl={avatarUrl} />
                    <span className={`min-w-0 leading-tight ${labelClassName}`}>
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
      </aside>
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? s.nav.expand : s.nav.collapse}
        className="absolute top-9 -right-3 z-10 flex size-6 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-600 shadow-sm hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <ChevronLeftIcon
          className={`size-3.5 transition-transform ${collapsed ? 'rotate-180' : ''}`}
        />
      </button>
    </div>
  )
}
