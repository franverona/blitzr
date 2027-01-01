'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { getStrings } from '@/lib/i18n/strings'
import { legalDestinations, moveBetween } from '@/lib/legalMoves'
import { buildPositions } from '@/lib/positions'
import { StockfishEngine } from '@/lib/stockfish/client'
import type { MyColor } from '@/lib/types'
import { BoardCoordinates } from './BoardCoordinates'
import { DRAG_STYLES } from './boardTouch'
import { ErrorText } from './ErrorText'
import { NavButton, NavIcon } from './BoardNavControls'
import { LegalMoveSquare } from './LegalMoveSquare'
import { MoveList } from './MoveList'
import { PromotionPicker, type PromotionPiece } from './PromotionPicker'
import { useMoveSound, useSettings } from './SettingsProvider'
import { buttonClass } from './styles'
import { useKeepAwake } from './useKeepAwake'

export type PlayoutOutcome = 'won' | 'drawn' | 'lost'

/** What counts as a win: mate, promoting a pawn, or holding a draw. */
export type PlayoutGoal = 'mate' | 'promotion' | 'draw'

function finished(
  chess: Chess,
  myColor: MyColor,
  promoted: boolean,
  goal: PlayoutGoal,
): PlayoutOutcome | null {
  if (chess.isCheckmate()) return chess.turn() === myColor[0] ? 'lost' : 'won'
  if (promoted && goal === 'promotion') return 'won'
  if (!chess.isDraw() && !chess.isStalemate()) return null
  return goal === 'draw' ? 'won' : 'drawn'
}

export interface PlayoutMessages {
  thinking: string
  won: (myMoves: number) => string
  drawn: string
  lost: string
}

/**
 * A position played out against Stockfish, the user on `myColor`. The engine moves first when
 * it's its turn. Won per `goal`.
 */
