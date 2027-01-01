'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import { BoardCoordinates } from './BoardCoordinates'
import { STATIC_BOARD_STYLE } from './boardTouch'
import { Dialog } from './Dialog'
import { getStrings } from '@/lib/i18n/strings'
import { moveBetween } from '@/lib/legalMoves'
import { buildPositions } from '@/lib/positions'
import { BOARD_ANIMATION_DURATION_MS, LAST_MOVE_SQUARE_COLOR } from '@/lib/theme'
import { useSettings } from './SettingsProvider'
import { MoveSequence } from './MoveSequence'
import { NavButton, NavIcon } from './BoardNavControls'

/** Steps through the engine's suggested move and its follow-up plan.
 *  `ply` is controlled by `PlanBoardButton`. */
export function PlanBoard({
  fenBefore,
  moves,
  boardOrientation,
  ply,
  setPly,
}: {
  fenBefore: string
  /** `[bestMove.san, ...bestMove.bestLine]`. */
  moves: string[]
  boardOrientation: 'white' | 'black'
  ply: number
  setPly: (updater: number | ((ply: number) => number)) => void
}) {
  const positions = buildPositions(fenBefore, moves)
  const lastMove = moveBetween(positions[ply - 1], positions[ply])
  const lastPly = positions.length - 1
  // Unique id required: multiple boards on one page crash otherwise.
  const boardId = useId()
  const s = getStrings()
  const boardColors = useSettings()

  return (
    <div className="flex w-full shrink-0 flex-col gap-3">
      {/* Capped by height so the plan and controls stay on a phone's screen. */}
      <BoardCoordinates
        show={boardColors.showCoordinates}
        orientation={boardOrientation}
        className="mx-auto w-full max-w-[min(100%,calc(100dvh-20rem))]"
      >
        <div className="aspect-square w-full overflow-hidden rounded shadow-lg">
          <Chessboard
            options={{
              id: boardId,
              position: positions[ply],
              boardOrientation,
              allowDragging: false,
              showNotation: false,
              boardStyle: STATIC_BOARD_STYLE,
              animationDurationInMs: BOARD_ANIMATION_DURATION_MS,
              darkSquareStyle: { backgroundColor: boardColors.dark },
              lightSquareStyle: { backgroundColor: boardColors.light },
              pieces: boardColors.pieces,
              squareStyles: lastMove
                ? {
                    [lastMove.from]: { backgroundColor: LAST_MOVE_SQUARE_COLOR },
                    [lastMove.to]: { backgroundColor: LAST_MOVE_SQUARE_COLOR },
                  }
                : undefined,
            }}
          />
        </div>
      </BoardCoordinates>
      <div className="flex flex-col gap-1 text-sm">
        <span className="text-xs text-zinc-600 dark:text-zinc-500">
          {s.planBoard.label} {ply} / {lastPly}
        </span>
        <MoveSequence
          fen={fenBefore}
          moves={moves}
          currentIndex={ply - 1}
          onSelectIndex={(i) => setPly(i + 1)}
        />
      </div>
      <div className="flex items-center gap-2">
        <NavButton
          onClick={() => setPly(0)}
          disabled={ply === 0}
          label={s.planBoard.navLabels.start}
        >
          <NavIcon d="M7 5v14M18 6l-6 6 6 6" />
        </NavButton>
        <NavButton
          onClick={() => setPly((p) => Math.max(0, p - 1))}
          disabled={ply === 0}
          label={s.planBoard.navLabels.previous}
        >
          <NavIcon d="M15 6l-6 6 6 6" />
        </NavButton>
        <NavButton
          onClick={() => setPly((p) => Math.min(lastPly, p + 1))}
          disabled={ply === lastPly}
          label={s.planBoard.navLabels.next}
        >
          <NavIcon d="M9 6l6 6-6 6" />
        </NavButton>
        <NavButton
          onClick={() => setPly(lastPly)}
          disabled={ply === lastPly}
          label={s.planBoard.navLabels.end}
        >
          <NavIcon d="M17 5v14M6 6l6 6-6 6" />
        </NavButton>
      </div>
    </div>
  )
}

/** "Show" link + dialog around `PlanBoard`. Remount with a new `key` when the
 *  plan changes. Owns `ply` so the dialog can stop ←/→ from bubbling to
 *  `BoardNavControls`' window listener, which would step the game instead.
 *  It renders a `<dialog>`, so it can't sit inside a `<p>`. */
export function PlanBoardButton({
  title,
  description,
  fenBefore,
  moves,
  boardOrientation,
}: {
  /** The dialog's title. */
  title: string
  /** Shown under the title, e.g. why the move is better. */
  description?: string
  fenBefore: string
  moves: string[]
  boardOrientation: 'white' | 'black'
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [ply, setPly] = useState(0)
  const lastPly = useMemo(() => buildPositions(fenBefore, moves).length - 1, [fenBefore, moves])
  const s = getStrings()

  return (
    <>
      {' — '}
      <button
        onClick={() => dialogRef.current?.showModal()}
        className="underline decoration-dotted underline-offset-2 hover:text-amber-600 dark:hover:text-amber-300"
      >
        {s.common.show}
      </button>
      <Dialog
        ref={dialogRef}
        title={title}
        titleClassName="text-sm text-amber-600 dark:text-amber-400"
        className="w-auto max-w-xl"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          e.stopPropagation()
          setPly((p) => (e.key === 'ArrowLeft' ? Math.max(0, p - 1) : Math.min(lastPly, p + 1)))
        }}
      >
        {description && <p className="text-sm text-zinc-700 dark:text-zinc-300">{description}</p>}
        <PlanBoard
          fenBefore={fenBefore}
          moves={moves}
          boardOrientation={boardOrientation}
          ply={ply}
          setPly={setPly}
        />
      </Dialog>
    </>
  )
}
