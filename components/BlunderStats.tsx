'use client'

import Link from 'next/link'
import { evalForSide, formatEval, formatSwing } from '@/lib/analysis'
import { getStrings } from '@/lib/i18n/strings'
import { plyLabel } from '@/lib/san'
import type { SanPiece } from '@/lib/san'
import { describeBlunderReason } from '@/lib/tactics'
import type { BlunderStats as BlunderStatsData } from '@/lib/types'
import { BlunderSeverityBadge } from './BlunderSeverityBadge'
import { SectionLabel } from './Card'
import { LINK_CLASS } from './styles'
import { TableShell } from './TableShell'
import { useSettings } from './SettingsProvider'
import { EvalHelp } from './EvalHelp'
import { PieceGlyph } from './PieceGlyph'

const PIECE_KEYS: ReadonlySet<string> = new Set(['K', 'Q', 'R', 'B', 'N'])

export function BlunderStats({ stats }: { stats: BlunderStatsData }) {
  const s = getStrings()
  const boardColors = useSettings()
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

  return (
    <div className="flex flex-col gap-6">
      {chances > 0 && (
        <section className="flex flex-col gap-2">
          <SectionLabel>
            <abbr title={s.blunderStats.punishTooltip}>{s.blunderStats.punishTitle}</abbr>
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

      <section className="flex flex-col gap-2">
        <SectionLabel>{s.blunderStats.byOpening}</SectionLabel>
        <TableShell
          head={
            <>
              <th className="px-3 py-2">{s.openingsTable.headers.opening}</th>
              <th className="px-3 py-2">{s.nav.blunders}</th>
              <th className="px-3 py-2">
                <abbr title={s.blunderStats.avgSwingTooltip}>{s.blunderStats.avgSwing}</abbr>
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

      <section className="flex flex-col gap-2">
        <SectionLabel>{s.blunderStats.byPiece}</SectionLabel>
        <div className="flex flex-wrap gap-2">
          {stats.byPiece.map((group) => (
            <div
              key={group.key}
              className="flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-sm dark:border-zinc-800"
            >
              {PIECE_KEYS.has(group.key) && (
                <span
                  className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-sm"
                  style={{ backgroundColor: boardColors.dark }}
                >
                  <PieceGlyph piece={group.key as SanPiece} color="white" className="h-3.5 w-3.5" />
                </span>
              )}
              <span className="font-medium">{group.label}</span>
              <span className="text-zinc-600 dark:text-zinc-400">×{group.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>{s.blunderStats.byReason}</SectionLabel>
        <div className="flex flex-wrap gap-2">
          {stats.byReason.map((group) => (
            <div
              key={group.key}
              className="flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-sm dark:border-zinc-800"
            >
              <span className="font-medium">{group.label}</span>
              <span className="text-zinc-600 dark:text-zinc-400">×{group.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>
          <abbr title={s.blunderStats.byPhaseTooltip}>{s.blunderStats.byPhase}</abbr>
        </SectionLabel>
        <div className="flex flex-wrap gap-2">
          {stats.byPhase.map((group) => (
            <div
              key={group.key}
              className="flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-sm dark:border-zinc-800"
            >
              <span className="font-medium">{group.label}</span>
              <span className="text-zinc-600 dark:text-zinc-400">×{group.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionLabel>
          <abbr title={s.blunderStats.byColorAndTimeClassTooltip}>
            {s.blunderStats.byColorAndTimeClass}
          </abbr>
        </SectionLabel>
        <div className="flex flex-wrap gap-2">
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
            <div
              key={rate.key}
              className="flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-sm dark:border-zinc-800"
            >
              <span className="font-medium">{rate.label}</span>
              <span className="text-zinc-600 dark:text-zinc-400">
                {[
                  rate.games > 0 && s.blunderStats.perGame(rate.blunders / rate.games, rate.games),
                  s.blunderStats.score(Math.round(rate.score * 100), rate.played),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
          ))}
        </div>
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
                <abbr title={tooltip}>{title}</abbr>
              </SectionLabel>
              <div className="flex flex-wrap gap-2">
                {groups.map((group) => (
                  <div
                    key={group.key}
                    className="flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-sm dark:border-zinc-800"
                  >
                    <span className="font-medium">{group.label}</span>
                    <span className="text-zinc-600 dark:text-zinc-400">×{group.count}</span>
                  </div>
                ))}
              </div>
            </section>
          ),
      )}

      <section className="flex flex-col gap-2">
        <SectionLabel>{s.blunderStats.worstBlunders}</SectionLabel>
        <ul className="flex flex-col gap-1.5 text-sm">
          {stats.worst.map((b) => (
            <li key={`${b.gameId}-${b.ply}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <Link href={`/games/${b.gameId}?ply=${b.ply - 1}`} className={LINK_CLASS}>
                  {b.gameLabel}
                </Link>
                <BlunderSeverityBadge winDrop={b.winDrop} />
                <span className="text-zinc-600 dark:text-zinc-400">
                  {plyLabel(b.ply, b.initialFen)} {b.moveSan}:{' '}
                  {formatEval(evalForSide(b.evalBefore, b.myColor))} →{' '}
                  {formatEval(evalForSide(b.evalAfter, b.myColor))} ({formatSwing(b)})
                </span>
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-500">{b.moveDescription}</div>
              {b.reason && (
                <div className="text-xs text-zinc-600 dark:text-zinc-500">
                  {describeBlunderReason(b.reason)}
                </div>
              )}
              {b.betterMove && (
                <div className="text-xs text-zinc-600 dark:text-zinc-500">
                  {s.common.betterWas} {b.betterMove}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <EvalHelp />
    </div>
  )
}