export function PlayoutBoard({
  initialFen,
  myColor,
  orientation = myColor,
  engineOptions = [],
  movetimeMs,
  goal = 'mate',
  allowResign = false,
  messages,
  onGameOver,
  boardMaxWidthClassName,
  sidebar,
  footer,
}: {
  initialFen: string
  myColor: MyColor
  /** The side at the bottom; defaults to `myColor`. */
  orientation?: MyColor
  /** `setoption` commands sent once, before the engine's first search. */
  engineOptions?: string[]
  movetimeMs: number
  goal?: PlayoutGoal
  allowResign?: boolean
  messages: PlayoutMessages
  onGameOver?: (movesSan: string[], outcome: PlayoutOutcome, resigned: boolean) => void
  boardMaxWidthClassName: string
  /** Adds a sidebar with the move list, `sidebar.top` above it. `inProgress`: the user has
   *  moved and the game hasn't ended. `sidebar.ended` shows under the result of a game the user
   *  moved in, unmounted by a restart. */
  sidebar?: {
    top?: (inProgress: boolean) => React.ReactNode
    ended?: React.ReactNode
    className: string
  }
  footer?: React.ReactNode
}) {
  const s = getStrings()
  useKeepAwake()
  const boardColors = useSettings()
  const myTurnLetter = myColor[0]
  const startsWithMe = new Chess(initialFen).turn() === myTurnLetter
  // A game page's final ply can already be mate or a draw: nothing left to play.
  const initialOutcome = finished(new Chess(initialFen), myColor, false, 'mate')
  const engineOpens = !startsWithMe && !initialOutcome

  const [fen, setFen] = useState(initialFen)
  const [movesSan, setMovesSan] = useState<string[]>([])
  const [outcome, setOutcome] = useState<PlayoutOutcome | null>(initialOutcome)
  const [thinking, setThinking] = useState(engineOpens)
  const [engineFailed, setEngineFailed] = useState(false)
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(
    null,
  )
  // A ply picked in the move list to look back at; null follows the game.
  const [viewPly, setViewPly] = useState<number | null>(null)
  const positions = useMemo(() => buildPositions(initialFen, movesSan), [initialFen, movesSan])
  const shownFen = viewPly === null ? fen : positions[viewPly]
  // Bumped on restart, so a reply still in flight for the old game is dropped.
  const gameRef = useRef(0)
  const [gameCount, setGameCount] = useState(0)
  const engineRef = useRef<Promise<StockfishEngine> | null>(null)
  // One search at a time on the worker: a restart mid-search queues the next one behind it.
  const searchRef = useRef<Promise<unknown>>(Promise.resolve())
  // Reset, not just terminated: Strict Mode remounts, and a dead worker's search never settles.
  useEffect(
    () => () => {
      void engineRef.current?.then((e) => e.terminate())
      engineRef.current = null
      searchRef.current = Promise.resolve()
    },
    [],
  )
  useMoveSound(shownFen)

  const myTurn = viewPly === null && !outcome && !thinking && new Chess(fen).turn() === myTurnLetter
  const myMoves = startsWithMe ? Math.ceil(movesSan.length / 2) : Math.floor(movesSan.length / 2)
  const legalMoves = useMemo(
    () => (selectedSquare ? legalDestinations(fen, selectedSquare) : []),
    [selectedSquare, fen],
  )
  const legalMoveMap = useMemo(
    () => new Map(legalMoves.map((m) => [m.to, m.isCapture])),
    [legalMoves],
  )

  function end(line: string[], result: PlayoutOutcome | null, resigned = false) {
    setOutcome(result)
    if (result) onGameOver?.(line, result, resigned)
  }

  function getEngine(): Promise<StockfishEngine> {
    return (engineRef.current ??= (async () => {
      const engine = new StockfishEngine()
      if (engineOptions.length > 0) await engine.configure(engineOptions)
      return engine
    })())
  }

  /** The engine's move for `afterFen`; sets no state, so an effect can start it. */
  async function searchMove(afterFen: string): Promise<string | null> {
    const search = searchRef.current.then(async () =>
      (await getEngine()).evaluate(afterFen, movetimeMs),
    )
    searchRef.current = search.catch(() => {})
    return (await search).bestMove?.san ?? null
  }

  // The whole line, not the latest FEN: a FEN has no history, so it can't see threefold repetition.
  function replay(line: string[]): Chess {
    const chess = new Chess(initialFen)
    for (const san of line) chess.move(san)
    return chess
  }

  function applyEngineMove(line: string[], san: string | null) {
    setThinking(false)
    if (!san) return
    const chess = replay(line)
    const move = chess.move(san)
    const next = [...line, move.san]
    setFen(chess.fen())
    setMovesSan(next)
    setViewPly(null)
    end(next, finished(chess, myColor, false, goal))
  }

  function engineFailure() {
    setEngineFailed(true)
    setThinking(false)
  }

  function engineReply(afterFen: string, line: string[]) {
    const game = gameRef.current
    setThinking(true)
    searchMove(afterFen).then(
      (san) => game === gameRef.current && applyEngineMove(line, san),
      () => game === gameRef.current && engineFailure(),
    )
  }

  // The engine opens when the position starts on its side; re-run on every restart.
  useEffect(() => {
    if (!engineOpens) return
    let cancelled = false
    // gameRef too: a resignation during this search ends the game without a restart.
    const game = gameRef.current
    const live = () => !cancelled && game === gameRef.current
    searchMove(initialFen).then(
      (san) => live() && applyEngineMove([], san),
      () => live() && engineFailure(),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameCount])

  function attemptMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    // choosePromotion() calls this in the same render, while pendingPromotion is still set.
    if (!myTurn || (pendingPromotion && !promotion)) return false
    if (!promotion && legalDestinations(fen, from).some((m) => m.to === to && m.isPromotion)) {
      setPendingPromotion({ from, to })
      return false
    }
    const chess = replay(movesSan)
    let move
    try {
      move = chess.move({ from, to, promotion })
    } catch {
      return false
    }
    const next = [...movesSan, move.san]
    setSelectedSquare(null)
    setFen(chess.fen())
    setMovesSan(next)
    const result = finished(chess, myColor, Boolean(move.promotion), goal)
    end(next, result)
    if (!result) engineReply(chess.fen(), next)
    return true
  }

  function choosePromotion(promotion: PromotionPiece) {
    if (!pendingPromotion) return
    const { from, to } = pendingPromotion
    setPendingPromotion(null)
    attemptMove(from, to, promotion)
  }

  function handleRestart() {
    gameRef.current++
    setGameCount((n) => n + 1)
    setFen(initialFen)
    setMovesSan([])
    setOutcome(initialOutcome)
    setThinking(engineOpens)
    setEngineFailed(false)
    setSelectedSquare(null)
    setPendingPromotion(null)
    setViewPly(null)
  }

  function handleResign() {
    gameRef.current++
    setThinking(false)
    end(movesSan, 'lost', true)
  }

  // Back to the user's last move, dropping the engine's reply (or its search still running).
  function handleTakeBack() {
    let ply = movesSan.length - 1
    while (ply >= 0 && new Chess(positions[ply]).turn() !== myTurnLetter) ply--
    if (ply < 0) return
    gameRef.current++
    setThinking(false)
    setFen(positions[ply])
    setMovesSan(movesSan.slice(0, ply))
    setViewPly(null)
    setSelectedSquare(null)
  }

  const shownPly = viewPly ?? movesSan.length
  const lastMove = moveBetween(positions[shownPly - 1], shownFen)
  const goTo = (p: number) => {
    setSelectedSquare(null)
    setViewPly(p >= movesSan.length ? null : Math.max(0, p))
  }

  // ←/→ and Home/End, as on the game page, while the move list is shown.
  useEffect(() => {
    if (!sidebar) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return
      const target =
        e.key === 'ArrowLeft'
          ? shownPly - 1
          : e.key === 'ArrowRight'
            ? shownPly + 1
            : e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? movesSan.length
                : null
      if (target === null) return
      e.preventDefault()
      goTo(target)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function handleSquareClick({ square, piece }: { square: string; piece: unknown | null }) {
    if (!myTurn) return
    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null)
        return
      }
      const moved = attemptMove(selectedSquare, square)
      setSelectedSquare(!moved && piece && !pendingPromotion ? square : null)
      return
    }
    if (piece) setSelectedSquare(square)
  }

  const status = (
    <p
      className={
        outcome === 'won'
          ? 'text-lg font-medium text-emerald-600 dark:text-emerald-400'
          : outcome === 'lost'
            ? 'text-lg font-medium text-red-600 dark:text-red-400'
            : 'text-sm text-zinc-600 dark:text-zinc-400'
      }
    >
      {outcome === 'won'
        ? messages.won(myMoves)
        : outcome === 'drawn'
          ? messages.drawn
          : outcome === 'lost'
            ? messages.lost
            : thinking
              ? messages.thinking
              : s.endgamePlayout.yourMove(s.common.color[myColor], Number(fen.split(' ')[5]))}
    </p>
  )
  const canTakeBack = myMoves > 0 && !pendingPromotion

  const boardColumn = (
    <div className={`flex w-full shrink-0 flex-col gap-3 ${boardMaxWidthClassName}`}>
      {/* With a sidebar, the status and buttons live there instead. */}
      {!sidebar && (
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
          {status}
          <div className="flex shrink-0 gap-2">
            {allowResign && !outcome && (
              <>
                <button onClick={handleTakeBack} disabled={!canTakeBack} className={buttonClass()}>
                  {s.playBot.takeBack}
                </button>
                <button onClick={handleResign} className={buttonClass()}>
                  {s.playBot.resign}
                </button>
              </>
            )}
            <button onClick={handleRestart} className={buttonClass()}>
              {s.lessonQuiz.restart}
            </button>
          </div>
        </div>
      )}

      <BoardCoordinates
        show={boardColors.showCoordinates}
        orientation={orientation}
        className="w-full"
      >
        <div className="relative w-full overflow-hidden rounded shadow-lg">
          <Chessboard
            options={{
              position: shownFen,
              boardOrientation: orientation,
              allowDragging: myTurn && !pendingPromotion,
              onPieceDrop: ({ sourceSquare, targetSquare }) =>
                targetSquare ? attemptMove(sourceSquare, targetSquare) : false,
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
            }}
          />
          {pendingPromotion && (
            <PromotionPicker
              color={myColor}
              square={pendingPromotion.to}
              orientation={orientation}
              onChoose={choosePromotion}
            />
          )}
        </div>
      </BoardCoordinates>

      {footer}
      {engineFailed && <ErrorText>{s.endgamePlayout.engineFailed}</ErrorText>}
    </div>
  )

  if (!sidebar) return boardColumn
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:justify-center">
      {boardColumn}
      {/* The content is absolute at lg+, so the move list can't grow the row past the board. */}
      {/* mb-7: end level with the board, not the file labels under it. */}
      <div
        className={`relative w-full ${boardColors.showCoordinates ? 'lg:mb-7' : ''} ${sidebar.className}`}
      >
        <div className="flex flex-col gap-3 lg:absolute lg:inset-0">
          {sidebar.top?.(myMoves > 0 && !outcome)}
          {status}
          {outcome && myMoves > 0 && sidebar.ended}
          <MoveList
            movesSan={movesSan}
            ply={shownPly}
            onSelect={goTo}
            positions={positions}
            myColor={myColor}
          />
          <div className="flex shrink-0 items-center gap-2">
            <NavButton
              onClick={() => goTo(0)}
              disabled={shownPly === 0}
              label={s.board.navLabels.start}
            >
              <NavIcon d="M7 5v14M18 6l-6 6 6 6" />
            </NavButton>
            <NavButton
              onClick={() => goTo(shownPly - 1)}
              disabled={shownPly === 0}
              label={s.board.navLabels.previous}
            >
              <NavIcon d="M15 6l-6 6 6 6" />
            </NavButton>
            <NavButton
              onClick={() => goTo(shownPly + 1)}
              disabled={viewPly === null}
              label={s.board.navLabels.next}
            >
              <NavIcon d="M9 6l6 6-6 6" />
            </NavButton>
            <NavButton
              onClick={() => goTo(movesSan.length)}
              disabled={viewPly === null}
              label={s.board.navLabels.end}
            >
              <NavIcon d="M17 5v14M6 6l6 6-6 6" />
            </NavButton>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {allowResign && !outcome && (
              <>
                <ActionButton
                  onClick={handleTakeBack}
                  disabled={!canTakeBack}
                  label={s.playBot.takeBack}
                  icon="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"
                />
                <ActionButton
                  onClick={handleResign}
                  variant="danger"
                  label={s.playBot.resign}
                  icon="M5 21V4h12l-2 4 2 4H5"
                />
              </>
            )}
            {/* Mid-game it throws the game away; once it's over, it's the next thing to do. */}
            <ActionButton
              onClick={handleRestart}
              variant={outcome ? 'primary' : allowResign ? 'danger' : 'secondary'}
              label={s.playBot.restart}
              icon="M3 12a9 9 0 1 0 3-6.7M3 3v5h5"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function ActionButton({
  onClick,
  disabled = false,
  variant = 'secondary',
  label,
  icon,
}: {
  onClick: () => void
  disabled?: boolean
  variant?: 'secondary' | 'primary' | 'danger'
  label: string
  icon: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap ${buttonClass({ variant })}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={icon} />
      </svg>
      {label}
    </button>
  )
}
