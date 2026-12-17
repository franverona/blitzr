'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useId, useState } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import { NAV_HREFS, type NavKey } from '@/lib/sidebar'
import {
  AnnotationIcon,
  ChessPawnIcon,
  ChevronLeftIcon,
  DumbbellIcon,
  EyeIcon,
  GraduationCapIcon,
  LibraryBigIcon,
  PuzzleIcon,
  ShieldAlertIcon,
  SunIcon,
  SwatchBookIcon,
} from './NavIcons'
import { useSettings } from './SettingsProvider'

export const NAV_ICONS: Record<NavKey, typeof SunIcon> = {
  today: SunIcon,
  games: ChessPawnIcon,
  openings: SwatchBookIcon,
  learn: GraduationCapIcon,
  repertoire: LibraryBigIcon,
  drill: DumbbellIcon,
  puzzles: PuzzleIcon,
  vision: EyeIcon,
  symbols: AnnotationIcon,
  blunders: ShieldAlertIcon,
}

const ROW_CLASS = 'flex items-center gap-2 rounded-md py-2 text-sm transition-colors'
const IDLE_CLASS =
  'text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'

function isLinkActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function NavLinks({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname()
  const { sidebarLayout } = useSettings()
  const s = getStrings()
  const moreId = useId()
  // Icon-only rows need tighter padding or the icon gets clipped off-center.
  const iconRowClassName = collapsed
    ? 'justify-center px-1.5'
    : 'justify-center px-1.5 md:justify-start md:px-3'
  const labelClassName = collapsed ? 'hidden' : 'hidden md:inline'

  const shown = sidebarLayout.filter((item) => !item.hidden).map((item) => item.key)
  const hidden = sidebarLayout.filter((item) => item.hidden).map((item) => item.key)
  const hiddenActive = hidden.some((key) => isLinkActive(pathname, NAV_HREFS[key]))
  const [expanded, setExpanded] = useState(hiddenActive)
  // Opens on arriving at a hidden page, so the current page is never out of sight.
  const [openedFor, setOpenedFor] = useState(pathname)
  if (openedFor !== pathname) {
    setOpenedFor(pathname)
    if (hiddenActive) setExpanded(true)
  }

  function renderLink(key: NavKey) {
    const href = NAV_HREFS[key]
    const Icon = NAV_ICONS[key]
    const isActive = isLinkActive(pathname, href)
    const label = s.nav[key]
    return (
      <Link
        key={key}
        href={href}
        aria-current={isActive ? 'page' : undefined}
        title={label}
        className={`${ROW_CLASS} ${iconRowClassName} ${
          isActive ? 'bg-accent/20 font-medium text-zinc-900 dark:text-white' : IDLE_CLASS
        }`}
      >
        <Icon className={`size-5 shrink-0 ${isActive ? 'text-accent' : ''}`} />
        <span className={labelClassName}>{label}</span>
      </Link>
    )
  }

  return (
    <nav className="flex flex-col gap-0.5">
      {shown.map(renderLink)}
      {hidden.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            aria-controls={moreId}
            title={s.nav.more}
            className={`${ROW_CLASS} ${iconRowClassName} ${IDLE_CLASS}`}
          >
            <ChevronLeftIcon
              className={`size-5 shrink-0 transition-transform ${expanded ? 'rotate-90' : '-rotate-90'}`}
            />
            <span className={labelClassName}>{s.nav.more}</span>
          </button>
          {expanded && (
            <div
              id={moreId}
              className={`flex flex-col gap-0.5 ${collapsed ? '' : 'md:ml-3 md:border-l md:border-zinc-200 md:pl-1 md:dark:border-zinc-800'}`}
            >
              {hidden.map(renderLink)}
            </div>
          )}
        </>
      )}
    </nav>
  )
}
