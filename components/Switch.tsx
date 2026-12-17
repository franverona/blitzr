/** On/off control. Its checkbox is `sr-only`, so wrap it in a `<label>` for clicks to reach it. */
export function Switch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean
  onChange: () => void
  ariaLabel?: string
}) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={ariaLabel}
        className="peer sr-only"
      />
      <span className="peer-checked:bg-accent h-6 w-11 rounded-full bg-zinc-300 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 dark:bg-zinc-700" />
      <span className="pointer-events-none absolute left-1 h-4 w-4 rounded-full bg-white transition-transform peer-checked:translate-x-5" />
    </span>
  )
}
