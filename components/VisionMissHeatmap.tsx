'use client'

import { useId } from 'react'
import { Chessboard } from 'react-chessboard'
import { getStrings } from '@/lib/i18n/strings'
import type { MissedSquareStats } from '@/lib/visionStats'
import { BoardCoordinates } from './BoardCoordinates'
import { useSettings } from './SettingsProvider'

// So a square missed once still shows against the board.
const MIN_OPACITY = 0.25

/** Misses per square on an empty board seen from `stats.color`, redder where missed more. */
export function VisionMissHeatmap({ stats, label }: { stats: MissedSquareStats; label: string }) {
  const t = getStrings().vision.stats
  const boardColors = useSettings()
  const id = useId()
  return (
    <div className="flex flex-col gap-3">
      <BoardCoordinates show orientation={stats.color} className="w-full max-w-80">
        <div role="img" aria-label={label} className="overflow-hidden rounded">
          <Chessboard
            options={{
              id,
              position: '8/8/8/8/8/8/8/8 w - - 0 1',
              boardOrientation: stats.color,
              allowDragging: false,
              allowDrawingArrows: false,
              showNotation: false,
              darkSquareStyle: { backgroundColor: boardColors.dark },
              lightSquareStyle: { backgroundColor: boardColors.light },
              squareRenderer: ({ square, children }) => {
                const count = stats.counts[square] ?? 0
                if (count === 0) return <>{children}</>
                const share = count / stats.max
                return (
                  <div
                    title={t.missedCount(square, count)}
                    className="relative flex size-full items-center justify-center"
                  >
                    {children}
                    <span
                      className="absolute inset-0 bg-rose-600"
                      style={{ opacity: MIN_OPACITY + (1 - MIN_OPACITY) * share }}
                    />
                    <span className="absolute text-xs font-bold text-white tabular-nums drop-shadow">
                      {count}
                    </span>
                  </div>
                )
              },
            }}
          />
        </div>
      </BoardCoordinates>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t.mostMissed}:{' '}
        {stats.mostMissed.map((m, i) => (
          <span key={m.square}>
            {i > 0 && ', '}
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {m.square}
            </span>{' '}
            ({m.count})
          </span>
        ))}
      </p>
    </div>
  )
}
