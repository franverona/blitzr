'use client'

import { useRef, useState } from 'react'
import { getPuzzlePointsHistory } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import type { PuzzlePointsDay } from '@/lib/puzzlePoints'
import { Dialog } from './Dialog'
import { ErrorText } from './ErrorText'
import { PuzzlePointsLabel, puzzlePointsClass, type PuzzlePointsSize } from './PuzzlePoints'
import { ScoreChart } from './ScoreChart'
import { Spinner } from './Spinner'
import { TAP_AREA_CLASS } from './styles'

/** The points badge, opening a chart of the running total per day. */
export function PuzzlePointsButton({
  points,
  size = 'md',
}: {
  points: number
  size?: PuzzlePointsSize
}) {
  const s = getStrings()
  const t = s.puzzlesPage.pointsChart
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [history, setHistory] = useState<PuzzlePointsDay[] | null>(null)
  const [failed, setFailed] = useState(false)

  async function open() {
    setHistory(null)
    setFailed(false)
    dialogRef.current?.showModal()
    try {
      setHistory(await getPuzzlePointsHistory())
    } catch {
      setFailed(true)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        title={t.title}
        className={`${puzzlePointsClass(size)} ${TAP_AREA_CLASS} cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-500/20`}
      >
        <PuzzlePointsLabel points={points} />
      </button>
      <Dialog ref={dialogRef} title={t.title} className="w-auto max-w-xl">
        {failed ? (
          <ErrorText>{t.loadFailed}</ErrorText>
        ) : history === null ? (
          <p
            role="status"
            className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"
          >
            <Spinner />
            {t.loading}
          </p>
        ) : (
          <ScoreChart
            series={history.map((d) => ({ score: d.total, createdAt: d.createdAt }))}
            label={t.label}
          />
        )}
      </Dialog>
    </>
  )
}
