import { CardFacts, CardList } from './CardList'
import { TableShell } from './TableShell'

/** `/vision/stats` and `/symbols/stats`: one row per category played. */
export function RunStatsTable({
  labels,
  rows,
}: {
  labels: Record<'mode' | 'type' | 'runs' | 'best' | 'average' | 'last', string>
  rows: {
    key: string
    mode: string
    type: string
    runs: number
    best: number | null
    recentAverage: number | null
    last: number | null
  }[]
}) {
  return (
    <>
      <CardList>
        {rows.map((r) => (
          <li key={r.key} className="flex flex-col gap-1.5 px-3 py-2.5">
            <span>
              <span className="font-medium">{r.mode}</span>{' '}
              <span className="text-zinc-600 dark:text-zinc-400">· {r.type}</span>
            </span>
            <CardFacts
              className="grid-cols-[1fr_1fr_1.8fr_1fr]"
              facts={[
                { label: labels.runs, value: r.runs },
                {
                  label: labels.best,
                  value: <span className="font-semibold">{r.best ?? '—'}</span>,
                },
                { label: labels.average, value: r.recentAverage ?? '—' },
                { label: labels.last, value: r.last ?? '—' },
              ]}
            />
          </li>
        ))}
      </CardList>
      <TableShell
        className="hidden md:block"
        head={
          <>
            <th className="px-3 py-2">{labels.mode}</th>
            <th className="px-3 py-2">{labels.type}</th>
            <th className="px-3 py-2 text-right">{labels.runs}</th>
            <th className="px-3 py-2 text-right">{labels.best}</th>
            <th className="px-3 py-2 text-right">{labels.average}</th>
            <th className="px-3 py-2 text-right">{labels.last}</th>
          </>
        }
      >
        {rows.map((r) => (
          <tr key={r.key} className="border-t border-zinc-200 dark:border-zinc-800">
            <td className="px-3 py-2">{r.mode}</td>
            <td className="px-3 py-2">{r.type}</td>
            <td className="px-3 py-2 text-right tabular-nums">{r.runs}</td>
            <td className="px-3 py-2 text-right font-semibold tabular-nums">{r.best ?? '—'}</td>
            <td className="px-3 py-2 text-right tabular-nums">{r.recentAverage ?? '—'}</td>
            <td className="px-3 py-2 text-right tabular-nums">{r.last ?? '—'}</td>
          </tr>
        ))}
      </TableShell>
    </>
  )
}
