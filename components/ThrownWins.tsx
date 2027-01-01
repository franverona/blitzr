import Link from 'next/link'
import { evalForSide, formatEval } from '@/lib/analysis'
import { getStrings } from '@/lib/i18n/strings'
import { plyLabel } from '@/lib/san'
import { WINNING_WIN_PCT } from '@/lib/thrownWins'
import type { ThrownWin } from '@/lib/types'
import { SectionLabel } from './Card'
import { LINK_CLASS } from './styles'
import { TableShell } from './TableShell'
import { Tooltip } from './Tooltip'

const LIST_SIZE = 10

/** Drawn or lost games that reached a winning position, each linking to its peak. */
export function ThrownWins({ wins, analyzedGames }: { wins: ThrownWin[]; analyzedGames: number }) {
  const s = getStrings()
  if (analyzedGames === 0) return null

  return (
    <section id="thrown" className="flex flex-col gap-2">
      <SectionLabel>
        <Tooltip text={s.thrownWins.tooltip(WINNING_WIN_PCT)}>{s.thrownWins.title}</Tooltip>
      </SectionLabel>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {s.thrownWins.summary(wins.length, analyzedGames)}
      </p>
      {wins.length > 0 && (
        <TableShell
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
          {wins.slice(0, LIST_SIZE).map((w) => (
            <tr key={w.gameId}>
              <td className="px-3 py-2">
                <Link href={`/games/${w.gameId}?ply=${w.peakPly}`} className={LINK_CLASS}>
                  {w.gameLabel}
                </Link>
              </td>
              <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">
                {s.thrownWins.peak(
                  formatEval(evalForSide(w.peakEval, w.myColor)),
                  w.moveSan ? `${plyLabel(w.peakPly, w.initialFen)} ${w.moveSan}` : null,
                )}
              </td>
              <td className="px-3 py-2">
                {w.throwPly !== null && w.throwSan ? (
                  // One ply early, like the other blunder links: the position before the move.
                  <Link href={`/games/${w.gameId}?ply=${w.throwPly - 1}`} className={LINK_CLASS}>
                    {plyLabel(w.throwPly, w.initialFen)} {w.throwSan}
                  </Link>
                ) : (
                  '—'
                )}
              </td>
              <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">
                {s.thrownWins.result[w.result]}
              </td>
              <td className="px-3 py-2 text-right">
                {/* From the peak itself: the winning position, to convert this time. */}
                <Link href={`/games/${w.gameId}/play?ply=${w.peakPly}`} className={LINK_CLASS}>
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
