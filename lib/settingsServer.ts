import { cookies } from 'next/headers'
import { cache } from 'react'
import { getRepository } from './db'
import { parseSettings, settingsFromCookies, type Settings } from './settings'

export const SETTING_PREFIX = 'setting.'

/** The defaults on a database error: the page's own error boundary reports it. */
export const getSettings = cache(async (): Promise<Settings> => {
  // Outside the try: it throws to keep `next build` from prerendering.
  const jar = await cookies()
  try {
    const repo = getRepository()
    const stored = await repo.listAppState(SETTING_PREFIX)
    if (Object.keys(stored).length > 0) return parseSettings(stored)
    // Settings were cookies once: the first browser with any hands them to every device.
    const old = settingsFromCookies((name) => jar.get(name)?.value)
    if (Object.keys(old).length === 0) return parseSettings({})
    await repo.addAppState(SETTING_PREFIX, old)
    return parseSettings(await repo.listAppState(SETTING_PREFIX))
  } catch {
    return parseSettings({})
  }
})
