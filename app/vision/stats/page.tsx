import Link from 'next/link'
import { getVisionStats } from '@/app/actions'
import { Card } from '@/components/Card'
import { PageHeader } from '@/components/PageHeader'
import { TableShell } from '@/components/TableShell'
import { VisionScoreChart } from '@/components/VisionScoreChart'
import { LINK_CLASS } from '@/components/styles'
import { getStrings } from '@/lib/i18n/strings'

export default async function VisionStatsPage() {
  const s = getStrings()
  const t = s.vision
  const stats = await getVisionStats()
  const played = stats.filter((c) => c.runs > 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t.stats.title}
        subtitle={<p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stats.intro}</p>}
        actions={
          <Link href="/vision" className={`text-sm ${LINK_CLASS}`}>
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
            {stats.map((c) => (
              <tr
                key={`${c.mode}:${c.timeMode}`}
                className="border-t border-zinc-200 dark:border-zinc-800"
              >
                <td className="px-3 py-2">{t.modes[c.mode]}</td>
                <td className="px-3 py-2">{t.timeModes[c.timeMode]}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.runs}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{c.best ?? '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.recentAverage ?? '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{c.last ?? '—'}</td>
              </tr>
            ))}
          </TableShell>
          <div className="grid gap-4 md:grid-cols-2">
            {played.map((c) => (
              <Card
                key={`${c.mode}:${c.timeMode}`}
                title={`${t.modes[c.mode]} · ${t.timeModes[c.timeMode]}`}
              >
                <VisionScoreChart
                  series={c.series}
                  label={t.stats.chartLabel(t.modes[c.mode], t.timeModes[c.timeMode])}
                />
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
