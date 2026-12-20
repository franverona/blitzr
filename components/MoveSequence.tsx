'use client'

import { formatMoveSequence } from '@/lib/san'
import { PieceMoveLabel } from './PieceMoveLabel'

/**
 * SAN moves from any starting position, with piece icons and move numbers.
 * Its own file to avoid a circular import between Board.tsx and
 * LiveAnalysisPanel.tsx.
 */
export function MoveSequence({
  fen,
  moves,
  currentIndex,
  onSelectIndex,
  nowrapOnPhones = false,
}: {
  fen: string
  moves: string[]
  /** 0-indexed move to highlight. */
  currentIndex?: number
  /** Makes each move clickable; omitted, moves are plain text. */
  onSelectIndex?: (index: number) => void
  /** One clipped row below `md` instead of wrapping. */
  nowrapOnPhones?: boolean
}) {
  const formatted = formatMoveSequence(fen, moves)

  return (
    <span
      className={`flex min-w-0 flex-1 items-center gap-x-1 gap-y-1 ${nowrapOnPhones ? 'relative overflow-hidden whitespace-nowrap md:flex-wrap md:overflow-visible md:whitespace-normal' : 'flex-wrap'}`}
    >
      {formatted.map((move, i) => {
        // zinc-500 matches MoveList's move numbers and stays readable in dark mode.
        const numberLabel = (move.color === 'white' || i === 0) && (
          <span className="text-zinc-600 dark:text-zinc-500">
            {move.moveNumber}
            {move.color === 'white' ? '.' : '…'}
          </span>
        )
        const isCurrent = i === currentIndex

        if (!onSelectIndex) {
          return (
            <span
              key={i}
              className={`inline-flex items-center gap-1 ${isCurrent ? 'font-semibold text-zinc-900 dark:text-white' : 'text-zinc-600 dark:text-zinc-400'}`}
            >
              {numberLabel}
              <PieceMoveLabel san={move.san} />
            </span>
          )
        }
        return (
          <button
            key={i}
            onClick={() => onSelectIndex(i)}
            className={`inline-flex items-center gap-1 rounded px-1 py-0.5 ${
              isCurrent
                ? 'bg-accent/40 font-semibold text-zinc-900 dark:text-white'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
            }`}
          >
            {numberLabel}
            <PieceMoveLabel san={move.san} />
          </button>
        )
      })}
    </span>
  )
}
