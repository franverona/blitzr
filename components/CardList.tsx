import type { ReactNode } from 'react'

/** A table's phone version, `<li>` cards in its frame; the `TableShell` gets `hidden md:block`. */
export function CardList({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-300 bg-white text-sm shadow-sm md:hidden dark:divide-zinc-800 dark:border-zinc-800 dark:bg-transparent dark:shadow-none">
      {children}
    </ul>
  )
}

/** A card's labelled values, in columns. `className` sets how many. */
export function CardFacts({
  facts,
  className,
}: {
  facts: { label: string; value: ReactNode }[]
  className: string
}) {
  return (
    <dl className={`grid gap-x-3 gap-y-1.5 ${className}`}>
      {facts.map(({ label, value }) => (
        <div key={label} className="flex flex-col gap-0.5">
          <dt className="text-xs text-zinc-500 dark:text-zinc-400">{label}</dt>
          <dd className="tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
