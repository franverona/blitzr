import { describe, expect, it } from 'vitest'
import { isValidSetting, parseSettings, settingsFromCookies } from '@/lib/settings'
import { DEFAULT_SIDEBAR_LAYOUT, parseSidebarLayout, serializeSidebarLayout } from '@/lib/sidebar'

describe('parseSettings', () => {
  it('falls back to the defaults', () => {
    const defaults = {
      theme: 'dark',
      boardColor: 'green',
      pieceSet: 'default',
      showCoordinates: true,
      moveNotation: 'figurine',
      moveSounds: true,
      playSpeed: 'normal',
      analysisStrength: 'normal',
      hideEngineHints: false,
      trainingOrientation: 'auto',
      drillSessionSize: 15,
      drillAutoAdvance: false,
      autoAdvancePuzzles: false,
      sidebar: DEFAULT_SIDEBAR_LAYOUT,
    }
    expect(parseSettings({})).toEqual(defaults)
    expect(parseSettings({ theme: 'pink', analysisStrength: 'toString' })).toEqual(defaults)
  })

  it('reads stored values', () => {
    expect(
      parseSettings({ theme: 'light', moveSounds: '0', hideEngineHints: '1', boardColor: 'blue' }),
    ).toMatchObject({
      theme: 'light',
      moveSounds: false,
      hideEngineHints: true,
      boardColor: 'blue',
    })
  })
})

describe('isValidSetting', () => {
  it('accepts only known keys with a value in stored form', () => {
    expect(isValidSetting('theme', 'light')).toBe(true)
    expect(isValidSetting('moveSounds', '0')).toBe(true)
    expect(isValidSetting('drillSessionSize', '15')).toBe(true)
    expect(isValidSetting('sidebar', serializeSidebarLayout(DEFAULT_SIDEBAR_LAYOUT))).toBe(true)
    expect(isValidSetting('theme', 'pink')).toBe(false)
    expect(isValidSetting('moveSounds', 'yes')).toBe(false)
    expect(isValidSetting('sidebar', 'nope')).toBe(false)
    expect(isValidSetting('onboarding_step', 'done')).toBe(false)
    expect(isValidSetting('toString', 'x')).toBe(false)
    expect(isValidSetting('theme', 1)).toBe(false)
  })
})

describe('settingsFromCookies', () => {
  it('takes only the cookies present, completing an old sidebar', () => {
    const jar: Record<string, string> = {
      'blitzr-board-color': 'brown',
      'blitzr-drill-auto-advance': '1',
      'blitzr-sidebar': 'games.-today',
      'blitzr-sidebar-collapsed': '1',
    }
    expect(settingsFromCookies((name) => jar[name])).toEqual({
      boardColor: 'brown',
      drillAutoAdvance: '1',
      sidebar: serializeSidebarLayout(parseSidebarLayout('games.-today')),
    })
  })
})
