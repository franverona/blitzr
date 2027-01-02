import { getBlunderStats } from '@/app/actions'
import { AccuracyTrendChart } from '@/components/AccuracyTrendChart'
import { BlunderStats } from '@/components/BlunderStats'
import { CastlingHabits } from '@/components/CastlingHabits'
import { DateRangeFilter } from '@/components/DateRangeFilter'
import { DateRangePendingProvider } from '@/components/DateRangePending'
import { EvalHelp } from '@/components/EvalHelp'
import { daysAgo, LAST_WEEK_SINCE_DAYS } from '@/lib/dates'
import { getStrings } from '@/lib/i18n/strings'
import { PageHeader } from '@/components/PageHeader'
import { LINK_CLASS } from '@/components/styles'
import { ThrownWins } from '@/components/ThrownWins'

export default async function BlundersPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; range?: string }>
}) {
  const params = await searchParams
  // All time recomputes every stat over every game, too slow to be what a bare visit loads.
  const useDefault = !params.from && !params.to && params.range !== 'all'
  const from = useDefault ? daysAgo(LAST_WEEK_SINCE_DAYS) : params.from
  const to = useDefault ? daysAgo(0) : params.to
  const stats = await getBlunderStats({ from, to })
  const s = getStrings()

  // Only sections that render: BlunderStats shows none of its own without a blunder.
  const hasBlunders = stats.analyzedGames > 0 && stats.totalBlunders > 0
  const jumps = [
    ...(stats.trend.length > 0 ? [{ id: 'trend', label: s.accuracyTrend.jump }] : []),
    ...(stats.analyzedGames > 0 ? [{ id: 'thrown', label: s.thrownWins.title }] : []),
    ...(stats.castling.length > 0 ? [{ id: 'castling', label: s.castling.title }] : []),
    ...(hasBlunders
      ? [
          { id: 'by-opening', label: s.blunderStats.byOpening },
          { id: 'breakdown', label: s.blundersPage.breakdown },
          { id: 'worst', label: s.blunderStats.worstBlunders },
        ]
      : []),
  ]

  return (
    <DateRangePendingProvider>
      <div className="flex flex-col gap-4">
        <PageHeader
          title={s.blundersPage.title}
          subtitle={
            <div className="flex flex-col gap-1.5">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {s.blundersPage.summary(stats.totalBlunders, stats.analyzedGames, stats.totalGames)}
              </p>
              <EvalHelp />
            </div>
          }
        />

        <DateRangeFilter from={from} to={to} />

        {jumps.length > 1 && (
          <nav className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="text-zinc-600 dark:text-zinc-400">{s.blundersPage.jumpTo}:</span>
            {jumps.map((jump) => (
              <a key={jump.id} href={`#${jump.id}`} className={`pointer-coarse:py-2 ${LINK_CLASS}`}>
                {jump.label}
              </a>
            ))}
          </nav>
        )}

        {/* Outside BlunderStats' early returns: a clean stretch still has a trend. */}
        <AccuracyTrendChart points={stats.trend} />

        {/* Also outside: a game can be thrown without a blunder (on time, say). */}
        <ThrownWins wins={stats.thrownWins} analyzedGames={stats.analyzedGames} />

        {/* Also outside: it needs no analysis. */}
        <CastlingHabits groups={stats.castling} />

        <BlunderStats stats={stats} />
      </div>
    </DateRangePendingProvider>
  )
}
