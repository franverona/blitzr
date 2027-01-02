import { describe, expect, it } from 'vitest'
import { parseSettings } from '@/lib/settings'
import { changeSetting, receiveSettings, type SyncedSettings } from '@/lib/settingsSync'

const initial: SyncedSettings = { settings: parseSettings({}), replaced: {} }

describe('receiveSettings', () => {
  it("takes another device's change", () => {
    const { settings } = receiveSettings(
      initial,
      parseSettings({ theme: 'light', boardColor: 'blue' }),
    )
    expect(settings).toEqual(parseSettings({ theme: 'light', boardColor: 'blue' }))
  })

  it('keeps unchanged values by reference', () => {
    const { settings } = receiveSettings(initial, parseSettings({ theme: 'light' }))
    expect(settings.sidebar).toBe(initial.settings.sidebar)
  })

  it('keeps a change made here over a render from before it was saved', () => {
    const changed = changeSetting(initial, 'theme', 'light')
    const { settings } = receiveSettings(changed, parseSettings({ boardColor: 'blue' }))
    expect(settings).toEqual(parseSettings({ theme: 'light', boardColor: 'blue' }))
  })

  it('ignores every value passed through on the way to the current one', () => {
    let state = changeSetting(initial, 'boardColor', 'blue')
    state = changeSetting(state, 'boardColor', 'purple')
    state = receiveSettings(state, parseSettings({ boardColor: 'blue' }))
    state = receiveSettings(state, parseSettings({}))
    expect(state.settings.boardColor).toBe('purple')
  })

  it('takes the old value back once the server has had the new one', () => {
    let state = changeSetting(initial, 'theme', 'light')
    state = receiveSettings(state, parseSettings({ theme: 'light' }))
    state = receiveSettings(state, parseSettings({ theme: 'dark' }))
    expect(state.settings.theme).toBe('dark')
  })

  it('takes a value this tab never had over its own change', () => {
    const changed = changeSetting(initial, 'boardColor', 'blue')
    const { settings } = receiveSettings(changed, parseSettings({ boardColor: 'teal' }))
    expect(settings.boardColor).toBe('teal')
  })
})
