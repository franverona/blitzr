import type { ComponentProps } from 'react'

const R = 7
const C = 2 * Math.PI * R

/** Determinate counterpart to `Spinner`: an arc filling clockwise from 12 o'clock. */
export function ProgressRing({
  done,
  total,
  className = 'size-4',
  ...props
}: { done: number; total: number } & ComponentProps<'svg'>) {
  const ratio = total > 0 ? Math.min(done / total, 1) : 0
  return (
    <svg
      viewBox="0 0 18 18"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      {...props}
      className={`shrink-0 -rotate-90 ${className}`}
    >
      <circle
        cx="9"
        cy="9"
        r={R}
        fill="none"
        strokeWidth="2.5"
        className="stroke-zinc-300 dark:stroke-zinc-700"
      />
      <circle
        cx="9"
        cy="9"
        r={R}
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - ratio)}
        className="stroke-zinc-600 transition-[stroke-dashoffset] duration-300 dark:stroke-zinc-300"
      />
    </svg>
  )
}
