import { getStrings } from '@/lib/i18n/strings'

/** A piece-colored disc and "White/Black to move"; `compact` keeps only the disc (label in its tooltip). */
export function SideToMove({
  color,
  compact = false,
  className = '',
}: {
  color: 'white' | 'black'
  compact?: boolean
  className?: string
}) {
  const label = getStrings().puzzles.toMove(color)
  return (
    <span
      title={compact ? label : undefined}
      className={`inline-flex shrink-0 items-center gap-2 ${compact ? '' : 'text-base font-semibold text-zinc-900 dark:text-zinc-100'} ${className}`}
    >
      <span
        aria-hidden
        className={`shrink-0 rounded-full border ${compact ? 'size-3' : 'size-4'} ${
          color === 'white'
            ? 'border-zinc-400 bg-white dark:border-zinc-300'
            : 'border-zinc-900 bg-zinc-900 dark:border-zinc-400 dark:bg-black'
        }`}
      />
      {compact ? <span className="sr-only">{label}</span> : label}
    </span>
  )
}
