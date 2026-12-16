import { getStrings } from '@/lib/i18n/strings'

/** The move list's key to its annotation symbols. */
export function AnnotationLegend() {
  const s = getStrings().annotations
  return (
    <details className="shrink-0 border-t border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-500">
      <summary className="cursor-pointer select-none hover:text-zinc-900 dark:hover:text-zinc-300">
        {s.summary}
      </summary>
      <dl className="mt-1.5 grid max-h-48 grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 overflow-y-auto">
        {s.moves.map((entry) => (
          <div key={entry.symbol} className="contents">
            <dt className="font-semibold text-zinc-800 dark:text-zinc-300">{entry.symbol}</dt>
            <dd>{entry.body}</dd>
          </div>
        ))}
        {s.positions.map((entry) => (
          <div key={entry.symbol} className="contents">
            <dt className="font-semibold whitespace-nowrap text-zinc-800 dark:text-zinc-300">
              {entry.symbol}
            </dt>
            <dd>
              {entry.body}{' '}
              <span className="text-zinc-500">
                ({s.asciiLabel} <code>{entry.ascii}</code>)
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 text-zinc-500">{s.reanalyzeNote}</p>
    </details>
  )
}
