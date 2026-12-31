import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SIDEBAR_LAYOUT,
  hidesTabBar,
  homeHref,
  NAV_KEYS,
  parseSidebarLayout,
  reorderSidebar,
  serializeSidebarLayout,
} from '@/lib/sidebar'

describe('parseSidebarLayout', () => {
  it('defaults to every section, shown, in order', () => {
    expect(parseSidebarLayout(undefined)).toEqual(DEFAULT_SIDEBAR_LAYOUT)
    expect(parseSidebarLayout('')).toEqual(DEFAULT_SIDEBAR_LAYOUT)
    expect(parseSidebarLayout('%%garbage%%')).toEqual(DEFAULT_SIDEBAR_LAYOUT)
  })

  it('keeps the saved order and hidden flags', () => {
    const layout = parseSidebarLayout('drill.-openings.today')
    expect(layout.slice(0, 3)).toEqual([
      { key: 'drill', hidden: false },
      { key: 'openings', hidden: true },
      { key: 'today', hidden: false },
    ])
  })

  it('drops unknown and repeated keys and appends missing ones, shown', () => {
    const layout = parseSidebarLayout('blunders.nope.-blunders.toString.-')
    expect(layout[0]).toEqual({ key: 'blunders', hidden: false })
    expect(layout.map((i) => i.key)).toEqual([
      'blunders',
      ...NAV_KEYS.filter((k) => k !== 'blunders'),
    ])
    expect(layout.slice(1).every((i) => !i.hidden)).toBe(true)
  })

  it('round-trips through serializeSidebarLayout', () => {
    const raw = 'games.-openings.today.learn.repertoire.drill.puzzles.vision.-symbols.blunders'
    expect(serializeSidebarLayout(parseSidebarLayout(raw))).toBe(raw)
  })
})

describe('reorderSidebar', () => {
  const keys = (layout: { key: string }[]) => layout.map((i) => i.key)

  it('moves an item down, shifting the ones between up', () => {
    expect(keys(reorderSidebar(DEFAULT_SIDEBAR_LAYOUT, 'openings', 'drill')).slice(0, 6)).toEqual([
      'today',
      'games',
      'learn',
      'repertoire',
      'drill',
      'openings',
    ])
  })

  it('moves an item up to the top', () => {
    expect(keys(reorderSidebar(DEFAULT_SIDEBAR_LAYOUT, 'blunders', 'today'))[0]).toBe('blunders')
  })

  it('keeps hidden flags with their item', () => {
    const layout = parseSidebarLayout('-openings')
    const moved = reorderSidebar(layout, 'openings', 'blunders')
    expect(moved.at(-1)).toEqual({ key: 'openings', hidden: true })
  })

  it('changes nothing for the same or an unknown key', () => {
    expect(reorderSidebar(DEFAULT_SIDEBAR_LAYOUT, 'games', 'games')).toEqual(DEFAULT_SIDEBAR_LAYOUT)
    expect(reorderSidebar(DEFAULT_SIDEBAR_LAYOUT, 'nope', 'games')).toEqual(DEFAULT_SIDEBAR_LAYOUT)
  })
})

describe('hidesTabBar', () => {
  it.each([
    '/games/123',
    '/games/123/play',
    '/learn',
    '/learn/italian',
    '/drill',
    '/puzzles/1',
    '/vision/stats',
    '/symbols',
  ])('hides it on %s', (path) => expect(hidesTabBar(path)).toBe(true))

  it.each(['/today', '/games', '/openings', '/repertoire', '/blunders', '/settings'])(
    'keeps it on %s',
    (path) => expect(hidesTabBar(path)).toBe(false),
  )
})

describe('homeHref', () => {
  it('is the first section shown', () => {
    expect(homeHref(DEFAULT_SIDEBAR_LAYOUT)).toBe('/today')
    expect(homeHref(parseSidebarLayout('-today.-games.drill'))).toBe('/drill')
  })

  it('falls back to the first section when every one is hidden', () => {
    const allHidden = parseSidebarLayout(NAV_KEYS.map((k) => `-${k}`).join('.'))
    expect(homeHref(reorderSidebar(allHidden, 'puzzles', 'today'))).toBe('/puzzles')
  })
})
