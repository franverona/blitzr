import { getStrings } from '@/lib/i18n/strings'

/** Which side the board is seen from: with `both` it flips per prompt, and an empty board looks
 *  the same either way. */
export function ViewFrom({ color }: { color: 'white' | 'black' }) {
  return (
    <span className="mb-1 inline-flex w-fit items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
      <span
        aria-hidden
        className={`size-4 shrink-0 rounded-full border ${
          color === 'white'
            ? 'border-zinc-400 bg-white dark:border-zinc-300'
            : 'border-zinc-900 bg-zinc-900 dark:border-zinc-400 dark:bg-black'
        }`}
      />
      {getStrings().vision.viewFrom(color)}
    </span>
  )
}
