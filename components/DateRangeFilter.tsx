'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useOptimistic, useRef, useState, useTransition } from 'react'
import { daysAgo, LAST_WEEK_SINCE_DAYS } from '@/lib/dates'
import { getStrings } from '@/lib/i18n/strings'
import { chipClass, INPUT_CLASS } from '@/components/styles'
import { startRouteProgress } from './RouteProgressBar'
import { useDateRangePending } from './DateRangePending'
import { scrollWithin } from './scrollWithin'

const PRESETS = [
  { key: 'today', sinceDays: 0 },
  { key: 'last3Days', sinceDays: 2 },
  { key: 'lastWeek', sinceDays: LAST_WEEK_SINCE_DAYS },
  { key: 'last2Weeks', sinceDays: 13 },
] as const

const PHONE_CHIP_CLASS = 'max-md:min-h-11 max-md:shrink-0 max-md:whitespace-nowrap'

/** URL-driven (`?from=&to=`, or `?range=all`) date range that scopes all of /blunders. */
export function DateRangeFilter(props: { from?: string; to?: string }) {
  const router = useRouter()
  const s = getStrings()
  const datesId = useId()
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
  const activePreset = PRESETS.find((p) => from === daysAgo(p.sinceDays) && to === today)?.key
  const custom = Boolean(from || to) && !activePreset
  // Phones only: the date inputs always show from `md`.
  const [datesOpen, setDatesOpen] = useState(custom)
  const presetsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const active = presetsRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (active) scrollWithin(presetsRef.current!, active, 'x', true)
  }, [activePreset])

  const presetClass = (active: boolean) => `${chipClass(active)} ${PHONE_CHIP_CLASS}`

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <div
        ref={presetsRef}
        className="relative flex items-center gap-1.5 max-md:min-w-0 max-md:flex-1 max-md:[scrollbar-width:none] max-md:overflow-x-auto md:flex-wrap"
      >
        <button
          type="button"
          onClick={() => navigate({ from: '', to: '' })}
          aria-pressed={!from && !to}
          className={presetClass(!from && !to)}
        >
          {s.dateRangeFilter.presets.allTime}
        </button>
        {PRESETS.map((preset) => {
          const active = preset.key === activePreset
          return (
            <button
              key={preset.key}
              type="button"
              onClick={() => navigate({ from: daysAgo(preset.sinceDays), to: today })}
              aria-pressed={active}
              className={presetClass(active)}
            >
              {s.dateRangeFilter.presets[preset.key]}
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => setDatesOpen((open) => !open)}
        aria-expanded={datesOpen}
        aria-controls={datesId}
        className={`md:hidden ${presetClass(custom)}`}
      >
        {s.dateRangeFilter.dates}{' '}
        <span aria-hidden className={`inline-block ${datesOpen ? 'rotate-180' : ''}`}>
          ▾
        </span>
      </button>

      <div
        id={datesId}
        className={`flex flex-wrap items-center gap-2 max-md:w-full ${datesOpen ? '' : 'max-md:hidden'}`}
      >
        <label className="flex items-center gap-1.5 text-zinc-600 max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:items-start dark:text-zinc-400">
          {s.dateRangeFilter.from}
          <input
            type="date"
            value={from ?? ''}
            max={to || undefined}
            onChange={(e) => navigate({ from: e.target.value })}
            className={`max-md:min-h-11 max-md:w-full max-md:min-w-0 ${INPUT_CLASS}`}
          />
        </label>
        <label className="flex items-center gap-1.5 text-zinc-600 max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:items-start dark:text-zinc-400">
          {s.dateRangeFilter.to}
          <input
            type="date"
            value={to ?? ''}
            min={from || undefined}
            onChange={(e) => navigate({ to: e.target.value })}
            className={`max-md:min-h-11 max-md:w-full max-md:min-w-0 ${INPUT_CLASS}`}
          />
        </label>
        {(from || to) && (
          <button
            type="button"
            onClick={() => navigate({ from: '', to: '' })}
            className="text-zinc-600 hover:underline max-md:hidden dark:text-zinc-400"
          >
            {s.dateRangeFilter.clear}
          </button>
        )}
      </div>
    </div>
  )
}
