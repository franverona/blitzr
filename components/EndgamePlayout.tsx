'use client'

import { useState } from 'react'
import toast from 'react-hot-toast'
import { recordLessonPlayWin } from '@/app/actions'
import { botMovetimeMs, botUciOptions, type BotElo } from '@/lib/botStrength'
import { getStrings } from '@/lib/i18n/strings'
import { swapColors } from '@/lib/positions'
import { resolveOrientation } from '@/lib/theme'
import type { Lesson, MyColor } from '@/lib/types'
import { useBoardContext } from './BoardContext'
import { BotStrengthSelect } from './BotStrengthSelect'
import { PlayoutBoard, type PlayoutGoal } from './PlayoutBoard'
import { Select } from './Select'
import { useSettings } from './SettingsProvider'
import { INPUT_CLASS } from './styles'

// Enough to defend K+Q/K+R vs K well; the engine never has a real choice to make.
const FULL_STRENGTH_MOVETIME_MS = 300

/**
 * A lesson's position played out against Stockfish at a chosen strength: the user has the lesson's
 * side, in either color (the other one swaps the whole position's colors). Won per the lesson's
 * goal: mate, promotion (a line ending in one), or `playGoal`.
 */
export function EndgamePlayout({
  lesson,
  header,
  boardMaxWidthClassName,
}: {
  lesson: Lesson
  /** At the top of the sidebar. */
  header: React.ReactNode
  boardMaxWidthClassName: string
}) {
  const s = getStrings()
  const [elo, setElo] = useState<BotElo | null>(null)
  const [color, setColor] = useState<MyColor>(lesson.primaryColor)
  const { boardOrientation, setBoardOrientation } = useBoardContext()
  const { trainingOrientation } = useSettings()
  const goal: PlayoutGoal =
    lesson.playGoal ?? (lesson.moves.at(-1)?.san.includes('=') ? 'promotion' : 'mate')
  return (
    <PlayoutBoard
      // The engine is configured once, so a new strength needs a fresh board; so does a new color.
      key={`${color}-${elo ?? 'full'}`}
      initialFen={color === lesson.primaryColor ? lesson.initialFen : swapColors(lesson.initialFen)}
      myColor={color}
      orientation={boardOrientation}
      engineOptions={elo ? botUciOptions(elo) : []}
      movetimeMs={elo ? botMovetimeMs(elo) : FULL_STRENGTH_MOVETIME_MS}
      goal={goal}
      onGameOver={(_line, outcome) => {
        if (outcome !== 'won') return
        recordLessonPlayWin(lesson.slug, elo).catch(() =>
          toast.error(s.lessonPractice.progressSaveFailed, { id: 'lesson-progress' }),
        )
      }}
      // Take back, for practice.
      allowResign
      messages={{
        thinking: goal === 'draw' ? s.playBot.thinking : s.endgamePlayout.engineThinking,
        won: goal === 'draw' ? s.endgamePlayout.held : s.endgamePlayout.won,
        drawn: s.endgamePlayout.drawn,
        lost: s.endgamePlayout.lost,
      }}
      sidebar={{
        top: (inProgress) => (
          <div className="flex flex-col gap-2">
            {header}
            <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              {s.endgamePlayout.playAs}
              <Select
                value={color}
                disabled={inProgress}
                onChange={(e) => {
                  const next = e.target.value === 'black' ? 'black' : 'white'
                  setColor(next)
                  setBoardOrientation(resolveOrientation(trainingOrientation, next))
                }}
                className={INPUT_CLASS}
              >
                <option value="white">{s.common.color.white}</option>
                <option value="black">{s.common.color.black}</option>
              </Select>
            </label>
            <BotStrengthSelect
              value={elo}
              onChange={setElo}
              locked={inProgress}
              fullStrengthOption
            />
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {goal === 'draw'
                ? s.endgamePlayout.goalDraw
                : goal === 'promotion'
                  ? s.endgamePlayout.goalPromotion
                  : s.endgamePlayout.goalMate}
            </p>
          </div>
        ),
        className: 'lg:max-w-xs xl:max-w-sm',
      }}
      boardMaxWidthClassName={boardMaxWidthClassName}
    />
  )
}
