import Link from 'next/link'
import { getSymbolConfusion, getSymbolStats } from '@/app/actions'
import { Card, SectionLabel } from '@/components/Card'
import { PageHeader } from '@/components/PageHeader'
import { ResetSymbolStatsButton } from '@/components/ResetSymbolStatsButton'
import { ScoreChart } from '@/components/ScoreChart'
import { TableShell } from '@/components/TableShell'
import { LINK_CLASS } from '@/components/styles'
import { getStrings } from '@/lib/i18n/strings'
import { symbolOf, type SymbolAnswer } from '@/lib/symbols'
import {
  symbolCategoryKey,
  topConfusion,
  type SymbolCategoryStats,
  type SymbolConfusion,
} from '@/lib/symbolStats'

export default async function SymbolStatsPage() {
  const s = getStrings()
  const t = s.symbols
  const [stats, confusion] = await Promise.all([getSymbolStats(), getSymbolConfusion()])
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
          <section className="flex flex-col gap-3">
            <SectionLabel>{t.stats.confusionTitle}</SectionLabel>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stats.confusionIntro}</p>
            {confusion.every((c) => c.total === 0) ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stats.confusionEmpty}</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {confusion
                  .filter((c) => c.total > 0)
                  .map((c) => (
                    <ConfusionTable key={c.mode} confusion={c} />
                  ))}
              </div>
            )}
          </section>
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

function ConfusionTable({ confusion }: { confusion: SymbolConfusion }) {
  const t = getStrings().symbols
  const label = (a: SymbolAnswer) =>
    symbolOf(a) ? `${t.choices[a]} (${symbolOf(a)})` : t.choices[a]
  const top = topConfusion(confusion)
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t.modes[confusion.mode]}</h3>
      {top && (
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          {t.stats.topConfusion(label(top.asked), label(top.given), top.share)}
        </p>
      )}
      <TableShell
        head={
          <>
            <th className="px-3 py-2">{t.stats.answer}</th>
            <th className="px-3 py-2 text-right">{t.stats.asked}</th>
            <th className="px-3 py-2 text-right">{t.stats.right}</th>
            <th className="px-3 py-2">{t.stats.pickedInstead}</th>
          </>
        }
      >
        {confusion.rows.map((row) => (
          <tr key={row.asked}>
            <td className="px-3 py-2">
              {symbolOf(row.asked) && (
                <span className="inline-block w-7 font-bold">{symbolOf(row.asked)}</span>
              )}
              {t.choices[row.asked]}
            </td>
            <td className="px-3 py-2 text-right tabular-nums">{row.total}</td>
            <td className="px-3 py-2 text-right tabular-nums">
              {Math.round((row.correct / row.total) * 100)}%
            </td>
            <td className="px-3 py-2">
              {row.wrong.length === 0 ? (
                '—'
              ) : (
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  {row.wrong.map((w) => (
                    <span
                      key={w.given}
                      title={`${t.choices[w.given]}: ${t.stats.pickedCount(w.count, row.total)}`}
                      className="whitespace-nowrap"
                    >
                      <span className="font-bold">{symbolOf(w.given) ?? t.choices[w.given]}</span>{' '}
                      <span className="text-zinc-600 tabular-nums dark:text-zinc-400">
                        {w.share}%
                      </span>
                    </span>
                  ))}
                </span>
              )}
            </td>
          </tr>
        ))}
      </TableShell>
    </div>
  )
}
