'use client'

import { useSyncExternalStore } from 'react'
import { Toaster as HotToaster, resolveValue, toast } from 'react-hot-toast'

const PHONE_QUERY = '(max-width: 767.98px)'

function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Mounted once in the app shell (app/(app)/layout.tsx); anything calls `toast()` /
 *  `toast.error()`. Click dismisses. */
export function Toaster() {
  // Phones: at the bottom it would cover the tab bar and the pinned board controls.
  const phone = useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  )
  return (
    <HotToaster
      position={phone ? 'top-center' : 'bottom-right'}
      containerStyle={phone ? { top: 'calc(1rem + env(safe-area-inset-top))' } : undefined}
      toastOptions={{ duration: 4000 }}
    >
      {(t) => (
        <div
          {...t.ariaProps}
          onClick={() => toast.dismiss(t.id)}
          className={`flex max-w-sm cursor-pointer flex-col items-start gap-2 rounded-md border px-4 py-2.5 text-sm shadow-lg transition-opacity ${
            t.visible ? 'opacity-100' : 'opacity-0'
          } ${
            t.type === 'error'
              ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200'
              : 'border-zinc-300 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'
          }`}
        >
          {resolveValue(t.message, t)}
        </div>
      )}
    </HotToaster>
  )
}
