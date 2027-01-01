'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { BoardCoordinates } from './BoardCoordinates'
import { DRAG_STYLES } from './boardTouch'
import { whiteToMove } from '@/lib/drill'
import { getStrings } from '@/lib/i18n/strings'
import { legalDestinations, moveBetween } from '@/lib/legalMoves'
import { REVEAL_ARROW_COLOR } from '@/lib/theme'
import { useBoardContext } from './BoardContext'
import { useSettings, useMoveSound } from './SettingsProvider'
import { LegalMoveSquare } from './LegalMoveSquare'
import { PromotionPicker, type PromotionPiece } from './PromotionPicker'
import { ErrorText } from './ErrorText'
import { buttonClass } from './styles'

const OPPONENT_MOVE_DELAY_MS = 500

function revealArrow(fen: string, san: string) {
  try {
    const move = new Chess(fen).move(san)
    return [{ startSquare: move.from, endSquare: move.to, color: REVEAL_ARROW_COLOR }]
  } catch {
    return []
  }
}

/** Play a lesson's line from memory. Only your side (`myColor`) is
 *  quizzed; the opponent's replies auto-play. Progress is BoardProvider's
 *  `ply`, so MoveExplanation follows along without extra wiring. */
export function LessonQuiz({
  boardMaxWidthClassName = 'max-w-140 lg:max-w-[min(35rem,calc(100dvh-17rem))]',
  header,
  sidebarExtra,
  onComplete,
}: {
  /** Default: lg+, 17rem ≈ chrome above/below the board under a page header. */
  boardMaxWidthClassName?: string
  /** At the top of the sidebar. */
  header?: React.ReactNode
  sidebarExtra?: React.ReactNode
  /** Called once each time the line is played to its end. */
  onComplete?: () => void
}) {
  const { ply, setPly, positions, lastPly, myColor, boardOrientation, movesSan } = useBoardContext()
  const s = getStrings()
  const boardColors = useSettings()
  const [feedback, setFeedback] = useState<'incorrect' | null>(null)
  const [mistakes, setMistakes] = useState(0)
  const [hintsUsed, setHintsUsed] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(
    null,
  )

  const fen = positions[ply]
  useMoveSound(fen)
  const legalMoves = useMemo(
    () => (selectedSquare ? legalDestinations(fen, selectedSquare) : []),
    [selectedSquare, fen],
  )
  const legalMoveMap = useMemo(
    () => new Map(legalMoves.map((m) => [m.to, m.isCapture])),
    [legalMoves],
  )
  const lastMove = useMemo(() => moveBetween(positions[ply - 1], fen), [positions, ply, fen])
  const isMyTurn =
    ply < lastPly && (whiteToMove(ply + 1, positions[0]) ? 'white' : 'black') === myColor
  const isComplete = ply >= lastPly

  useEffect(() => {
    if (isComplete) onComplete?.()
    // Only on reaching the end, not when the caller passes a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isComplete])

  // Auto-play the opponent's move after a short delay.
  useEffect(() => {
    if (isMyTurn || isComplete) return
    const timer = setTimeout(() => setPly(ply + 1), OPPONENT_MOVE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [ply, isComplete, isMyTurn, setPly])

  const handleHint = useCallback(() => {
    setRevealed(true)
    setHintsUsed((h) => h + 1)
  }, [])

  const handleRestart = useCallback(() => {
    setPly(0)
    setFeedback(null)
    setMistakes(0)
    setHintsUsed(0)
    setRevealed(false)
    setSelectedSquare(null)
    setPendingPromotion(null)
  }, [setPly])

  // H → Show move, R → Restart. A focused button already handles keys natively.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.tagName === 'BUTTON') return
      const key = e.key.toLowerCase()
      if (key === 'h' && isMyTurn && !revealed && !isComplete) {
        handleHint()
      } else if (key === 'r') {
        handleRestart()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isMyTurn, revealed, isComplete, handleHint, handleRestart])

  function attemptMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    if (!isMyTurn) return false
    // A picker, not an auto-queen: a line can need underpromotion (Saavedra's c8=R).
    if (!promotion) {
      if (pendingPromotion) return false
      if (legalDestinations(fen, from).some((m) => m.to === to && m.isPromotion)) {
        setSelectedSquare(null)
        setPendingPromotion({ from, to })
        return true
      }
    }
    const chess = new Chess(fen)
    let move
    try {
      move = chess.move({ from, to, promotion: promotion ?? 'q' })
    } catch {
      return false
    }
    if (!move) return false

    setPendingPromotion(null)
    setSelectedSquare(null)
    if (move.san === movesSan[ply]) {
      setFeedback(null)
      setRevealed(false)
      setPly(ply + 1)
    } else {
      setFeedback('incorrect')
      setMistakes((m) => m + 1)
    }
    return true
  }

  function handleDrop({
    sourceSquare,
    targetSquare,
  }: {
    sourceSquare: string
    targetSquare: string | null
  }): boolean {
    if (!targetSquare) return false
    return attemptMove(sourceSquare, targetSquare)
  }

  function choosePromotion(promotion: PromotionPiece) {
    if (!pendingPromotion) return
    attemptMove(pendingPromotion.from, pendingPromotion.to, promotion)
  }

  function handleSquareClick({ square, piece }: { square: string; piece: unknown | null }) {
    if (!isMyTurn || pendingPromotion) return
    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null)
        return
      }
      const moved = attemptMove(selectedSquare, square)
      setSelectedSquare(!moved && piece ? square : null)
      return
    }
    if (piece) setSelectedSquare(square)
  }

  const arrows = revealed ? revealArrow(fen, movesSan[ply]) : []
  const colorLabel = s.common.color[myColor]

  // With a header (the lesson page), the status, buttons and hints live in the sidebar instead,
  // so the board keeps its size across modes. Without one, a fixed height keeps the board still.
  const statusRow = (
    <div
      className={`flex items-center justify-between gap-2 ${header ? 'min-h-9 flex-wrap' : 'h-9'}`}
    >
      {isComplete ? (
        <p className="text-lg font-medium">{s.lessonQuiz.lineComplete}</p>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {isMyTurn
            ? s.lessonQuiz.playingAs(colorLabel, ply + 1, lastPly)
            : s.lessonQuiz.opponentsMove}
        </p>
      )}
      <div className="flex shrink-0 items-center gap-2">
        <button onClick={handleRestart} className={buttonClass()}>
          {s.lessonQuiz.restart}
        </button>
        {!isComplete && (
          <button onClick={handleHint} disabled={revealed || !isMyTurn} className={buttonClass()}>
            {s.lessonQuiz.showMove}
          </button>
        )}
      </div>
    </div>
  )
  const result = isComplete ? (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      {mistakes === 0 && hintsUsed === 0
        ? s.lessonQuiz.perfect
        : s.lessonQuiz.summary(mistakes, hintsUsed)}
    </p>
  ) : (
    feedback === 'incorrect' && <ErrorText>{s.lessonQuiz.notQuiteTryAgain}</ErrorText>
  )
  const keyboardHint = <p className="text-xs text-zinc-600">{s.lessonQuiz.keyboardHint}</p>

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-center">
      <div className={`flex w-full shrink-0 flex-col gap-3 ${boardMaxWidthClassName}`}>
        {!header && statusRow}

        <BoardCoordinates
          show={boardColors.showCoordinates}
          orientation={boardOrientation}
          className="w-full"
        >
          <div className="relative w-full overflow-hidden rounded shadow-lg">
            <Chessboard
              options={{
                position: fen,
                boardOrientation,
                allowDragging: isMyTurn && !pendingPromotion,
                onPieceDrop: handleDrop,
                onSquareClick: handleSquareClick,
                squareRenderer: ({ square, children }) => (
                  <LegalMoveSquare
                    isSelected={square === selectedSquare}
                    isLegalMove={legalMoveMap.has(square)}
                    isCapture={legalMoveMap.get(square) ?? false}
                    isLastMove={square === lastMove?.from || square === lastMove?.to}
                  >
                    {children}
                  </LegalMoveSquare>
                ),
                darkSquareStyle: { backgroundColor: boardColors.dark },
                lightSquareStyle: { backgroundColor: boardColors.light },
                pieces: boardColors.pieces,
                showNotation: false,
                ...DRAG_STYLES,
                arrows,
              }}
            />
            {pendingPromotion && (
              <PromotionPicker
                color={myColor}
                square={pendingPromotion.to}
                orientation={boardOrientation}
                onChoose={choosePromotion}
              />
            )}
          </div>
        </BoardCoordinates>

        {!header && (
          <>
            {result}
            {keyboardHint}
          </>
        )}
      </div>

      {(header || sidebarExtra) && (
        <div className="flex w-full flex-col gap-4 lg:max-w-xs lg:flex-1 xl:max-w-sm">
          {header}
          {header && (
            <div className="flex flex-col gap-2">
              {statusRow}
              {result}
              {keyboardHint}
            </div>
          )}
          {sidebarExtra}
        </div>
      )}
    </div>
  )
}
