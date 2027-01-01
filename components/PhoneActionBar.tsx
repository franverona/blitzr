import type { ReactNode } from 'react'

/** A row of buttons pinned to the bottom of a phone's screen, and a plain row from `md`. Like
 *  `BoardNavControls`, a page using it must hide the tab bar (`hidesTabBar()`). */
export function PhoneActionBar({
  className = '',
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      data-board-nav
      className={`flex flex-wrap gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:border-t max-md:border-zinc-300 max-md:bg-zinc-100 max-md:px-3 max-md:pt-3 max-md:pb-[calc(0.75rem+env(safe-area-inset-bottom))] max-md:dark:border-zinc-800 max-md:dark:bg-zinc-950 max-md:[&>button]:min-h-11 max-md:[&>button]:flex-1 ${className}`}
    >
      {children}
    </div>
  )
}
