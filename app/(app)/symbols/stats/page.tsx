import Link from 'next/link'
import { getSymbolConfusion, getSymbolStats } from '@/app/actions'
import { Card, SectionLabel } from '@/components/Card'
import { CardFacts, CardList } from '@/components/CardList'
import { PageHeader } from '@/components/PageHeader'
import { ResetSymbolStatsButton } from '@/components/ResetSymbolStatsButton'
import { RunStatsTable } from '@/components/RunStatsTable'
import { ScoreChart } from '@/components/ScoreChart'
import { TableShell } from '@/components/TableShell'
import { LINK_CLASS, TAP_AREA_CLASS } from '@/components/styles'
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
          <Link href="/symbols" className={`text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}>
            {t.stats.back}
          </Link>
        }
      />
      {played.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stats.empty}</p>
      ) : (
        <>
          <RunStatsTable
            labels={t.stats}
            rows={played.map((c) => ({
              key: key(c),
              mode: t.modes[c.mode],
              type: typeLabel(c),
              runs: c.runs,
              best: c.best,
              recentAverage: c.recentAverage,
              last: c.last,
            }))}
          />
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
  const rows = confusion.rows.map((row) => ({
    key: row.asked,
    total: row.total,
    right: `${Math.round((row.correct / row.total) * 100)}%`,
    answer: (
      <>
        {symbolOf(row.asked) && (
          <span className="inline-block w-7 font-bold">{symbolOf(row.asked)}</span>
        )}
        {t.choices[row.asked]}
      </>
    ),
    picked:
      row.wrong.length === 0 ? (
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
              <span className="text-zinc-600 tabular-nums dark:text-zinc-400">{w.share}%</span>
            </span>
          ))}
        </span>
      ),
  }))
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{t.modes[confusion.mode]}</h3>
      {top && (
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          {t.stats.topConfusion(label(top.asked), label(top.given), top.share)}
        </p>
      )}
      <CardList>
        {rows.map((row) => (
          <li key={row.key} className="flex flex-col gap-1.5 px-3 py-2.5">
            <span className="font-medium">{row.answer}</span>
            <CardFacts
              className="grid-cols-[1fr_1fr_3fr]"
              facts={[
                { label: t.stats.asked, value: row.total },
                { label: t.stats.right, value: row.right },
                { label: t.stats.pickedInstead, value: row.picked },
              ]}
            />
          </li>
        ))}
      </CardList>
      <TableShell
        className="hidden md:block"
        head={
          <>
            <th className="px-3 py-2">{t.stats.answer}</th>
            <th className="px-3 py-2 text-right">{t.stats.asked}</th>
            <th className="px-3 py-2 text-right">{t.stats.right}</th>
            <th className="px-3 py-2">{t.stats.pickedInstead}</th>
          </>
        }
      >
        {rows.map((row) => (
          <tr key={row.key}>
            <td className="px-3 py-2">{row.answer}</td>
            <td className="px-3 py-2 text-right tabular-nums">{row.total}</td>
            <td className="px-3 py-2 text-right tabular-nums">{row.right}</td>
            <td className="px-3 py-2">{row.picked}</td>
          </tr>
        ))}
      </TableShell>
    </div>
  )
}
