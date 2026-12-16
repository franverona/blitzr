'use client'

import { useRouter } from 'next/navigation'
import { useOptimistic, useTransition } from 'react'
import { daysAgo, LAST_WEEK_SINCE_DAYS } from '@/lib/dates'
import { getStrings } from '@/lib/i18n/strings'
import { chipClass, INPUT_CLASS } from '@/components/styles'
import { startRouteProgress } from './RouteProgressBar'
import { useDateRangePending } from './DateRangePending'

const PRESETS = [
  { key: 'today', sinceDays: 0 },
  { key: 'last3Days', sinceDays: 2 },
  { key: 'lastWeek', sinceDays: LAST_WEEK_SINCE_DAYS },
  { key: 'last2Weeks', sinceDays: 13 },
] as const

/** URL-driven (`?from=&to=`, or `?range=all`) date range that scopes all of /blunders. */
export function DateRangeFilter(props: { from?: string; to?: string }) {
  const router = useRouter()
  const s = getStrings()
  const [, localTransition] = useTransition()
  const startTransition = useDateRangePending()?.startTransition ?? localTransition
  // The stats take a while to recompute, so the picked range shows as active right away.
  const [{ from, to }, setRange] = useOptimistic(props)

  function navigate(next: { from?: string; to?: string }) {
    const merged = { from, to, ...next }
    if ((merged.from || '') === (from || '') && (merged.to || '') === (to || '')) return
    const params = new URLSearchParams()
    for (const [key, val] of Object.entries(merged)) {
      if (val) params.set(key, val)
    }
    // No dates at all means the page's default range, so all time is spelled out.
    if (!params.size) params.set('range', 'all')
    startRouteProgress()
    startTransition(() => {
      setRange(merged)
      router.push(`/blunders?${params}`)
    })
  }

  const today = daysAgo(0)

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => navigate({ from: '', to: '' })}
          className={chipClass(!from && !to)}
        >
          {s.dateRangeFilter.presets.allTime}
        </button>
        {PRESETS.map((preset) => {
          const presetFrom = daysAgo(preset.sinceDays)
          const active = from === presetFrom && to === today
          return (
            <button
              key={preset.key}
              type="button"
              onClick={() => navigate({ from: presetFrom, to: today })}
              className={chipClass(active)}
            >
              {s.dateRangeFilter.presets[preset.key]}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          {s.dateRangeFilter.from}
          <input
            type="date"
            value={from ?? ''}
            max={to || undefined}
            onChange={(e) => navigate({ from: e.target.value })}
            className={INPUT_CLASS}
          />
        </label>
        <label className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
          {s.dateRangeFilter.to}
          <input
            type="date"
            value={to ?? ''}
            min={from || undefined}
            onChange={(e) => navigate({ to: e.target.value })}
            className={INPUT_CLASS}
          />
        </label>
        {(from || to) && (
          <button
            type="button"
            onClick={() => navigate({ from: '', to: '' })}
            className="text-zinc-600 hover:underline dark:text-zinc-400"
          >
            {s.dateRangeFilter.clear}
          </button>
        )}
      </div>
    </div>
  )
}
