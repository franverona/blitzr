'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import { hidesTabBar, NAV_HREFS } from '@/lib/sidebar'
import { MobileNavSheet, MobileNavTriggerIcon } from './MobileNavSheet'
import { isLinkActive, NAV_ICONS } from './NavLinks'
import { useSettings } from './SettingsProvider'
import type { SidebarAccount } from './Sidebar'

const TAB_COUNT = 4

const TAB_CLASS =
  'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] leading-tight transition-colors'

export function MobileTabBar({
  accounts,
  showLogout,
}: {
  accounts: SidebarAccount[]
  showLogout: boolean
}) {
  const pathname = usePathname()
  const { sidebarLayout } = useSettings()
  const sheetRef = useRef<HTMLDialogElement>(null)
  const s = getStrings()

  const shown = sidebarLayout.filter((item) => !item.hidden).map((item) => item.key)
  const hidden = sidebarLayout.filter((item) => item.hidden).map((item) => item.key)
  const tabs = shown.slice(0, TAB_COUNT)
  const rest = [...shown.slice(TAB_COUNT), ...hidden]
  const moreActive = !tabs.some((key) => isLinkActive(pathname, NAV_HREFS[key]))

  if (hidesTabBar(pathname)) return null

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
            <MobileNavTriggerIcon active={moreActive} />
            <span>{s.nav.more}</span>
          </button>
        </div>
      </nav>

      <MobileNavSheet ref={sheetRef} sections={rest} accounts={accounts} showLogout={showLogout} />
    </>
  )
}
