'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import { hidesTabBar, homeHref } from '@/lib/sidebar'
import { MobileNavSheet, MobileNavTriggerIcon } from './MobileNavSheet'
import { useSettings } from './SettingsProvider'
import type { SidebarAccount } from './Sidebar'

/** Phones' logo row, with a button to every section on the pages that hide the tab bar. */
export function MobileHeader({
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

  const sections = [
    ...sidebarLayout.filter((item) => !item.hidden),
    ...sidebarLayout.filter((item) => item.hidden),
  ].map((item) => item.key)

  return (
    <div className="mb-3 flex items-center justify-between md:hidden">
      <Link
        href={homeHref(sidebarLayout)}
        className="-my-2.5 flex min-h-11 w-fit items-center gap-2 font-semibold tracking-tight"
      >
        <Image src="/icon.svg" alt="" width={20} height={20} className="shrink-0" />
        Blitzr
      </Link>
      {hidesTabBar(pathname) && (
        <>
          <button
            type="button"
            onClick={() => sheetRef.current?.showModal()}
            aria-haspopup="dialog"
            aria-label={s.nav.more}
            className="-my-2.5 -mr-2 flex size-11 items-center justify-center text-zinc-600 dark:text-zinc-400"
          >
            <MobileNavTriggerIcon />
          </button>
          <MobileNavSheet
            ref={sheetRef}
            sections={sections}
            accounts={accounts}
            showLogout={showLogout}
          />
        </>
      )}
    </div>
  )
}
