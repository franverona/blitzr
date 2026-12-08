'use client'

import {
  createContext,
  useContext,
  useTransition,
  type ReactNode,
  type TransitionStartFunction,
} from 'react'

type DateRangePending = { isPending: boolean; startTransition: TransitionStartFunction }

const DateRangePendingContext = createContext<DateRangePending | null>(null)

/** Shares `DateRangeFilter`'s navigation transition, so the stats it scopes can show it's pending. */
export function DateRangePendingProvider({ children }: { children: ReactNode }) {
  const [isPending, startTransition] = useTransition()
  return (
    <DateRangePendingContext.Provider value={{ isPending, startTransition }}>
      {children}
    </DateRangePendingContext.Provider>
  )
}

export function useDateRangePending(): DateRangePending | null {
  return useContext(DateRangePendingContext)
}
