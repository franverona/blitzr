'use client'

import { useState } from 'react'
import Link from 'next/link'
import { getStrings } from '@/lib/i18n/strings'
import { START_FEN } from '@/lib/positions'
import { weightedLineIndex } from '@/lib/repertoire'
import type { RepertoireColor } from '@/lib/types'
import { BoardProvider } from './BoardContext'
import { LessonQuiz } from './LessonQuiz'
import { PageHeader } from './PageHeader'
import { buttonClass, SEGMENTED_CLASS, segmentClass, tabClass } from './styles'

/**
 * Plays one root-to-leaf line of the tree from memory, a different one on each "Next line",
 * drawn more often the more of the user's games it's the closest line to.
 */
export function RepertoireQuiz({
  color,
  lines,
  gameCounts,
}: {
  color: RepertoireColor
  lines: string[][]
  /** Per line, `lineGameCounts()`. */
  gameCounts: number[]
}) {
  const s = getStrings()
  // The first line in tree order: a random start would differ between the server and hydration.
  const [lineIndex, setLineIndex] = useState(0)
  // Bumped on every "Next line", so the quiz resets even if it draws the same line.
  const [run, setRun] = useState(0)
  const line = lines[lineIndex]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={s.repertoire.title}
        subtitle={line ? s.repertoire.quizLine(lineIndex + 1, lines.length) : undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              onClick={() => {
                setLineIndex((i) => weightedLineIndex(gameCounts, i))
                setRun((r) => r + 1)
              }}
              disabled={lines.length < 2}
              className={buttonClass()}
            >
              {s.repertoire.nextLine}
            </button>
            <ColorSwitch color={color} quiz />
            <ModeTabs color={color} quiz />
          </div>
        }
      />
      {line ? (
        <BoardProvider
          key={run}
          initialFen={START_FEN}
          movesSan={line}
          boardOrientation={color}
          myColor={color}
          initialPly={0}
        >
          <LessonQuiz />
        </BoardProvider>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.repertoire.noLinesToQuiz}</p>
      )}
    </div>
  )
}

/** Build/Quiz links for the repertoire page, styled like `Tabs`; `?mode=quiz` picks the quiz. */
export function ModeTabs({ color, quiz }: { color: RepertoireColor; quiz: boolean }) {
  const s = getStrings()
  return (
    <nav
      aria-label={s.repertoire.modesLabel}
      className="flex shrink-0 border-b border-zinc-200 dark:border-zinc-800"
    >
      <Link
        href={`/repertoire?color=${color}`}
        aria-current={quiz ? undefined : 'page'}
        className={tabClass(!quiz)}
      >
        {s.repertoire.build}
      </Link>
      <Link
        href={`/repertoire?color=${color}&mode=quiz`}
        aria-current={quiz ? 'page' : undefined}
        className={tabClass(quiz)}
      >
        {s.repertoire.quiz}
      </Link>
    </nav>
  )
}

/** White/Black, as a segmented control like the other filter groups. */
export function ColorSwitch({ color, quiz }: { color: RepertoireColor; quiz: boolean }) {
  const s = getStrings()
  return (
    <div className={SEGMENTED_CLASS}>
      {(['white', 'black'] as const).map((c) => (
        <Link
          key={c}
          href={`/repertoire?color=${c}${quiz ? '&mode=quiz' : ''}`}
          aria-current={c === color ? 'page' : undefined}
          className={segmentClass(c === color)}
        >
          {s.common.color[c]}
        </Link>
      ))}
    </div>
  )
}
