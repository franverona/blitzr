'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Chess } from 'chess.js'
import { annotatedPgn } from '@/lib/annotatedPgn'
import { getStrings } from '@/lib/i18n/strings'
import { lichessAnalysisUrl, linePgn } from '@/lib/share'
import { useBoardContext } from './BoardContext'
import { useAnalysisContext } from './GameAnalysisPanel'
import { buttonClass } from './styles'

const COPIED_FEEDBACK_MS = 1500

const BUTTON_CLASS = buttonClass({ size: 'xs' })
const PRIMARY_BUTTON_CLASS = buttonClass({ variant: 'primary', size: 'xs' })

/** Copy FEN/PGN and open in Lichess for the position on screen. While
 *  exploring, the PGN is the explored line instead of the recorded game; otherwise it carries
 *  the engine evals and `clocks` (`plyClocks()`) as `[%eval]`/`[%clk]` comments.
 *  `playHref` (a `?ply=` is appended) links to playing the position against the bot. */
export function PositionActions({
  pgn,
  clocks,
  timeTrouble,
  playHref,
}: {
  pgn: string
  clocks: number[] | null
  /** `timeTroublePlies()`, exported as NAGs. */
  timeTrouble?: number[]
  playHref?: string
}) {
  const s = getStrings()
  const { analysis } = useAnalysisContext()
  const {
    displayFen,
    boardOrientation,
    exploring,
    explorePath,
    explorePly,
    ply,
    movesSan,
    positions,
  } = useBoardContext()
  const [copied, setCopied] = useState<'fen' | 'pgn' | null>(null)

  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(null), COPIED_FEEDBACK_MS)
    return () => clearTimeout(timeout)
  }, [copied])

  const annotated = !exploring && (!!analysis?.evals.length || !!clocks)

  function copy(kind: 'fen' | 'pgn') {
    const text =
      kind === 'fen'
        ? displayFen
        : exploring
          ? linePgn(positions[0], [...movesSan.slice(0, ply), ...explorePath.slice(0, explorePly)])
          : annotatedPgn({
              pgn,
              initialFen: positions[0],
              movesSan,
              evals: analysis?.evals,
              clocks,
              timeTrouble,
            })
    navigator.clipboard.writeText(text).then(
      () => setCopied(kind),
      () => {},
    )
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={() => copy('fen')} className={BUTTON_CLASS}>
        {copied === 'fen' ? s.positionActions.copied : s.positionActions.copyFen}
      </button>
      <button
        onClick={() => copy('pgn')}
        title={annotated ? s.positionActions.copyPgnAnnotated : undefined}
        className={BUTTON_CLASS}
      >
        {copied === 'pgn'
          ? s.positionActions.copied
          : exploring
            ? s.positionActions.copyLinePgn
            : s.positionActions.copyPgn}
      </button>
      <a
        href={lichessAnalysisUrl(displayFen, boardOrientation)}
        target="_blank"
        rel="noopener noreferrer"
        className={BUTTON_CLASS}
      >
        {s.positionActions.openInLichess}
      </a>
      {/* shortcut: recorded plies only; an explored line would need its moves replayed server-side. */}
      {playHref && !exploring && !new Chess(displayFen).isGameOver() && (
        <Link href={`${playHref}?ply=${ply}`} className={`${PRIMARY_BUTTON_CLASS} ml-auto`}>
          {s.positionActions.playFromHere}
        </Link>
      )}
    </div>
  )
}
