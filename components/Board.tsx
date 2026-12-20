'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { BoardCoordinates } from './BoardCoordinates'
import { describeEval, evalSymbol, formatEval } from '@/lib/analysis'
import { buildPositionChecklist, findingMarks } from '@/lib/checklist'
import { whiteToMove } from '@/lib/drill'
import { gameEndBadges } from '@/lib/gameEnd'
import { getStrings } from '@/lib/i18n/strings'
import { legalDestinations, moveBetween } from '@/lib/legalMoves'
import { formatMaterialDiff, materialDiff } from '@/lib/material'
import {
  BOARD_ANIMATION_DURATION_MS,
  CHECKLIST_ARROW_COLOR,
  CHECKLIST_SQUARE_COLOR,
  GAME_END_SQUARE_COLORS,
  LAST_MOVE_SQUARE_COLOR,
  REVEAL_ARROW_COLOR,
} from '@/lib/theme'
import type { PositionEval } from '@/lib/types'
import { useSettings, useMoveSound } from './SettingsProvider'
import { EvalBar } from './EvalBar'
import { LegalMoveSquare } from './LegalMoveSquare'
import { MoveList } from './MoveList'
import { PromotionPicker } from './PromotionPicker'
import { useBoardContext } from './BoardContext'
import { useLiveAnalysisContext } from './LiveAnalysis'
import { GameEndBadge } from './GameEndBadge'
import { Tabs } from './Tabs'

