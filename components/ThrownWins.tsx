import Link from 'next/link'
import { evalForSide, formatEval } from '@/lib/analysis'
import { getStrings } from '@/lib/i18n/strings'
import { plyLabel } from '@/lib/san'
import { WINNING_WIN_PCT } from '@/lib/thrownWins'
import type { ThrownWin } from '@/lib/types'
import { SectionLabel } from './Card'
import { CardList } from './CardList'
import { LINK_CLASS } from './styles'
import { TableShell } from './TableShell'
import { Tooltip } from './Tooltip'

const LIST_SIZE = 10

/** Drawn or lost games that reached a winning position, each linking to its peak. */
export function ThrownWins({ wins, analyzedGames }: { wins: ThrownWin[]; analyzedGames: number }) {
  const s = getStrings()
  if (analyzedGames === 0) return null

  const rows = wins.slice(0, LIST_SIZE).map((w) => ({
    key: w.gameId,
    label: w.gameLabel,
    gameHref: `/games/${w.gameId}?ply=${w.peakPly}`,
    peak: s.thrownWins.peak(
      formatEval(evalForSide(w.peakEval, w.myColor)),
      w.moveSan ? `${plyLabel(w.peakPly, w.initialFen)} ${w.moveSan}` : null,
    ),
    slip:
      w.throwPly !== null && w.throwSan
        ? {
            // One ply early, like the other blunder links: the position before the move.
            href: `/games/${w.gameId}?ply=${w.throwPly - 1}`,
            move: `${plyLabel(w.throwPly, w.initialFen)} ${w.throwSan}`,
          }
        : null,
    result: s.thrownWins.result[w.result],
    // From the peak itself: the winning position, to convert this time.
    playHref: `/games/${w.gameId}/play?ply=${w.peakPly}`,
  }))

  return (
    <section id="thrown" className="flex flex-col gap-2">
      <SectionLabel>
        <Tooltip text={s.thrownWins.tooltip(WINNING_WIN_PCT)}>{s.thrownWins.title}</Tooltip>
      </SectionLabel>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {s.thrownWins.summary(wins.length, analyzedGames)}
      </p>
      {rows.length > 0 && (
        <CardList>
          {rows.map((r) => (
            <li key={r.key} className="flex flex-col px-3 py-1">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={r.gameHref}
                  className={`flex min-h-11 min-w-0 flex-1 items-center ${LINK_CLASS}`}
                >
                  {r.label}
                </Link>
                <span className="text-zinc-600 dark:text-zinc-400">{r.result}</span>
              </div>
              <span className="text-zinc-600 dark:text-zinc-400">
                {s.thrownWins.headers.peak}: {r.peak}
              </span>
              <div className="flex flex-wrap items-center justify-between gap-x-4">
                <span className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
                  {s.thrownWins.headers.slip}{' '}
                  {r.slip ? (
                    <Link href={r.slip.href} className={`flex min-h-11 items-center ${LINK_CLASS}`}>
                      {r.slip.move}
                    </Link>
                  ) : (
                    '—'
                  )}
                </span>
                <Link
                  href={r.playHref}
                  className={`ml-auto flex min-h-11 items-center ${LINK_CLASS}`}
                >
                  {s.thrownWins.playOut}
                </Link>
              </div>
            </li>
          ))}
        </CardList>
      )}
      {rows.length > 0 && (
        <TableShell
          className="hidden md:block"
          head={
            <>
              <th className="px-3 py-2">{s.thrownWins.headers.game}</th>
              <th className="px-3 py-2">{s.thrownWins.headers.peak}</th>
              <th className="px-3 py-2">{s.thrownWins.headers.slip}</th>
              <th className="px-3 py-2">{s.thrownWins.headers.result}</th>
              <th className="px-3 py-2">
                <span className="sr-only">{s.thrownWins.playOut}</span>
              </th>
            </>
          }
        >
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="px-3 py-2">
                <Link href={r.gameHref} className={LINK_CLASS}>
                  {r.label}
                </Link>
              </td>
              <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">{r.peak}</td>
              <td className="px-3 py-2">
                {r.slip ? (
                  <Link href={r.slip.href} className={LINK_CLASS}>
                    {r.slip.move}
                  </Link>
                ) : (
                  '—'
                )}
              </td>
              <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">{r.result}</td>
              <td className="px-3 py-2 text-right">
                <Link href={r.playHref} className={LINK_CLASS}>
                  {s.thrownWins.playOut}
                </Link>
              </td>
            </tr>
          ))}
        </TableShell>
      )}
    </section>
  )
}
