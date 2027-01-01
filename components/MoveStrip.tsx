'use client'

import { useEffect, useMemo, useRef } from 'react'
import { whiteToMove } from '@/lib/drill'
import { getStrings } from '@/lib/i18n/strings'
import { moveNumberOfPly } from '@/lib/san'
import type { MyColor, PositionEval } from '@/lib/types'
import { MoveQualityBadge } from './MoveQualityBadge'
import { useMoveAnnotations } from './MoveList'
import { PieceMoveLabel } from './PieceMoveLabel'
import { scrollWithin } from './scrollWithin'

/** The game's moves on one sideways-scrolling row: `MoveList`'s phone form. */
export function MoveStrip({
  movesSan,
  ply,
  onSelect,
  result,
  evals,
  positions,
  myColor,
  timeTrouble,
  className = '',
}: {
  movesSan: string[]
  ply: number
  onSelect: (ply: number) => void
  result?: string
  evals?: PositionEval[]
  /** FEN before each ply. */
  positions: string[]
  myColor: MyColor
  timeTrouble?: number[]
  className?: string
}) {
  const s = getStrings()
  const { glyphByPly } = useMoveAnnotations(evals, movesSan, positions, myColor)
  const timeTroubleSet = useMemo(() => new Set(timeTrouble), [timeTrouble])
  const scrollRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const container = scrollRef.current
    if (!container) return
    if (activeRef.current) scrollWithin(container, activeRef.current, 'x', true)
    else container.scrollLeft = 0
  }, [ply])

  return (
    <div
      ref={scrollRef}
      className={`relative [scrollbar-width:none] overflow-x-auto rounded border border-zinc-300 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none ${className}`}
    >
      <ol className="flex w-max items-center gap-0.5 px-1 py-1 text-base whitespace-nowrap pointer-coarse:py-0">
        {movesSan.map((san, i) => {
          const movePly = i + 1
          const white = whiteToMove(movePly, positions[0])
          const isActive = movePly === ply
          const glyph = glyphByPly.get(movePly)
          return (
            <li key={movePly} className="flex items-center">
              {(white || i === 0) && (
                <span className="pr-0.5 pl-1.5 text-zinc-600 tabular-nums dark:text-zinc-500">
                  {moveNumberOfPly(movePly, positions[0])}
                  {white ? '.' : '…'}
                </span>
              )}
              <button
                ref={isActive ? activeRef : undefined}
                onClick={() => onSelect(movePly)}
                aria-current={isActive ? 'step' : undefined}
                className={`flex items-center gap-1 rounded px-1.5 py-1 pointer-coarse:py-2 ${
                  isActive
                    ? 'bg-accent/50 font-semibold text-zinc-900 dark:text-white'
                    : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/60'
                }`}
              >
                <PieceMoveLabel san={san} />
                {glyph && <MoveQualityBadge tier={glyph} compact />}
                {timeTroubleSet.has(movePly) && (
                  <span
                    title={s.annotations.timeTrouble}
                    className="text-xs font-normal text-zinc-500 dark:text-zinc-400"
                  >
                    <span aria-hidden="true">⨁</span>
                    <span className="sr-only">{s.annotations.timeTrouble}</span>
                  </span>
                )}
              </button>
            </li>
          )
        })}
        {result && <li className="px-2 font-medium text-zinc-600 dark:text-zinc-400">{result}</li>}
      </ol>
    </div>
  )
}