export function BoardView({
  boardMaxWidthClassName = 'max-w-160',
  sidebarMaxWidthClassName = 'lg:max-w-sm xl:max-w-md',
  sidebarExtra,
  navControls,
  sidebarTop,
  sidebarAltTab,
  sidebarHeader,
  boardTop,
  boardBottom,
  showMaterial = true,
  autoExplore = false,
  timeTrouble,
}: {
  boardMaxWidthClassName?: string
  /** Moving a piece on the recorded game enters explore mode. */
  autoExplore?: boolean
  /** The game page narrows it so its nav controls span the whole row. */
  sidebarMaxWidthClassName?: string
  /** Content below the move list. Keep it short — the move list fills the
   *  remaining height. */
  sidebarExtra?: React.ReactNode
  /** `BoardNavControls`, just above `sidebarExtra`. Below lg it sticks to the bottom of the
   *  screen, so stepping through moves never means scrolling the board away. */
  navControls?: React.ReactNode
  /** Content above the move list. */
  sidebarTop?: React.ReactNode
  /** A second sidebar tab, shown in place of `sidebarTop` and the move list. */
  sidebarAltTab?: { label: string; content: React.ReactNode; initiallyOpen?: boolean }
  /** Content above the sidebar's tabs. */
  sidebarHeader?: React.ReactNode
  /** A row above the board (the game page's player strips). */
  boardTop?: React.ReactNode
  /** Shares the material line's row below the board. */
  boardBottom?: React.ReactNode
  /** The material (and eval) line under the board. */
  showMaterial?: boolean
  /** `timeTroublePlies()`, for the move list. */
  timeTrouble?: number[]
} = {}) {
  const {
    ply,
    positions,
    myColor,
    boardOrientation,
    result,
    finalResults,
    movesSan,
    evals,
    setPly,
    exploring,
    explorePly,
    explorePositions,
    displayFen,
    exitExploring,
    attemptExploreMove,
  } = useBoardContext()
  const s = getStrings()
  const [altTabOpen, setAltTabOpen] = useState(sidebarAltTab?.initiallyOpen ?? false)
  const boardColors = useSettings()
  const hideHints = boardColors.hideEngineHints
  const { lines: liveLines, fen: liveFen, terminal: liveTerminal } = useLiveAnalysisContext()
  useMoveSound(displayFen)
  // The eval bar uses the latest completed search even if it's for the
  // previous position, so it doesn't blink on every step.
  const liveEval: PositionEval | undefined = liveLines?.[0]
    ? { cp: liveLines[0].cp, mate: liveLines[0].mate, bestMove: null }
    : (liveTerminal ?? undefined)
  // Saved analysis wins on the recorded game; live is the fallback and the
  // only source while exploring.
  const barEval = exploring ? liveEval : (evals?.[ply] ?? liveEval)
  // Unlike the bar, a stale arrow would point at the wrong squares.
  const liveLine = !hideHints && liveFen === displayFen ? (liveLines?.[0] ?? undefined) : undefined
  // Unique id required: two boards on one page (this + PlanBoard) crash otherwise.
  const boardId = useId()
  // Saved suggestion only for the user's own moves, and not while exploring
  // (it belongs to the recorded ply).
  const bestMove =
    !exploring && whiteToMove(ply + 1, positions[0]) === (myColor === 'white')
      ? evals?.[ply]?.bestMove
      : undefined

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null)
  const canMove = exploring || autoExplore
  const legalMoves = useMemo(
    () => (canMove && selectedSquare ? legalDestinations(displayFen, selectedSquare) : []),
    [canMove, selectedSquare, displayFen],
  )
  // Dropped on navigation, so a stale selection can't hide the board's marks.
  const [selectionFen, setSelectionFen] = useState(displayFen)
  if (selectionFen !== displayFen) {
    setSelectionFen(displayFen)
    setSelectedSquare(null)
  }
  const showLegalMoves = exploring || selectedSquare !== null
  const legalMoveMap = useMemo(
    () => new Map(legalMoves.map((m) => [m.to, m.isCapture])),
    [legalMoves],
  )

  // Keyed to the FEN it was opened on, so navigating away hides it.
  const [pendingPromotion, setPendingPromotion] = useState<{
    fen: string
    from: string
    to: string
  } | null>(null)
  const activePromotion = pendingPromotion?.fen === displayFen ? pendingPromotion : null

  function tryExploreMove(from: string, to: string): boolean {
    if (activePromotion) return false
    if (legalDestinations(displayFen, from).some((m) => m.to === to && m.isPromotion)) {
      setPendingPromotion({ fen: displayFen, from, to })
      return true
    }
    return attemptExploreMove(from, to)
  }

  function handleExploreDrop({
    sourceSquare,
    targetSquare,
  }: {
    sourceSquare: string
    targetSquare: string | null
  }): boolean {
    if (!targetSquare) return false
    return tryExploreMove(sourceSquare, targetSquare)
  }

  function handleExploreSquareClick({ square, piece }: { square: string; piece: unknown | null }) {
    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null)
        return
      }
      const moved = tryExploreMove(selectedSquare, square)
      setSelectedSquare(!moved && piece ? square : null)
      return
    }
    if (piece) setSelectedSquare(square)
  }

  const checklistSquareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {}
    // Built from the recorded ply, so they'd mark the wrong squares on an explored position.
    if (exploring) return { styles, arrows: [] }
    const findings = buildPositionChecklist(positions[ply])
    // react-chessboard keys arrows by start/end square, so dedupe.
    const arrowsByKey = new Map<string, { startSquare: string; endSquare: string; color: string }>()
    for (const f of findings) {
      const marks = findingMarks(f.reason)
      for (const square of marks.squares) {
        styles[square] = { backgroundColor: CHECKLIST_SQUARE_COLOR }
      }
      for (const [startSquare, endSquare] of marks.arrows) {
        arrowsByKey.set(`${startSquare}-${endSquare}`, {
          startSquare,
          endSquare,
          color: CHECKLIST_ARROW_COLOR,
        })
      }
    }
    return { styles, arrows: [...arrowsByKey.values()] }
  }, [positions, ply, exploring])
  // Same dedupe as above. The live arrow wins over the saved one on collision.
  const boardArrows = useMemo(() => {
    const arrows = new Map<string, { startSquare: string; endSquare: string; color: string }>()
    if (!exploring) {
      for (const arrow of checklistSquareStyles.arrows) {
        arrows.set(`${arrow.startSquare}-${arrow.endSquare}`, arrow)
      }
      if (bestMove && !hideHints) {
        arrows.set(`${bestMove.from}-${bestMove.to}`, {
          startSquare: bestMove.from,
          endSquare: bestMove.to,
          color: REVEAL_ARROW_COLOR,
        })
      }
    }
    if (liveLine) {
      arrows.set(`${liveLine.move.from}-${liveLine.move.to}`, {
        startSquare: liveLine.move.from,
        endSquare: liveLine.move.to,
        color: REVEAL_ARROW_COLOR,
      })
    }
    return [...arrows.values()]
  }, [checklistSquareStyles.arrows, bestMove, exploring, liveLine, hideHints])

  // The position shows mate/draw itself; resignations and timeouts (most
  // games) only get a badge on the recorded final ply.
  const gameEndBadgeList = useMemo(() => {
    const atRecordedEnd = !exploring && ply === positions.length - 1
    const kings = new Map(
      new Chess(displayFen)
        .board()
        .flat()
        .flatMap((cell) =>
          cell?.type === 'k'
            ? [[cell.color === 'w' ? 'white' : 'black', cell.square] as const]
            : [],
        ),
    )
    return gameEndBadges(displayFen, atRecordedEnd ? finalResults : undefined).flatMap((b) => {
      const square = kings.get(b.color)
      return square ? [{ square, variant: b.variant, label: s.board.endReasons[b.reason] }] : []
    })
  }, [displayFen, exploring, ply, positions.length, finalResults, s])
  const previousFen = exploring ? explorePositions[explorePly - 1] : positions[ply - 1]
  const lastMove = useMemo(() => moveBetween(previousFen, displayFen), [previousFen, displayFen])
  const boardSquareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {}
    for (const square of lastMove ? [lastMove.from, lastMove.to] : []) {
      styles[square] = { backgroundColor: LAST_MOVE_SQUARE_COLOR }
    }
    Object.assign(styles, checklistSquareStyles.styles)
    for (const badge of gameEndBadgeList) {
      styles[badge.square] = { backgroundColor: GAME_END_SQUARE_COLORS[badge.variant] }
    }
    return styles
  }, [checklistSquareStyles.styles, gameEndBadgeList, lastMove])

  // Only animate single-step moves; multi-ply jumps flicker. Switching between
  // recorded and explore modes counts as a jump.
  const navPly = exploring ? explorePly : ply
  const [prevNavPly, setPrevNavPly] = useState(navPly)
  const [prevExploring, setPrevExploring] = useState(exploring)
  const [isAdjacentStep, setIsAdjacentStep] = useState(false)
  if (navPly !== prevNavPly || exploring !== prevExploring) {
    setIsAdjacentStep(exploring === prevExploring && Math.abs(navPly - prevNavPly) === 1)
    setPrevNavPly(navPly)
    setPrevExploring(exploring)
  }

  // At lg+, pin the sidebar to the board column's measured height so the move
  // list fills it. CSS stretch can't: the list's own content would drive the row.
  const boardColumnRef = useRef<HTMLDivElement>(null)
  const [sidebarHeight, setSidebarHeight] = useState<number | undefined>(undefined)
  useEffect(() => {
    const el = boardColumnRef.current
    if (!el) return
    const query = window.matchMedia('(min-width: 1024px)')
    const measure = () =>
      setSidebarHeight(query.matches ? el.getBoundingClientRect().height : undefined)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    query.addEventListener('change', measure)
    return () => {
      observer.disconnect()
      query.removeEventListener('change', measure)
    }
  }, [])

  const mainSidebar = (
    // Joins the engine lines and the move list into one box; the move list keeps its own scroll.
    <div className="flex min-h-0 flex-col lg:flex-1 [&>*:not(:first-child)]:rounded-t-none [&>*:not(:first-child)]:border-t-0 [&>*:not(:last-child)]:rounded-b-none">
      {sidebarTop}
      <MoveList
        movesSan={movesSan}
        ply={ply}
        onSelect={(p) => {
          // Clicking a recorded move leaves explore mode.
          if (exploring) exitExploring()
          setPly(p)
        }}
        result={result}
        evals={evals}
        positions={positions}
        myColor={myColor}
        timeTrouble={timeTrouble}
      />
    </div>
  )

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-center">
      <div
        ref={boardColumnRef}
        className={`flex w-full shrink-0 flex-col gap-3 ${boardMaxWidthClassName}`}
      >
        {boardTop && <div className="flex min-h-8 items-center gap-2">{boardTop}</div>}
        <div className="flex items-stretch gap-2">
          {barEval && !hideHints && (
            <EvalBar
              evaluation={barEval}
              boardOrientation={boardOrientation}
              className={boardColors.showCoordinates ? 'mb-5 sm:mb-7' : ''}
            />
          )}
          <BoardCoordinates
            show={boardColors.showCoordinates}
            orientation={boardOrientation}
            className="w-full min-w-0"
          >
            <div className={`relative w-full ${boardMaxWidthClassName}`}>
              <div className="w-full overflow-hidden rounded shadow-lg">
                <Chessboard
                  options={{
                    id: boardId,
                    position: displayFen,
                    boardOrientation,
                    allowDragging: canMove,
                    onPieceDrop: canMove ? handleExploreDrop : undefined,
                    onSquareClick: canMove ? handleExploreSquareClick : undefined,
                    // squareRenderer overrides squareStyles, so only use it while
                    // exploring or picking a move.
                    squareRenderer: showLegalMoves
                      ? ({ square, children }) => (
                          <LegalMoveSquare
                            isSelected={square === selectedSquare}
                            isLegalMove={legalMoveMap.has(square)}
                            isCapture={legalMoveMap.get(square) ?? false}
                            isLastMove={square === lastMove?.from || square === lastMove?.to}
                          >
                            {children}
                          </LegalMoveSquare>
                        )
                      : undefined,
                    showAnimations: isAdjacentStep,
                    animationDurationInMs: BOARD_ANIMATION_DURATION_MS,
                    darkSquareStyle: { backgroundColor: boardColors.dark },
                    lightSquareStyle: { backgroundColor: boardColors.light },
                    pieces: boardColors.pieces,
                    showNotation: false,
                    squareStyles: showLegalMoves ? undefined : boardSquareStyles,
                    arrows: boardArrows,
                  }}
                />
              </div>
              {canMove && activePromotion && (
                <PromotionPicker
                  color={displayFen.split(' ')[1] === 'b' ? 'black' : 'white'}
                  square={activePromotion.to}
                  orientation={boardOrientation}
                  onChoose={(piece) => {
                    setPendingPromotion(null)
                    attemptExploreMove(activePromotion.from, activePromotion.to, piece)
                  }}
                />
              )}
              {gameEndBadgeList.map((badge) => (
                <GameEndBadge
                  key={`${badge.variant}-${badge.square}`}
                  square={badge.square}
                  label={badge.label}
                  variant={badge.variant}
                  boardOrientation={boardOrientation}
                />
              ))}
            </div>
          </BoardCoordinates>
        </div>
        {/* With strips: one line, so exploring can't grow the column (it sets the sidebar's height);
            the material line truncates instead, and the clock's `ml-auto` right-aligns. */}
        {(showMaterial || boardBottom || exploring) && (
          <div
            className={`flex items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 ${boardBottom ? '' : 'flex-wrap justify-between'}`}
          >
            {boardBottom}
            {showMaterial && (
              <p
                className={`text-zinc-700 dark:text-zinc-300 ${boardBottom ? 'min-w-0 truncate' : ''}`}
              >
                {s.board.material} {formatMaterialDiff(materialDiff(displayFen))}
                {barEval && (
                  <>
                    {' '}
                    · {evalSymbol(barEval)} {describeEval(barEval)} ({formatEval(barEval)})
                  </>
                )}
              </p>
            )}
            {exploring && (
              <p className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                <span className="text-accent font-medium">{s.board.exploring}</span>·
                <button
                  onClick={exitExploring}
                  className="underline hover:text-zinc-900 dark:hover:text-white"
                >
                  {s.board.backToGame}
                </button>
                <kbd className="rounded border border-zinc-300 px-1 font-sans dark:border-zinc-700 pointer-coarse:hidden">
                  Esc
                </kbd>
              </p>
            )}
          </div>
        )}
      </div>

      <div
        className={`flex min-h-0 w-full flex-col gap-4 lg:flex-1 ${sidebarMaxWidthClassName}`}
        style={sidebarHeight ? { height: sidebarHeight } : undefined}
      >
        {sidebarHeader}
        {sidebarAltTab ? (
          <Tabs
            tabs={[
              { id: 'main', label: s.board.movesTab },
              { id: 'alt', label: sidebarAltTab.label },
            ]}
            selected={altTabOpen ? 'alt' : 'main'}
            onSelect={(id) => setAltTabOpen(id === 'alt')}
            label={s.board.sidebarTabs}
            panelClassName="flex min-h-0 flex-col gap-4 lg:flex-1"
          >
            {altTabOpen ? sidebarAltTab.content : mainSidebar}
          </Tabs>
        ) : (
          mainSidebar
        )}
        {navControls && (
          // Sticky needs this to be a direct child of the long sidebar column. Its offset starts
          // inside <main>'s bottom padding (1rem above the tab bar below md, pb-6 above), hence
          // negative; lg:-mb-1 keeps lg's gap to sidebarExtra at gap-3.
          <div className="sticky -bottom-4 z-10 -mx-3 shrink-0 border-t border-zinc-300 bg-zinc-100 px-3 py-2 sm:-mx-6 sm:px-6 md:-bottom-6 lg:static lg:mx-0 lg:-mb-1 lg:border-0 lg:bg-transparent lg:p-0 dark:border-zinc-800 dark:bg-zinc-950 lg:dark:bg-transparent">
            {navControls}
          </div>
        )}
        {sidebarExtra}
      </div>
    </div>
  )
}
