import Link from 'next/link'
import { getVisionMissedSquares, getVisionStats } from '@/app/actions'
import { Card, SectionLabel } from '@/components/Card'
import { PageHeader } from '@/components/PageHeader'
import { ResetVisionStatsButton } from '@/components/ResetVisionStatsButton'
import { TableShell } from '@/components/TableShell'
import { ScoreChart } from '@/components/ScoreChart'
import { ViewFrom } from '@/components/ViewFrom'
import { VisionMissHeatmap } from '@/components/VisionMissHeatmap'
import { LINK_CLASS } from '@/components/styles'
import { getStrings } from '@/lib/i18n/strings'
import { SQUARE_MISS_CATEGORIES, visionCategoryKey, visionModeName } from '@/lib/visionStats'

export default async function VisionStatsPage() {
  const s = getStrings()
  const t = s.vision
  const [stats, missed] = await Promise.all([getVisionStats(), getVisionMissedSquares()])
  // Every length of every mode would be mostly empty rows; only what's been played.
  const played = stats.filter((c) => c.runs > 0)
  const typeLabel = (c: (typeof stats)[number]) =>
    c.timeLimitMs === null
      ? t.timeModes[c.timeMode]
      : `${t.timeModes[c.timeMode]} · ${t.timeLimit(c.timeLimitMs)}`
  // Only what's been played: most would otherwise be empty cards.
  const missCategories = SQUARE_MISS_CATEGORIES.filter(({ mode, answer }) =>
    played.some((c) => c.mode === mode && c.answer === answer),
  )
  const key = (c: (typeof stats)[number]) =>
    visionCategoryKey(c.mode, c.answer, c.timeMode, c.timeLimitMs)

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
            {played.map((c) => (
              <tr key={key(c)} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="px-3 py-2">{visionModeName(c.mode, c.answer)}</td>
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
              <Card key={key(c)} title={`${visionModeName(c.mode, c.answer)} · ${typeLabel(c)}`}>
                <ScoreChart
                  series={c.series}
                  label={t.stats.chartLabel(visionModeName(c.mode, c.answer), typeLabel(c))}
                />
              </Card>
            ))}
          </div>
          {missCategories.length > 0 && (
            <section className="flex flex-col gap-2">
              <SectionLabel>{t.stats.missedTitle}</SectionLabel>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stats.missedIntro}</p>
              {missCategories.map(({ mode, answer }) => {
                // A side never missed from (one never played, often) would be an empty board.
                const sides = missed.filter(
                  (m) => m.mode === mode && m.answer === answer && m.total > 0,
                )
                const name = visionModeName(mode, answer)
                return (
                  <Card key={`${mode}:${answer}`} title={name}>
                    {sides.length === 0 ? (
                      <p className="text-sm text-zinc-600 dark:text-zinc-400">
                        {t.stats.missedNone}
                      </p>
                    ) : (
                      <div className="grid gap-6 md:grid-cols-2">
                        {sides.map((m) => (
                          <div key={m.color} className="flex flex-col gap-2">
                            <ViewFrom color={m.color} />
                            <VisionMissHeatmap
                              stats={m}
                              label={t.stats.heatmapLabel(name, t.viewFrom(m.color))}
                            />
                            {mode !== 'color' && (
                              <Link
                                href={`/vision?mode=weak&answer=${answer}&side=${m.color}`}
                                className={`w-fit text-sm ${LINK_CLASS}`}
                              >
                                {t.stats.practiseWeak}
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                )
              })}
            </section>
          )}
          {/* At the bottom, away from where /vision's stats link sits, so a double click can't
              open it. */}
          <div className="flex flex-col gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <ResetVisionStatsButton />
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{s.settings.resetVisionHint}</p>
          </div>
        </>
      )}
    </div>
  )
}
