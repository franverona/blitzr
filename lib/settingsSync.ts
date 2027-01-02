import type { SettingKey, Settings } from './settings'

export interface SyncedSettings {
  settings: Settings
  /** Per setting changed in this tab, the values it had before (as JSON). */
  replaced: Partial<Record<SettingKey, string[]>>
}

export function changeSetting<K extends SettingKey>(
  { settings, replaced }: SyncedSettings,
  key: K,
  value: Settings[K],
): SyncedSettings {
  return {
    settings: { ...settings, [key]: value },
    replaced: { ...replaced, [key]: [...(replaced[key] ?? []), JSON.stringify(settings[key])] },
  }
}

/**
 * Takes another device's changes from a fresh server render. A value this tab has since replaced is
 * left out: that render may have read the database before our save landed.
 */
export function receiveSettings(state: SyncedSettings, server: Settings): SyncedSettings {
  const settings = { ...state.settings }
  const replaced = { ...state.replaced }
  function receive<K extends SettingKey>(key: K) {
    const value = JSON.stringify(server[key])
    if (value === JSON.stringify(settings[key])) {
      delete replaced[key]
    } else if (!replaced[key]?.includes(value)) {
      settings[key] = server[key]
      delete replaced[key]
    }
  }
  for (const key of Object.keys(server) as SettingKey[]) receive(key)
  return { settings, replaced }
}
