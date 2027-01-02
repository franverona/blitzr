'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Chess, type Move } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { BoardCoordinates } from './BoardCoordinates'
import { DRAG_STYLES } from './boardTouch'
import { DrillFilters } from './DrillFilters'
import { submitDrillAnswer, undoDrillAnswer } from '@/app/actions'
import { isNearBestMove, keepsForcedMate, RECALL_DAYS, RECALL_MIN_ANSWERS } from '@/lib/drill'
import { explainLine } from '@/lib/lineExplanation'
import { getStrings } from '@/lib/i18n/strings'
import { legalDestinations, moveBetween } from '@/lib/legalMoves'
import { hintPieceName } from '@/lib/san'
import { StockfishEngine } from '@/lib/stockfish/client'
import { terminalEval } from '@/lib/stockfish/analyze'
import { describeBetterMove, describeBlunderReason, detectBlunderReason } from '@/lib/tactics'
import { REVEAL_ARROW_COLOR } from '@/lib/theme'
import type {
  BlunderReason,
  DrillPrompt,
  DrillRecall,
  DrillSourceType,
  DrillUndo,
} from '@/lib/types'
import { useSettings, useMoveSound } from './SettingsProvider'
import { LegalMoveSquare } from './LegalMoveSquare'
import { Badge } from './Badge'
import { SectionLabel } from './Card'
import { ErrorText } from './ErrorText'
import { LightbulbIcon } from './NavIcons'
import { PieceMoveLabel, useFormatSan } from './PieceMoveLabel'
import { PhoneActionBar } from './PhoneActionBar'
import { PlanBoardButton } from './PlanBoard'
import { PlayerAvatar } from './PlayerAvatar'
import { SideToMove } from './SideToMove'
import { PromotionPicker, type PromotionPiece } from './PromotionPicker'
import { buttonClass, LINK_CLASS, TAP_AREA_CLASS, type Tone } from './styles'
import { Tooltip } from './Tooltip'
import { useKeepAwake } from './useKeepAwake'

// 'helped': right move, but after the hint showed its square, so it's scheduled as a miss.
type Feedback = 'correct' | 'alternative' | 'helped' | 'incorrect' | null

interface DrillAnswer {
  gameId: string
  sourceType: DrillSourceType
  ply: number
  correct: boolean
}

const ALTERNATIVE_CHECK_MOVETIME_MS = 300
// Long enough to see the move land and read the feedback.
const AUTO_ADVANCE_DELAY_MS = 1200
// Per tab, so a reload resumes the session instead of drawing a new one.
const SESSION_STORAGE_KEY = 'blitzr-drill-session'
// Its own slot, so retrying a game doesn't drop an unfinished deck session.
const RETRY_STORAGE_KEY = 'blitzr-drill-retry-session'

const KIND_TONE: Record<DrillSourceType, Tone> = {
  deviation: 'blue',
  blunder: 'rose',
  punish: 'amber',
  mate: 'accent',
}

const KBD_CLASS =
  'rounded border border-zinc-300 bg-zinc-50 px-1.5 py-0.5 font-sans text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'

/** `retry`: a missed card shown once more at the end of the session, not graded again. */
type SessionPrompt = DrillPrompt & { retry?: true }

interface StoredSession {
  deckKey: string
  prompts: SessionPrompt[]
  /** The next unanswered card. */
  index: number
  tally: { correct: number; incorrect: number }
  dueCount: number
}

function revealArrows(
  prompt: DrillPrompt,
): { startSquare: string; endSquare: string; color: string }[] {
  const chess = new Chess(prompt.fen)
  const arrows: { startSquare: string; endSquare: string; color: string }[] = []
  for (const san of prompt.correctMoves) {
    try {
      const move = chess.move(san)
      chess.undo()
      arrows.push({ startSquare: move.from, endSquare: move.to, color: REVEAL_ARROW_COLOR })
    } catch {
      // Skip rather than crash if a card's data is out of sync.
    }
  }
  return arrows
}

// "This leaves…" reads as the tail of "Their last move: …".
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function readStoredSession(storageKey: string): string | null {
  try {
    return sessionStorage.getItem(storageKey)
  } catch {
    return null
  }
}

