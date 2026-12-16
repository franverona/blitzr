import { SEGMENTED_CLASS, segmentClass } from './styles'

/** A labelled single-choice row of segments, with optional help below. */
export function Segmented<T extends string>({
  label,
  options,
  selected,
  onSelect,
  help,
}: {
  label: string
  options: { id: T; label: string }[]
  selected: T
  onSelect: (id: T) => void
  help?: string
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      <div role="radiogroup" aria-label={label} className={`${SEGMENTED_CLASS} w-fit flex-wrap`}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={o.id === selected}
            onClick={() => onSelect(o.id)}
            className={segmentClass(o.id === selected)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {help && <span className="text-zinc-600 dark:text-zinc-400">{help}</span>}
    </div>
  )
}
