import Link from 'next/link'
import { getSymbolStats } from '@/app/actions'
import { Card } from '@/components/Card'
import { PageHeader } from '@/components/PageHeader'
import { ResetSymbolStatsButton } from '@/components/ResetSymbolStatsButton'
import { ScoreChart } from '@/components/ScoreChart'
import { TableShell } from '@/components/TableShell'
import { LINK_CLASS } from '@/components/styles'
import { getStrings } from '@/lib/i18n/strings'
import { symbolCategoryKey, type SymbolCategoryStats } from '@/lib/symbolStats'

export default async function SymbolStatsPage() {
  const s = getStrings()
  const t = s.symbols
  const stats = await getSymbolStats()
  // Every format of every mode would be mostly empty rows; only what's been played.
  const played = stats.filter((c) => c.runs > 0)
  const typeLabel = (c: SymbolCategoryStats) =>
    c.setSize === null ? t.formats[c.format] : `${t.formats[c.format]} · ${c.setSize}`
  const key = (c: SymbolCategoryStats) => symbolCategoryKey(c.mode, c.format, c.setSize)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.stats.title}
        subtitle={<p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stats.intro}</p>}
        actions={
          <Link href="/symbols" className={`text-sm ${LINK_CLASS}`}>
            {t.stats.back}
          </Link>
        }
      />
      {played.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stats.empty}</p>
      ) : (
        <>
          <TableShell
            head={
              <>
                <th className="px-3 py-2">{t.stats.mode}</th>
                <th className="px-3 py-2">{t.stats.type}</th>
                <th className="px-3 py-2 text-right">{t.stats.runs}</th>
                <th className="px-3 py-2 text-right">{t.stats.best}</th>
                <th className="px-3 py-2 text-right">{t.stats.average}</th>
                <th className="px-3 py-2 text-right">{t.stats.last}</th>
              </>
            }
          >
            {played.map((c) => (
              <tr key={key(c)} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-3 py-2">{t.modes[c.mode]}</td>
                <td className="px-3 py-2">{typeLabel(c)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.runs}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{c.best ?? '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.recentAverage ?? '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.last ?? '—'}</td>
              </tr>
            ))}
          </TableShell>
          <div className="grid gap-4 md:grid-cols-2">
            {played.map((c) => (
              <Card key={key(c)} title={`${t.modes[c.mode]} · ${typeLabel(c)}`}>
                <ScoreChart
                  series={c.series}
                  label={t.stats.chartLabel(t.modes[c.mode], typeLabel(c))}
                />
              </Card>
            ))}
          </div>
          {/* At the bottom, away from where /symbols' stats link sits, so a double click can't
              open it. */}
          <div className="flex flex-col gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <ResetSymbolStatsButton />
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {s.settings.resetSymbolsHint}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