/** Resumes this tab's session if it's for the same filters and unfinished, so
 *  a reload after it draws the next due cards. */
function parseStoredSession(raw: string | null, deckKey: string): StoredSession | null {
  try {
    const saved = JSON.parse(raw ?? 'null') as StoredSession | null
    return saved?.deckKey === deckKey && saved.index < saved.prompts.length ? saved : null
  } catch {
    return null
  }
}

const noSubscribe = () => () => {}

// lg+: 3.5rem ≈ chrome above/below the board (padding, coordinates).
const BOARD_CLASS =
  'mx-auto w-full max-w-140 shrink-0 lg:mx-0 lg:max-w-[min(52rem,calc(100dvh-3.5rem))] xl:max-w-[min(56rem,calc(100dvh-3.5rem))] 2xl:max-w-[min(60rem,calc(100dvh-3.5rem))]'
const SIDEBAR_CLASS =
  'mx-auto flex w-full max-w-140 flex-col gap-3 lg:mx-0 lg:max-w-xs lg:flex-1 xl:max-w-sm'
const LAYOUT_CLASS = 'flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-center'

export function DrillSession(props: Omit<Parameters<typeof DrillDeck>[0], 'resumed'>) {
  // undefined during SSR and hydration (no sessionStorage); rendering nothing
  // until it's read keeps the server's fresh deck from flashing first.
  const raw = useSyncExternalStore(
    noSubscribe,
    () => readStoredSession(props.retryGameId ? RETRY_STORAGE_KEY : SESSION_STORAGE_KEY),
    () => undefined,
  )
  // A blank board's space keeps the header in place until the session renders.
  if (raw === undefined)
    return (
      <div className={LAYOUT_CLASS}>
        <div className={`aspect-square ${BOARD_CLASS}`} />
        {/* Phones show the card above the header. */}
        <div className={`max-md:invisible ${SIDEBAR_CLASS}`}>
          <SessionHeader {...props} />
        </div>
      </div>
    )
  return <DrillDeck {...props} resumed={parseStoredSession(raw, props.deckKey)} />
}

