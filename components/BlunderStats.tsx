'use client'

import Link from 'next/link'
import { blunderSeverity, evalForSide, formatEval, formatSwing } from '@/lib/analysis'
import { explainBlunder } from '@/lib/blunderLoss'
import { getStrings } from '@/lib/i18n/strings'
import { plyLabel } from '@/lib/san'
import type { SanPiece } from '@/lib/san'
import { describeBetterMove } from '@/lib/tactics'
import type { BlunderGroupStat, BlunderStats as BlunderStatsData } from '@/lib/types'
import { BlunderSeverityBadge } from './BlunderSeverityBadge'
import { SectionLabel } from './Card'
import { CardList } from './CardList'
import { LINK_CLASS } from './styles'
import { TableShell } from './TableShell'
import { useSettings } from './SettingsProvider'
import { PieceGlyph } from './PieceGlyph'
import { PieceMoveLabel, useFormatSan } from './PieceMoveLabel'
import { Tooltip } from './Tooltip'

// Castling is a king move.
const GLYPH_BY_KEY: Record<string, SanPiece | 'P'> = {
  K: 'K',
  Q: 'Q',
  R: 'R',
  B: 'B',
  N: 'N',
  pawn: 'P',
  castle: 'K',
}

export function BlunderStats({ stats }: { stats: BlunderStatsData }) {
  const s = getStrings()
  const boardColors = useSettings()
  const formatSan = useFormatSan()
  if (stats.analyzedGames === 0) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.blunderStats.emptyNoAnalyzed}</p>
    )
  }

  if (stats.totalBlunders === 0) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {s.blunderStats.emptyNoBlunders(stats.analyzedGames)}
      </p>
    )
  }

  const { chances, punished } = stats.punish
  // The worst list is mostly all one severity, and a badge on every row says nothing.
  const mixedSeverity = new Set(stats.worst.map((b) => blunderSeverity(b.winDrop))).size > 1
  const worst = stats.worst.map((b) => {
    const betterMove =
      b.fenBefore &&
      describeBetterMove(b.fenBefore, b.moveSan, b.evalBefore.bestMove, b.myColor, { formatSan })
    return {
      key: `${b.gameId}-${b.ply}`,
      href: `/games/${b.gameId}?ply=${b.ply - 1}`,
      label: b.gameLabel,
      move: (
        <span className="flex items-center gap-1.5">
          {plyLabel(b.ply, b.initialFen)} <PieceMoveLabel san={b.moveSan} />
          {mixedSeverity && <BlunderSeverityBadge winDrop={b.winDrop} />}
        </span>
      ),
      evals: (
        <>
          <span className="whitespace-nowrap">
            {formatEval(evalForSide(b.evalBefore, b.myColor))} →{' '}
            {formatEval(evalForSide(b.evalAfter, b.myColor))}
          </span>{' '}
          ({formatSwing(b)})
        </>
      ),
      details: (
        <>
          <div>{b.moveDescription}</div>
          {(b.reason || b.loss) && <div>{explainBlunder(b.reason, b.loss)}</div>}
          {betterMove && (
            <div>
              {s.common.betterWas} {betterMove}
            </div>
          )}
        </>
      ),
    }
  })

  return (
    <div className="flex flex-col gap-6">
      {chances > 0 && (
        <section className="flex flex-col gap-2">
          <SectionLabel>
            <Tooltip text={s.blunderStats.punishTooltip}>{s.blunderStats.punishTitle}</Tooltip>
          </SectionLabel>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {s.blunderStats.punishSummary(
              punished,
              chances,
              Math.round((punished / chances) * 100),
            )}
          </p>
        </section>
      )}

      <section id="by-opening" className="flex flex-col gap-2">
        <SectionLabel>{s.blunderStats.byOpening}</SectionLabel>
        <TableShell
          head={
            <>
              <th className="px-3 py-2">{s.openingsTable.headers.opening}</th>
              <th className="px-3 py-2">{s.nav.blunders}</th>
              <th className="px-3 py-2">
                <Tooltip text={s.blunderStats.avgSwingTooltip}>{s.blunderStats.avgSwing}</Tooltip>
              </th>
            </>
          }
        >
          {stats.byOpening.map((group) => (
            <tr key={group.key}>
              <td className="px-3 py-2 font-medium">{group.label}</td>
              <td className="px-3 py-2">{group.count}</td>
              <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">
                {group.avgSwingCp !== null ? s.common.pawns(group.avgSwingCp / 100) : '—'}
              </td>
            </tr>
          ))}
        </TableShell>
      </section>

      <div id="breakdown" className="grid gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-2">
          <SectionLabel>{s.blunderStats.byPiece}</SectionLabel>
          <CountBars
            groups={stats.byPiece}
            icon={(key) =>
              GLYPH_BY_KEY[key] && (
                <span
                  className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-sm"
                  style={{ backgroundColor: boardColors.dark }}
                >
                  <PieceGlyph piece={GLYPH_BY_KEY[key]} color="white" className="h-3.5 w-3.5" />
                </span>
              )
            }
          />
        </section>

        <section className="flex flex-col gap-2">
          <SectionLabel>{s.blunderStats.byReason}</SectionLabel>
          <CountBars groups={stats.byReason} />
        </section>

        <section className="flex flex-col gap-2">
          <SectionLabel>
            <Tooltip text={s.blunderStats.byPhaseTooltip}>{s.blunderStats.byPhase}</Tooltip>
          </SectionLabel>
          <CountBars groups={stats.byPhase} />
        </section>

        <section className="flex flex-col gap-2">
          <SectionLabel>
            <Tooltip text={s.blunderStats.byColorAndTimeClassTooltip}>
              {s.blunderStats.byColorAndTimeClass}
            </Tooltip>
          </SectionLabel>
          <ul className="flex flex-col gap-1.5 text-sm">
            {[
              ...stats.byColor.map((rate) => ({
                ...rate,
                label: s.common.color[rate.key as 'white' | 'black'],
              })),
              ...stats.byTimeClass.map((rate) => ({
                ...rate,
                key: `time-${rate.key}`,
                label: s.common.timeClass[rate.key as keyof typeof s.common.timeClass] ?? rate.key,
              })),
            ].map((rate) => (
              <li key={rate.key} className="flex flex-wrap gap-x-2">
                <span className="w-36 shrink-0 font-medium">{rate.label}</span>
                <span className="text-zinc-600 dark:text-zinc-400">
                  {[
                    rate.games > 0 &&
                      s.blunderStats.perGame(rate.blunders / rate.games, rate.games),
                    s.blunderStats.score(Math.round(rate.score * 100), rate.played),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {(
          [
            [stats.byClock, s.blunderStats.byClock, s.blunderStats.byClockTooltip],
            [stats.byThinkTime, s.blunderStats.byThinkTime, s.blunderStats.byThinkTimeTooltip],
          ] as const
        ).map(
          ([groups, title, tooltip]) =>
            groups.length > 0 && (
              <section key={title} className="flex flex-col gap-2">
                <SectionLabel>
                  <Tooltip text={tooltip}>{title}</Tooltip>
                </SectionLabel>
                <CountBars groups={groups} />
              </section>
            ),
        )}
      </div>

      <section id="worst" className="flex flex-col gap-2">
        <SectionLabel>{s.blunderStats.worstBlunders}</SectionLabel>
        <CardList>
          {worst.map((b) => (
            <li key={b.key} className="flex flex-col gap-1 px-3 pt-1 pb-3">
              <Link href={b.href} className={`flex min-h-11 items-center ${LINK_CLASS}`}>
                {b.label}
              </Link>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                {b.move}
                <span className="text-zinc-600 dark:text-zinc-400">{b.evals}</span>
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-400">{b.details}</div>
            </li>
          ))}
        </CardList>
        <TableShell
          className="hidden md:block"
          head={
            <>
              <th className="px-3 py-2">{s.blunderStats.worstHeaders.game}</th>
              <th className="px-3 py-2">{s.blunderStats.worstHeaders.move}</th>
              <th className="px-3 py-2">{s.blunderStats.worstHeaders.eval}</th>
              <th className="px-3 py-2">{s.blunderStats.worstHeaders.details}</th>
            </>
          }
        >
          {worst.map((b) => (
            <tr key={b.key} className="align-top">
              <td className="px-3 py-2 whitespace-nowrap">
                <Link href={b.href} className={LINK_CLASS}>
                  {b.label}
                </Link>
              </td>
              <td className="px-3 py-2 whitespace-nowrap">{b.move}</td>
              <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">{b.evals}</td>
              <td className="px-3 py-2 text-xs text-zinc-600 dark:text-zinc-400">{b.details}</td>
            </tr>
          ))}
        </TableShell>
      </section>
    </div>
  )
}

/** Read-only counts as labeled bars, scaled to the largest group. */
function CountBars({
  groups,
  icon,
}: {
  groups: BlunderGroupStat[]
  icon?: (key: string) => React.ReactNode
}) {
  const max = Math.max(1, ...groups.map((g) => g.count))
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {groups.map((group) => (
        <li key={group.key} className="grid grid-cols-[11rem_1fr_2.5rem] items-center gap-3">
          <span className="flex min-w-0 items-center gap-1.5">
            {icon?.(group.key)}
            <span className="truncate">{group.label}</span>
          </span>
          <span className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800">
            <span
              className="block h-full rounded-full bg-zinc-500 dark:bg-zinc-400"
              style={{ width: `${(group.count / max) * 100}%` }}
            />
          </span>
          <span className="text-right text-zinc-600 tabular-nums dark:text-zinc-400">
            {group.count}
          </span>
        </li>
      ))}
    </ul>
  )
}
