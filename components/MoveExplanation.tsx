'use client'

import { getLocale } from '@/lib/i18n/locale'
import { getStrings } from '@/lib/i18n/strings'
import type { LessonMove } from '@/lib/types'
import { useBoardContext } from './BoardContext'

/** The note for the move that led to the current ply. */
export function MoveExplanation({ moves }: { moves: LessonMove[] }) {
  const { ply } = useBoardContext()
  const s = getStrings()
  const locale = getLocale()
  const move = ply > 0 ? moves[ply - 1] : null

  return (
    <p className="shrink-0 overflow-y-auto rounded-md border border-zinc-300 bg-white px-4 py-3 text-base leading-relaxed text-zinc-800 shadow-sm lg:max-h-[50%] dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-200 dark:shadow-none">
      {move ? (
        <>
          <span className="font-semibold text-zinc-900 dark:text-white">{move.san}</span> —{' '}
          {move.explanation[locale]}
        </>
      ) : (
        s.moveExplanation.startingPosition
      )}
    </p>
  )
}