function SessionHeader({
  retryGameId,
  sourceType,
  opening,
}: {
  retryGameId?: string
  sourceType?: DrillSourceType
  opening?: string
}) {
  if (!retryGameId) return <DrillFilters sourceType={sourceType} opening={opening} />
  const t = getStrings().drillRetry
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h1 className="text-base font-semibold">{t.title}</h1>
        <Link
          href={`/games/${encodeURIComponent(retryGameId)}?view=summary`}
          className={`text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}
        >
          {t.backToGame}
        </Link>
      </div>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{t.note}</p>
    </div>
  )
}

function DrillDeck({
  resumed,
  deckKey,
  prompts,
  avatars,
  totalCards,
  dueCount,
  recall = [],
  filtered,
  sourceType,
  opening,
  retryGameId,
}: {
  resumed: StoredSession | null
  /** The active filters, or the game and its analysis; a stored session only resumes under the
   *  same ones. */
  deckKey: string
  prompts: DrillPrompt[]
  /** Opponents' avatars by game id, arriving after the cards. */
  avatars: Promise<Record<string, string | null>>
  totalCards: number
  /** Due cards matching the filter, before the session cap. */
  dueCount: number
  recall?: DrillRecall[]
  filtered: boolean
  sourceType?: DrillSourceType
  opening?: string
  /** Retrying this game's mistakes: nothing is saved, so there's nothing to undo either. */
  retryGameId?: string
}) {
  // Built here, not passed from the page: a server-built element rendered in
  // several branches trips React's key warning.
  const header = (
    <SessionHeader retryGameId={retryGameId} sourceType={sourceType} opening={opening} />
  )
  // Snapshotted from the first render: submitDrillAnswer revalidates /drill,
  // and fresh props would reshuffle the active session (or jump to the empty
  // state after the last card). The setter is only for "Shuffle and restart".
  const s = getStrings()
  useKeepAwake()
  const boardColors = useSettings()
  const formatSan = useFormatSan()
  const [sessionPrompts, setSessionPrompts] = useState<SessionPrompt[]>(resumed?.prompts ?? prompts)
  const [sessionTotalCards] = useState(totalCards)
  const [sessionDueCount] = useState(resumed?.dueCount ?? dueCount)
  const [index, setIndex] = useState(resumed?.index ?? 0)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null)
  const [tally, setTally] = useState(resumed?.tally ?? { correct: 0, incorrect: 0 })
  const [hangingReason, setHangingReason] = useState<BlunderReason | null>(null)
  const [hintLevel, setHintLevel] = useState(0)
  // The played move stays on the board, right or wrong; a wrong one gets the
  // reveal arrow on top to compare against.
  const [committedFen, setCommittedFen] = useState<string | null>(null)
  // An accepted non-engine move and the engine's reply line to it.
  const [alternativeLine, setAlternativeLine] = useState<string[] | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(
    null,
  )

  const [checking, setChecking] = useState(false)
  const autoAdvance = boardColors.drillAutoAdvance
  // Answers whose save failed. Kept across cards so auto-advance can't hide the error.
  const [unsaved, setUnsaved] = useState<DrillAnswer[]>([])
  // The current card's answer, until Next: its save resolves to what undoing it needs.
  const lastAnswerRef = useRef<{ answer: DrillAnswer; saved: Promise<DrillUndo | null> } | null>(
    null,
  )
  const [undoing, setUndoing] = useState(false)
  const [undoError, setUndoError] = useState<string | null>(null)

  // A ref, not state, so a move can't be graded twice within the same tick.
  const answeredRef = useRef(false)
  const boardRef = useRef<HTMLDivElement>(null)
  // Created on the first non-engine answer to a blunder card.
  const engineRef = useRef<StockfishEngine | null>(null)
  useEffect(() => () => engineRef.current?.terminate(), [])

  // Into the prompts, so they're stored with the session. A resumed card missing here keeps its own.
  useEffect(() => {
    let cancelled = false
    avatars.then(
      (urls) => {
        if (cancelled) return
        setSessionPrompts((prev) =>
          prev.map((p) => {
            const url = urls[p.gameId]
            return url && url !== p.opponentAvatarUrl ? { ...p, opponentAvatarUrl: url } : p
          }),
        )
      },
      () => {}, // Decorative: the letter badges stay.
    )
    return () => {
      cancelled = true
    }
  }, [avatars])

  // An answered card counts as done, so a reload before "Next" skips it.
  useEffect(() => {
    const saved: StoredSession = {
      deckKey,
      prompts: sessionPrompts,
      index: feedback ? index + 1 : index,
      tally,
      dueCount: sessionDueCount,
    }
    try {
      sessionStorage.setItem(
        retryGameId ? RETRY_STORAGE_KEY : SESSION_STORAGE_KEY,
        JSON.stringify(saved),
      )
    } catch {
      // Storage full or blocked: the session just won't survive a reload.
    }
  }, [deckKey, retryGameId, sessionPrompts, index, feedback, tally, sessionDueCount])

  // Undefined on the session-complete screen; keeps the hooks unconditional.
  const prompt = sessionPrompts[index] as SessionPrompt | undefined
  // The tally and "more due" count cards, not the retries appended to the session.
  const cardCount = sessionPrompts.filter((p) => !p.retry).length
  const legalMoves = useMemo(
    () => (selectedSquare && prompt ? legalDestinations(prompt.fen, selectedSquare) : []),
    [selectedSquare, prompt],
  )
  const legalMoveMap = useMemo(
    () => new Map(legalMoves.map((m) => [m.to, m.isCapture])),
    [legalMoves],
  )
  useMoveSound(committedFen ?? prompt?.fen ?? '')

  // Answers during a replay still re-grade the cards for real. A game's mistakes stay in order.
  function handleRestart() {
    setSessionPrompts((prev) => {
      const cards = prev.filter((p) => !p.retry)
      return retryGameId ? cards : shuffle(cards)
    })
    setIndex(0)
    setTally({ correct: 0, incorrect: 0 })
    setFeedback(null)
    setHangingReason(null)
    setHintLevel(0)
    setCommittedFen(null)
    setAlternativeLine(null)
    setSelectedSquare(null)
    setPendingPromotion(null)
    answeredRef.current = false
  }

  const handleNext = useCallback(() => {
    // A miss comes back once at the end, while the right move is fresh: an SRS learning step.
    if (prompt && !prompt.retry && (feedback === 'incorrect' || feedback === 'helped')) {
      setSessionPrompts((prev) => [...prev, { ...prompt, retry: true }])
    }
    answeredRef.current = false
    lastAnswerRef.current = null
    setUndoError(null)
    setFeedback(null)
    setHangingReason(null)
    setHintLevel(0)
    setCommittedFen(null)
    setAlternativeLine(null)
    setSelectedSquare(null)
    setIndex((i) => i + 1)
    // Next stays on a phone's screen while the explanation is scrolled, which hides the board.
    boardRef.current?.scrollIntoView({ block: 'nearest' })
  }, [prompt, feedback])

  const handleHint = useCallback(() => {
    setHintLevel((level) => Math.min(3, level + 1))
  }, [])

  // Unchecking during the pause cancels it.
  useEffect(() => {
    if (!autoAdvance || !feedback || feedback === 'incorrect' || undoing) return
    const timer = setTimeout(handleNext, AUTO_ADVANCE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [autoAdvance, feedback, handleNext, undoing])

  // A focused button already handles Enter/Space natively; avoid firing twice.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.tagName === 'BUTTON') return
      // The better move's plan dialog: its keys mustn't answer or advance the card behind it.
      if (e.target instanceof Element && e.target.closest('dialog')) return
      // Like the disabled buttons: the undo's reset would land on the next card.
      if (undoing) return
      if ((e.key === ' ' || e.key === 'Enter') && feedback) {
        e.preventDefault()
        handleNext()
      } else if (e.key.toLowerCase() === 'h' && !feedback) {
        handleHint()
      } else if (e.key.toLowerCase() === 'u' && feedback) {
        handleUndo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (sessionPrompts.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-140 flex-col gap-3">
        {header}
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {retryGameId
            ? s.drillRetry.noMistakes
            : sessionTotalCards === 0
              ? s.drill.nothingToDrillYet
              : s.drill.noCardsDue(filtered, sessionTotalCards)}
        </p>
        <RecallStats recall={recall} />
      </div>
    )
  }

  if (!prompt) {
    const moreDue = sessionDueCount - cardCount
    return (
      <div className="mx-auto flex w-full max-w-140 flex-col gap-3">
        {header}
        <p className="text-lg font-medium">{s.drill.sessionComplete}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {s.drill.tally(tally.correct, tally.incorrect, cardCount)}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={handleRestart} className={`w-fit ${buttonClass()}`}>
            {retryGameId ? s.drillRetry.restart : s.drill.shuffleAndRestart}
          </button>
          {moreDue > 0 && (
            // Plain <a>: a full reload is needed so the snapshotted session resets.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/drill" className={`text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}>
              {s.drill.moreDue(moreDue)}
            </a>
          )}
        </div>
        <RecallStats recall={recall} />
      </div>
    )
  }

  // Narrowed copy for the closures below.
  const activePrompt = prompt

  function attemptMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    if (answeredRef.current) return false
    // An engine "best move" can be an underpromotion, so ask instead of assuming a queen.
    if (!promotion) {
      if (pendingPromotion) return false
      if (legalDestinations(activePrompt.fen, from).some((m) => m.to === to && m.isPromotion)) {
        setPendingPromotion({ from, to })
        return true
      }
    }
    const chess = new Chess(activePrompt.fen)
    let move
    try {
      move = chess.move({ from, to, promotion: promotion ?? 'q' })
    } catch {
      return false
    }
    if (!move) return false
    setPendingPromotion(null)

    answeredRef.current = true
    if (activePrompt.correctMoves.includes(move.san)) {
      grade(move, 'correct')
    } else if (activePrompt.evalBefore && move.san !== activePrompt.mistake?.san) {
      checkAlternative(move, activePrompt.evalBefore)
    } else {
      grade(move, 'incorrect')
    }
    return true
  }

  async function checkAlternative(move: Move, evalBefore: NonNullable<DrillPrompt['evalBefore']>) {
    setChecking(true)
    setCommittedFen(move.after)
    let accepted = false
    try {
      engineRef.current ??= new StockfishEngine()
      const evalAfter =
        terminalEval(move.after) ??
        (await engineRef.current.evaluate(move.after, ALTERNATIVE_CHECK_MOVETIME_MS))
      // Any mate counts; a move that drops it can still rate "good" on the saturated win-% curve.
      accepted =
        activePrompt.sourceType === 'mate'
          ? keepsForcedMate(move.color === 'w', evalAfter)
          : isNearBestMove(move.color === 'w', evalBefore, evalAfter)
      const reply = evalAfter.bestMove
      if (accepted)
        setAlternativeLine(reply ? [move.san, reply.san, ...reply.bestLine] : [move.san])
    } catch {
      // Engine unavailable: fall back to engine-move-only grading.
    }
    setChecking(false)
    grade(move, accepted ? 'alternative' : 'incorrect')
  }

  function grade(move: Move, graded: 'correct' | 'alternative' | 'incorrect') {
    const result = graded !== 'incorrect' && hintLevel >= 2 ? 'helped' : graded
    const correct = result === 'correct' || result === 'alternative'
    setFeedback(result)
    setCommittedFen(move.after)
    setHangingReason(
      detectBlunderReason(move.before, move.after, move.color === 'w' ? 'white' : 'black'),
    )
    if (activePrompt.retry) return
    setTally((t) =>
      correct ? { ...t, correct: t.correct + 1 } : { ...t, incorrect: t.incorrect + 1 },
    )
    if (retryGameId) return
    const answer = {
      gameId: activePrompt.gameId,
      sourceType: activePrompt.sourceType,
      ply: activePrompt.ply,
      correct,
    }
    lastAnswerRef.current = { answer, saved: saveAnswer(answer) }
  }

  /** Resolves to null when the save failed (the answer is then in `unsaved`) or the card is
   *  gone; either way Undo has nothing to revert on the server. */
  function saveAnswer(answer: DrillAnswer): Promise<DrillUndo | null> {
    return submitDrillAnswer(answer.gameId, answer.sourceType, answer.ply, answer.correct).catch(
      (err) => {
        console.error(err)
        setUnsaved((u) => [...u, answer])
        return null
      },
    )
  }

  // Back to the unanswered card, with the SM-2 schedule as it was.
  async function handleUndo() {
    const last = lastAnswerRef.current
    if (!last || undoing) return
    setUndoing(true)
    setUndoError(null)
    const undo = await last.saved
    const { answer } = last
    if (undo) {
      const result = await undoDrillAnswer(answer.gameId, answer.sourceType, answer.ply, undo)
      if (!result.ok) {
        setUndoError(result.error)
        setUndoing(false)
        return
      }
    } else {
      // Never saved, so there's nothing to revert on the server.
      setUnsaved((u) => u.filter((a) => a !== answer))
    }
    lastAnswerRef.current = null
    answeredRef.current = false
    setTally((t) =>
      answer.correct ? { ...t, correct: t.correct - 1 } : { ...t, incorrect: t.incorrect - 1 },
    )
    setFeedback(null)
    setHangingReason(null)
    setCommittedFen(null)
    setAlternativeLine(null)
    setSelectedSquare(null)
    setUndoing(false)
  }

  function retryUnsaved() {
    const pending = unsaved
    setUnsaved([])
    for (const answer of pending) {
      const saved = saveAnswer(answer)
      // Undo must revert the retried save, not see the failed one.
      if (lastAnswerRef.current?.answer === answer) lastAnswerRef.current = { answer, saved }
    }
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

  function handleSquareClick({ square, piece }: { square: string; piece: unknown | null }) {
    if (feedback || checking) return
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

  const revealed = feedback === 'incorrect' || hintLevel >= 2 ? revealArrows(prompt) : []
  const arrows = feedback === 'incorrect' || hintLevel >= 3 ? revealed : []
  const hintOriginSquares = new Set(hintLevel >= 2 ? revealed.map((a) => a.startSquare) : [])
  const lastMove = committedFen ? moveBetween(prompt.fen, committedFen) : prompt.lastMove

  return (
    <div className={LAYOUT_CLASS}>
      <BoardCoordinates
        show={boardColors.showCoordinates}
        orientation={prompt.color}
        className={BOARD_CLASS}
      >
        <div ref={boardRef} className="relative w-full overflow-hidden rounded shadow-lg">
          <Chessboard
            options={{
              position: committedFen ?? prompt.fen,
              boardOrientation: prompt.color,
              allowDragging: !feedback && !checking,
              onPieceDrop: handleDrop,
              onSquareClick: handleSquareClick,
              squareRenderer: ({ square, children }) => (
                <LegalMoveSquare
                  isSelected={square === selectedSquare}
                  isLegalMove={legalMoveMap.has(square)}
                  isCapture={legalMoveMap.get(square) ?? false}
                  isHintOrigin={hintOriginSquares.has(square)}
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
              color={prompt.color}
              square={pendingPromotion.to}
              orientation={prompt.color}
              onChoose={(piece) => attemptMove(pendingPromotion.from, pendingPromotion.to, piece)}
            />
          )}
        </div>
      </BoardCoordinates>

      {/* Negative orders: phones show the verdict, then the card, above the rest. */}
      <div className={SIDEBAR_CLASS}>
        {header}
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {(retryGameId ? s.drillRetry.positionOf : s.drill.cardOf)(
              index + 1,
              sessionPrompts.length,
            )}
            {prompt.retry && ` · ${retryGameId ? s.drillRetry.again : s.drill.retryNote}`}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="bg-accent h-full rounded-full transition-[width]"
              style={{ width: `${((index + (feedback ? 1 : 0)) / sessionPrompts.length) * 100}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <PlayerAvatar username={prompt.opponentUsername} avatarUrl={prompt.opponentAvatarUrl} />
          {/* New tab: leaving the page would lose the snapshotted session. */}
          <a
            href={`/games/${prompt.gameId}?ply=${prompt.ply - 1}`}
            target="_blank"
            rel="noopener"
            className={`text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}
          >
            {prompt.gameLabel}
          </a>
        </div>
        {!feedback && <SideToMove color={prompt.color} className="max-md:-order-1" />}
        <div className="flex flex-col items-start gap-1.5 max-md:-order-1">
          <Tooltip
            className=""
            text={
              prompt.mistake
                ? s.analysisPanel.moveQualityTitles[prompt.mistake.tier]
                : {
                    deviation: s.drillFilters.deviationsTitle,
                    blunder: s.drillFilters.blundersTitle,
                    punish: s.drillFilters.punishesTitle,
                    mate: s.drillFilters.matesTitle,
                  }[prompt.sourceType]
            }
          >
            <Badge
              tone={prompt.mistake?.tier === 'mistake' ? 'amber' : KIND_TONE[prompt.sourceType]}
            >
              {prompt.mistake
                ? s.analysisPanel.moveQuality[prompt.mistake.tier]
                : s.drill.kinds[prompt.sourceType]}
            </Badge>
          </Tooltip>
          <p className="font-medium">
            {prompt.mistake
              ? s.drillRetry.played(formatSan(prompt.mistake.san))
              : prompt.sourceType === 'deviation'
                ? s.drill.findPreparedMove
                : prompt.sourceType === 'punish'
                  ? s.drill.findPunish
                  : prompt.sourceType === 'mate'
                    ? s.drill.findMate
                    : s.drill.findBestMove}
          </p>
        </div>

        {!feedback && (
          <PhoneActionBar>
            <button
              onClick={handleHint}
              disabled={hintLevel >= 3 || checking}
              className={`inline-flex w-fit items-center gap-1.5 max-md:justify-center ${buttonClass()}`}
            >
              <LightbulbIcon className="size-4 shrink-0" />
              {s.drill.hint}
            </button>
          </PhoneActionBar>
        )}

        {hintLevel >= 1 && (
          <p
            className={`text-sm text-zinc-600 dark:text-zinc-400 ${feedback ? 'max-md:-order-1' : 'max-md:-order-2'}`}
          >
            {s.drill.hintText(
              [...new Set(activePrompt.correctMoves.map((san) => hintPieceName(san)))].join(
                ` ${s.drill.or} `,
              ),
            )}
            {activePrompt.opponentMistake &&
              ` ${s.drill.theirMistake(lowerFirst(describeBlunderReason(activePrompt.opponentMistake)))}`}
          </p>
        )}

        {checking && (
          <p className="text-sm text-zinc-600 max-md:-order-2 dark:text-zinc-400">
            {s.drill.checkingMove}
          </p>
        )}

        {feedback && (
          <div className="flex flex-col gap-3 max-md:-order-2 max-md:gap-2">
            <p
              className={`text-sm ${feedback === 'incorrect' ? 'text-rose-600 dark:text-rose-400' : feedback === 'helped' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}
            >
              {feedback === 'correct'
                ? s.drill.correct
                : feedback === 'alternative'
                  ? s.drill.alsoGood(prompt.correctMoves.join(` ${s.drill.or} `))
                  : feedback === 'helped'
                    ? retryGameId
                      ? s.drillRetry.correctWithHelp
                      : s.drill.correctWithHelp
                    : s.drill.notQuite(prompt.correctMoves.join(` ${s.drill.or} `))}
            </p>
            {hangingReason && (
              <p className="text-sm text-amber-600 dark:text-amber-400">
                {describeBlunderReason(hangingReason)}
              </p>
            )}
            {feedback === 'incorrect' ? (
              <BetterMove prompt={prompt} />
            ) : (
              <WhyItWorks
                prompt={prompt}
                moves={
                  // Set for a non-engine move, including one played after the hint.
                  alternativeLine ??
                  (prompt.evalBefore?.bestMove
                    ? [prompt.evalBefore.bestMove.san, ...prompt.evalBefore.bestMove.bestLine]
                    : null)
                }
              />
            )}
            {/* Only once answered: a note on what went wrong can give the move away. */}
            {prompt.gameNote && (
              <div className="flex flex-col gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none">
                <SectionLabel>{s.drill.yourNote}</SectionLabel>
                <p className="max-h-24 overflow-y-auto text-sm whitespace-pre-wrap text-zinc-800 dark:text-zinc-200">
                  {prompt.gameNote}
                </p>
              </div>
            )}
            <PhoneActionBar>
              <button
                onClick={handleNext}
                disabled={undoing}
                className={`w-fit max-md:border-transparent max-md:bg-zinc-900 max-md:text-zinc-50 max-md:dark:bg-zinc-100 max-md:dark:text-zinc-900 ${buttonClass()}`}
              >
                {s.drill.next}
              </button>
              {!prompt.retry && !retryGameId && (
                <button
                  onClick={handleUndo}
                  disabled={undoing}
                  className={`w-fit ${buttonClass()}`}
                >
                  {s.drill.undo}
                </button>
              )}
            </PhoneActionBar>
            {undoError && <ErrorText className="text-sm max-md:-order-1">{undoError}</ErrorText>}
          </div>
        )}

        {unsaved.length > 0 && (
          <ErrorText className="text-sm max-md:-order-3">
            {s.drill.saveFailed(unsaved.length)}{' '}
            <button onClick={retryUnsaved} className="font-medium underline">
              {s.drill.retrySave}
            </button>
          </ErrorText>
        )}

        <div className="mt-2 flex flex-col gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <label className="flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400 pointer-coarse:py-2.5">
            <input
              type="checkbox"
              checked={autoAdvance}
              onChange={(e) => boardColors.setDrillAutoAdvance(e.target.checked)}
              className="accent-accent"
            />
            {retryGameId ? s.drillRetry.next : s.drill.autoAdvance}
          </label>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-zinc-600 dark:text-zinc-400 pointer-coarse:hidden">
            <span className="flex items-center gap-1">
              <kbd className={KBD_CLASS}>{s.drill.keySpace}</kbd>
              <kbd className={KBD_CLASS}>{s.drill.keyEnter}</kbd>
              {s.drill.next}
            </span>
            <span className="flex items-center gap-1">
              <kbd className={KBD_CLASS}>H</kbd>
              {s.drill.hint}
            </span>
            {!retryGameId && (
              <span className="flex items-center gap-1">
                <kbd className={KBD_CLASS}>U</kbd>
                {s.drill.undo}
              </span>
            )}
          </p>
        </div>
        <RecallStats recall={recall} />
      </div>
    </div>
  )
}

/** Nothing until a type has enough answers. */
function RecallStats({ recall }: { recall: DrillRecall[] }) {
  if (recall.length === 0) return null
  const s = getStrings()
  const labels: Record<DrillSourceType, string> = {
    deviation: s.drillFilters.deviations,
    blunder: s.drillFilters.blunders,
    punish: s.drillFilters.punishes,
    mate: s.drillFilters.mates,
  }
  return (
    <section className="flex flex-col gap-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
      <SectionLabel>
        <Tooltip text={s.drill.recallTooltip(RECALL_MIN_ANSWERS)}>
          {s.drill.recall(RECALL_DAYS)}
        </Tooltip>
      </SectionLabel>
      <dl className="flex flex-col gap-0.5 text-sm">
        {recall.map(({ sourceType, correct, total }) => (
          <div key={sourceType} className="flex justify-between gap-3">
            <dt className="text-zinc-600 dark:text-zinc-400">{labels[sourceType]}</dt>
            <dd className="tabular-nums">
              <span className="font-medium">{Math.round((correct / total) * 100)}%</span>{' '}
              <span className="text-zinc-600 dark:text-zinc-400">
                {s.drill.recallCount(correct, total)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** What the engine's move does, after a miss; deviation cards have no engine move to explain. */
function BetterMove({ prompt }: { prompt: DrillPrompt }) {
  const s = getStrings()
  const formatSan = useFormatSan()
  const bestMove = prompt.evalBefore?.bestMove
  if (!bestMove) return null
  // '' as the played move: a miss is never the engine's move, so this always describes it.
  const head = describeBetterMove(prompt.fen, '', { ...bestMove, bestLine: [] }, prompt.color, {
    formatSan,
  })
  if (!head) return null
  return (
    <div className="text-sm text-zinc-600 dark:text-zinc-400">
      {s.common.betterWas} {head}
      {bestMove.bestLine.length > 0 && (
        <PlanBoardButton
          title={`${s.common.betterWas} ${formatSan(bestMove.san)}`}
          description={head}
          fenBefore={prompt.fen}
          moves={[bestMove.san, ...bestMove.bestLine]}
          boardOrientation={prompt.color}
        />
      )}
    </div>
  )
}

/** The line after a right answer, so a lucky guess still shows why it works. */
function WhyItWorks({ prompt, moves }: { prompt: DrillPrompt; moves: string[] | null }) {
  const s = getStrings()
  const line = moves ? explainLine(prompt.fen, moves) : null
  // A lone move has nothing to explain beyond the feedback above.
  if (!line || line.plies.length < 2) return null
  const mateIn = line.plies.filter((p) => p.mine).length
  const heading =
    prompt.sourceType === 'mate' && line.mate ? s.puzzles.mateIn(mateIn) : s.drill.enginePlan
  return (
    <div className="flex flex-col gap-1 rounded-md border border-zinc-300 bg-white px-2 py-1.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none">
      <div className="text-sm text-zinc-600 dark:text-zinc-400">
        <SectionLabel className="inline">{heading}</SectionLabel>
        <PlanBoardButton
          title={heading}
          fenBefore={prompt.fen}
          moves={line.plies.map((p) => p.san)}
          boardOrientation={prompt.color}
        />
      </div>
      <ol className="flex flex-col gap-0.5 text-sm">
        {line.plies.map((ply, i) => (
          <li key={i} className="flex gap-1.5">
            <span className="shrink-0 text-zinc-500 tabular-nums">
              {ply.moveNumber}
              {ply.color === 'white' ? '.' : '…'}
            </span>
            <span
              className={
                ply.mine ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-600 dark:text-zinc-400'
              }
            >
              <span className={ply.mine ? 'font-semibold' : ''}>
                <PieceMoveLabel san={ply.san} />
              </span>{' '}
              — {ply.description}
              {ply.forced && ` (${ply.forced})`}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
