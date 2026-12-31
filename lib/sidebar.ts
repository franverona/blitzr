/** Nav sections in their default order. */
export const NAV_KEYS = [
  'today',
  'games',
  'openings',
  'learn',
  'repertoire',
  'drill',
  'puzzles',
  'vision',
  'symbols',
  'blunders',
] as const
export type NavKey = (typeof NAV_KEYS)[number]

export const NAV_HREFS: Record<NavKey, string> = {
  today: '/today',
  games: '/games',
  openings: '/openings',
  learn: '/learn',
  repertoire: '/repertoire',
  drill: '/drill',
  puzzles: '/puzzles',
  vision: '/vision',
  symbols: '/symbols',
  blunders: '/blunders',
}

const NO_TAB_BAR_SECTIONS: readonly NavKey[] = ['learn', 'drill', 'puzzles', 'vision', 'symbols']

/** Whether phones hide the bottom tab bar: the training sections, and any page under a game. */
export function hidesTabBar(pathname: string): boolean {
  return (
    pathname.startsWith(`${NAV_HREFS.games}/`) ||
    NO_TAB_BAR_SECTIONS.some(
      (key) => pathname === NAV_HREFS[key] || pathname.startsWith(`${NAV_HREFS[key]}/`),
    )
  )
}

export interface SidebarItem {
  key: NavKey
  hidden: boolean
}

export const DEFAULT_SIDEBAR_LAYOUT: readonly SidebarItem[] = NAV_KEYS.map((key) => ({
  key,
  hidden: false,
}))

function isNavKey(value: string): value is NavKey {
  return (NAV_KEYS as readonly string[]).includes(value)
}

/**
 * Reads the `blitzr-sidebar` cookie: keys in order joined by `.` (a comma isn't valid in a cookie),
 * hidden ones prefixed with `-`.
 * Unknown and repeated keys are dropped; missing ones (a page added later) are appended, shown.
 */
export function parseSidebarLayout(raw: string | undefined): SidebarItem[] {
  const items: SidebarItem[] = []
  const seen = new Set<NavKey>()
  for (const part of raw?.split('.') ?? []) {
    const hidden = part.startsWith('-')
    const key = hidden ? part.slice(1) : part
    if (!isNavKey(key) || seen.has(key)) continue
    seen.add(key)
    items.push({ key, hidden })
  }
  for (const key of NAV_KEYS) if (!seen.has(key)) items.push({ key, hidden: false })
  return items
}

export function serializeSidebarLayout(layout: readonly SidebarItem[]): string {
  return layout.map(({ key, hidden }) => (hidden ? `-${key}` : key)).join('.')
}

/** Where `/` sends you: the first section shown, or the first one if all are hidden. */
export function homeHref(layout: readonly SidebarItem[]): string {
  const first = layout.find((item) => !item.hidden) ?? layout[0]
  return NAV_HREFS[first?.key ?? NAV_KEYS[0]]
}

/** Moves `activeKey` to where `overKey` is, shifting the items between; unknown keys change nothing. */
export function reorderSidebar(
  layout: readonly SidebarItem[],
  activeKey: string,
  overKey: string,
): SidebarItem[] {
  const next = [...layout]
  const from = next.findIndex((item) => item.key === activeKey)
  const to = next.findIndex((item) => item.key === overKey)
  if (from === -1 || to === -1) return next
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
