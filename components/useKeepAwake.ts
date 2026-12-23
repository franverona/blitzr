'use client'

import { useEffect } from 'react'

/** Stops the screen from locking while mounted. No-op without HTTPS (or localhost) or support. */
export function useKeepAwake() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let pending = false
    let unmounted = false

    async function acquire() {
      if (pending || unmounted || document.hidden || (lock && !lock.released)) return
      pending = true
      try {
        lock = await navigator.wakeLock.request('screen')
        if (unmounted) await lock.release()
      } catch {
        // Refused (e.g. battery saver): the next tap retries.
      } finally {
        pending = false
      }
    }

    void acquire()
    // The browser drops the lock whenever the page is hidden, and may refuse one before a tap.
    document.addEventListener('visibilitychange', acquire)
    document.addEventListener('pointerup', acquire)
    return () => {
      unmounted = true
      document.removeEventListener('visibilitychange', acquire)
      document.removeEventListener('pointerup', acquire)
      lock?.release().catch(() => {})
    }
  }, [])
}
