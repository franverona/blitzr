'use client'

import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Chessboard } from 'react-chessboard'
import type { PieceSymbol } from 'chess.js'
import { getForcingPrompts, getVisionGame, saveVisionRun } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { legalDestinations, moveBetween } from '@/lib/legalMoves'
import { buildPositions, START_FEN } from '@/lib/positions'
import { localizeSan, pieceName, type SanPiece } from '@/lib/san'
import { BOARD_ANIMATION_DURATION_MS, REVEAL_ARROW_COLOR } from '@/lib/theme'
import type {
  VisionAnswer,
  VisionMissedSquare,
  VisionMode,
  VisionRunInput,
  VisionSide,
  VisionTimeMode,
} from '@/lib/types'
import {
  VISION_MAX_MISSED_SQUARES,
  VISION_MODES,
  VISION_TIME_LIMITS_MS,
  VISION_TIME_MODES,
  answersFor,
  isGameMode,
  isSquareMode,
  matchesPrompt,
  movePrompt,
  parseSquareInput,
  piecePromptFen,
  randomAttackPrompt,
  randomColorSquare,
  randomPiecePrompt,
  randomSquare,
  resolveSide,
  shuffledAttackPieces,
  sidesFor,
  squareColor,
  visionScore,
  type AttackPrompt,
  type MovePrompt,
  type PiecePrompt,
  type SquareColor,
  type VisionGameLine,
  type VisionSetup,
} from '@/lib/vision'
import { forcingKey, type ForcingMove, type ForcingPrompt } from '@/lib/visionForcing'
import { visionCategoryKey, visionModeName } from '@/lib/visionStats'
import {
  MIN_WEAK_SQUARES,
  hasEnoughWeakSquares,
  randomWeakSquare,
  sideColors,
  type WeakSquares,
} from '@/lib/visionWeak'
import { BoardCoordinates } from './BoardCoordinates'
import { DRAG_STYLES, STATIC_BOARD_STYLE } from './boardTouch'
import { ViewFrom } from './ViewFrom'
import { Card } from './Card'
import { ErrorText } from './ErrorText'
import { LegalMoveSquare } from './LegalMoveSquare'
import { PhoneActionBar } from './PhoneActionBar'
import { PieceGlyph } from './PieceGlyph'
import { PromotionPicker, type PromotionPiece } from './PromotionPicker'
import { Segmented } from './Segmented'
import { Select } from './Select'
import { playMoveSound, useMoveSound, useSettings } from './SettingsProvider'
import { INPUT_CLASS, LINK_CLASS, TAP_AREA_CLASS, buttonClass } from './styles'
import { useKeepAwake } from './useKeepAwake'

type Color = 'white' | 'black'
type Phase = 'idle' | 'countdown' | 'running' | 'over'
type EndReason = 'time' | 'streak' | 'stopped'

type Prompt =
  | { kind: 'square'; square: string; orientation: Color }
  | { kind: 'piece'; piece: PiecePrompt; orientation: Color }
  | { kind: 'color'; square: string; orientation: Color }
  | { kind: 'attacks'; attack: AttackPrompt; orientation: Color }
  | { kind: 'forcing'; forcing: ForcingPrompt; orientation: Color }

interface GameState {
  line: VisionGameLine
  positions: string[]
  ply: number
}

/** Squares to color after an answer: the miss in rose, the right answer in green. */
interface Feedback {
  wrong: string[]
  answer: string[]
  /** Forcing mode: the wrong move, and why it was. */
  move?: { from: string; to: string; note: string }
}

const EMPTY_FEN = '8/8/8/8/8/8/8/8 w - - 0 1'
const RECENT_GAMES = 10
const COLOR_FEEDBACK: Feedback = { wrong: [], answer: [] }
/** Color mode's board while it's asking: a grid with both square colors alike. */
const BLANK_SQUARE_STYLE = {
  backgroundColor: '#a1a1aa',
  boxShadow: 'inset 0 0 0 0.5px rgb(0 0 0 / 0.25)',
}

export function VisionTrainer({
  initialBests,
  initialSetup,
  weakSquares,
}: {
  initialBests: Record<string, number>
  initialSetup: VisionSetup
  weakSquares: WeakSquares
}) {
  const s = getStrings()
  useKeepAwake()
  const t = s.vision
  const boardColors = useSettings()
  const boardId = useId()
  const boardRef = useRef<HTMLDivElement>(null)

  const [mode, setMode] = useState<VisionMode>(initialSetup.mode ?? 'squares')
  const [chosenAnswer, setChosenAnswer] = useState<VisionAnswer>(initialSetup.answer ?? 'click')
  const [chosenSide, setChosenSide] = useState<VisionSide>(initialSetup.side ?? 'white')
  const [timeMode, setTimeMode] = useState<VisionTimeMode>('time')
  const [timeLimitMs, setTimeLimitMs] = useState(VISION_TIME_LIMITS_MS[0])
  const [showCoords, setShowCoords] = useState(false)

  const [phase, setPhase] = useState<Phase>('idle')
  const [endReason, setEndReason] = useState<EndReason | null>(null)
  const [score, setScore] = useState(0)
  const [mistakes, setMistakes] = useState(0)
  const [remainingMs, setRemainingMs] = useState(VISION_TIME_LIMITS_MS[0])
  /** Seconds left before a time trial starts; 0 shows "Go!". */
  const [countdown, setCountdown] = useState(0)
  const [prompt, setPrompt] = useState<Prompt | null>(null)
  const [game, setGame] = useState<GameState | null>(null)
  const [loadingGame, setLoadingGame] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  /** Attacks mode: the current prompt's squares found so far; forcing mode: its moves' keys. */
  const [found, setFound] = useState<string[]>([])
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null)
  // A correct click on the empty board, briefly green; keyed so the same square twice restarts it.
  const [hitFlash, setHitFlash] = useState<{ square: string; key: number } | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(
    null,
  )
  const [bests, setBests] = useState(initialBests)
  const [newBest, setNewBest] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'failed'>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)

  // Read from timers, so kept in refs alongside their state.
  const hitsRef = useRef(0)
  const mistakesRef = useRef(0)
  const missedSquaresRef = useRef<VisionMissedSquare[]>([])
  const startedAtRef = useRef(0)
  // Set while a game loads after the clock has started; the load's time isn't counted.
  const pausedAtRef = useRef(0)
  const runIdRef = useRef(0)
  const attackPiecesRef = useRef<PieceSymbol[]>([])
  const forcingQueueRef = useRef<ForcingPrompt[]>([])
  const recentGameIdsRef = useRef<string[]>([])
  const timeoutsRef = useRef(new Set<ReturnType<typeof setTimeout>>())
  const lastRunRef = useRef<VisionRunInput | null>(null)

  // A choice the mode doesn't offer is kept, for the modes that do.
  const answers = answersFor(mode)
  const answerBy = answers.includes(chosenAnswer) ? chosenAnswer : answers[0]
  const sides = sidesFor(mode)
  const side = sides.includes(chosenSide) ? chosenSide : sides[0]

  const running = phase === 'running'
  const inRun = running || phase === 'countdown'
  const gameMode = isGameMode(mode)
  const colorMode = mode === 'color'
  const attacksMode = mode === 'attacks'
  const forcingMode = mode === 'forcing'
  const findsSet = attacksMode || forcingMode
  const tooFewWeak = mode === 'weak' && !hasEnoughWeakSquares(weakSquares[answerBy], side)
  // The board shows the answer and it's typed, so the board itself takes no input.
  const typing = answerBy === 'type'
  const userColor: Color = side === 'black' ? 'black' : 'white'

  function schedule(fn: () => void, ms: number) {
    const id = setTimeout(() => {
      timeoutsRef.current.delete(id)
      fn()
    }, ms)
    timeoutsRef.current.add(id)
  }

  function clearScheduled() {
    for (const id of timeoutsRef.current) clearTimeout(id)
    timeoutsRef.current.clear()
  }

  useEffect(() => () => clearScheduled(), [])

  useEffect(() => {
    if (!hitFlash) return
    const timer = setTimeout(() => setHitFlash(null), HIT_FLASH_MS)
    return () => clearTimeout(timer)
  }, [hitFlash])

  const fen = game ? game.positions[game.ply] : null
  const turnColor: Color | null = fen ? (fen.split(' ')[1] === 'b' ? 'black' : 'white') : null
  const gameOver = game !== null && game.ply >= game.line.movesSan.length
  // Typing names every move, both sides', so no move is the opponent's.
  const opponentToMove =
    gameMode && !typing && game !== null && !gameOver && turnColor !== userColor
  // Typing shows the move already played, to name where it went.
  const shownPly = game ? (typing && !gameOver ? game.ply + 1 : game.ply) : 0

  const movePromptNow: MovePrompt | null = useMemo(
    () =>
      game && !gameOver && (typing || turnColor === userColor)
        ? movePrompt(game.positions[game.ply], game.line.movesSan[game.ply])
        : null,
    [game, gameOver, typing, turnColor, userColor],
  )

  const boardFen = gameMode
    ? (game?.positions[shownPly] ?? START_FEN)
    : prompt?.kind === 'piece'
      ? piecePromptFen(typing ? { ...prompt.piece, from: prompt.piece.to } : prompt.piece)
      : prompt?.kind === 'attacks'
        ? prompt.attack.fen
        : prompt?.kind === 'forcing'
          ? prompt.forcing.fen
          : EMPTY_FEN
  useMoveSound(isSquareMode(mode) || findsSet ? EMPTY_FEN : boardFen)

  const orientation: Color = gameMode
    ? userColor
    : (prompt?.orientation ?? (side === 'black' ? 'black' : 'white'))

  const lastMove = useMemo(() => {
    if (!gameMode) {
      if (prompt?.kind === 'forcing') return prompt.forcing.lastMove
      return typing && prompt?.kind === 'piece'
        ? { from: prompt.piece.from, to: prompt.piece.to }
        : null
    }
    return game && shownPly > 0
      ? moveBetween(game.positions[shownPly - 1], game.positions[shownPly])
      : null
  }, [gameMode, typing, prompt, game, shownPly])

  const locked = !running || feedback !== null || loadingGame || opponentToMove
  const boardLocked = locked || typing || colorMode
  const blankBoard = colorMode && inRun && !feedback

  const legalMoveMap = useMemo(() => {
    if (!gameMode || !fen || !selectedSquare || boardLocked) return new Map<string, boolean>()
    return new Map(legalDestinations(fen, selectedSquare).map((m) => [m.to, m.isCapture]))
  }, [gameMode, fen, selectedSquare, boardLocked])

  function nextPrompt() {
    const color = resolveSide(side)
    if (mode === 'color') {
      setPrompt((last) => ({
        kind: 'color',
        square: randomColorSquare(last?.kind === 'color' ? last.square : null),
        orientation: color,
      }))
      return
    }
    if (mode === 'attacks') {
      if (attackPiecesRef.current.length === 0) attackPiecesRef.current = shuffledAttackPieces()
      const piece = attackPiecesRef.current.pop()!
      setFound([])
      setPrompt({
        kind: 'attacks',
        attack: randomAttackPrompt(piece, color),
        orientation: color,
      })
      return
    }
    if (mode === 'forcing') {
      const next = forcingQueueRef.current.pop()
      setFound([])
      if (next) setPrompt({ kind: 'forcing', forcing: next, orientation: next.color })
      else void loadForcing(runIdRef.current)
      return
    }
    if (mode === 'weak') {
      setPrompt((last) => ({
        kind: 'square',
        square: randomWeakSquare(
          weakSquares[answerBy][color],
          last?.kind === 'square' ? last.square : null,
        ),
        orientation: color,
      }))
      return
    }
    setPrompt(
      mode === 'squares'
        ? { kind: 'square', square: randomSquare(), orientation: color }
        : { kind: 'piece', piece: randomPiecePrompt(color), orientation: color },
    )
  }

  function loadGame(runId: number) {
    return loadPaused(
      runId,
      () => getVisionGame(mode, recentGameIdsRef.current),
      (line) => {
        if (line.gameId) {
          recentGameIdsRef.current = [line.gameId, ...recentGameIdsRef.current].slice(
            0,
            RECENT_GAMES,
          )
        }
        setGame({
          line,
          positions: buildPositions(line.initialFen, line.movesSan),
          ply: line.startPly,
        })
      },
    )
  }

  function loadForcing(runId: number) {
    return loadPaused(
      runId,
      () => getForcingPrompts(side, recentGameIdsRef.current),
      (prompts) => {
        if (prompts.length === 0) throw new Error('No positions')
        recentGameIdsRef.current = prompts.flatMap((p) => p.gameId ?? [])
        forcingQueueRef.current = prompts
        nextPrompt()
      },
    )
  }

  /** Loads with the clock stopped, or not started yet on a run's first load. */
  async function loadPaused<T>(
    runId: number,
    load: () => Promise<T>,
    onLoaded: (loaded: T) => void,
  ) {
    setLoadingGame(true)
    setSelectedSquare(null)
    if (startedAtRef.current !== 0) pausedAtRef.current = now()
    try {
      const loaded = await load()
      if (runId !== runIdRef.current) return
      onLoaded(loaded)
      if (startedAtRef.current === 0) startedAtRef.current = now()
    } catch (err) {
      console.error(err)
      if (runId === runIdRef.current) finish('stopped')
    } finally {
      if (runId === runIdRef.current) {
        if (pausedAtRef.current !== 0) startedAtRef.current += now() - pausedAtRef.current
        pausedAtRef.current = 0
        setLoadingGame(false)
      }
    }
  }

  /** Moves the game on; at its end, the next game takes over and the run goes on. */
  function advanceGame(runId: number) {
    if (runId !== runIdRef.current) return
    setSelectedSquare(null)
    setFeedback(null)
    const current = gameRef.current
    if (!current) return
    const nextPly = current.ply + 1
    if (nextPly >= current.line.movesSan.length) {
      setGame({ ...current, ply: nextPly })
      void loadGame(runId)
      return
    }
    setGame({ ...current, ply: nextPly })
  }

  // advanceGame runs from timers, after renders that may have replaced `game`.
  const gameRef = useRef<GameState | null>(null)
  useEffect(() => {
    gameRef.current = game
  }, [game])

  function start() {
    clearScheduled()
    // Start stays on a phone's screen while the settings are scrolled, which hides the board.
    boardRef.current?.scrollIntoView({ block: 'nearest' })
    runIdRef.current += 1
    hitsRef.current = 0
    mistakesRef.current = 0
    missedSquaresRef.current = []
    lastRunRef.current = null
    attackPiecesRef.current = []
    forcingQueueRef.current = []
    pausedAtRef.current = 0
    setScore(0)
    setMistakes(0)
    setRemainingMs(timeLimitMs)
    setFeedback(null)
    setSelectedSquare(null)
    setPendingPromotion(null)
    setEndReason(null)
    setNewBest(false)
    setSaveState('idle')
    setSaveError(null)
    setLoadingGame(false)
    setGame(null)
    setPrompt(null)
    setFound([])
    if (timeMode !== 'time') {
      launch()
      return
    }
    setPhase('countdown')
    setCountdown(COUNTDOWN_STEPS)
    for (let i = 1; i <= COUNTDOWN_STEPS; i++) {
      schedule(() => setCountdown(COUNTDOWN_STEPS - i), i * COUNTDOWN_STEP_MS)
    }
    schedule(launch, COUNTDOWN_STEPS * COUNTDOWN_STEP_MS + GO_SHOWN_MS)
  }

  function launch() {
    // These start the clock once the first game or positions have loaded.
    startedAtRef.current = gameMode || forcingMode ? 0 : now()
    setPhase('running')
    if (gameMode) void loadGame(runIdRef.current)
    else nextPrompt()
  }

  function cancelCountdown() {
    clearScheduled()
    runIdRef.current += 1
    setPhase('idle')
  }

  function finish(reason: EndReason) {
    clearScheduled()
    runIdRef.current += 1
    setPhase('over')
    setEndReason(reason)
    setLoadingGame(false)
    setSelectedSquare(null)
    setPendingPromotion(null)
    // A run cut short isn't comparable: a trial ends on time, a streak on a miss.
    if (reason === 'stopped') return
    // The first game never loaded, so nothing was played.
    if (startedAtRef.current === 0) return
    const run: VisionRunInput = {
      mode,
      answer: answerBy,
      side,
      timeMode,
      score: visionScore(mode, timeMode, hitsRef.current, mistakesRef.current),
      mistakes: mistakesRef.current,
      // A finished time trial lasted its limit, which is how stats tell lengths apart.
      durationMs: timeMode === 'time' ? timeLimitMs : Math.round(now() - startedAtRef.current),
      missedSquares: missedSquaresRef.current.slice(0, VISION_MAX_MISSED_SQUARES),
    }
    lastRunRef.current = run
    const key = visionCategoryKey(mode, answerBy, timeMode, timeLimitMs)
    const previousBest = bests[key]
    if (run.score > 0 && (previousBest === undefined || run.score > previousBest)) {
      setNewBest(true)
      setBests({ ...bests, [key]: run.score })
    }
    save(run)
  }

  function save(run: VisionRunInput) {
    setSaveState('idle')
    saveVisionRun(run).then(
      (result) => {
        if (!result.ok) {
          setSaveState('failed')
          setSaveError(result.error)
        }
      },
      (err) => {
        console.error(err)
        setSaveState('failed')
        setSaveError(t.saveFailed)
      },
    )
  }

  const onTimeUp = useEffectEvent(() => finish('time'))

  useEffect(() => {
    if (phase !== 'running' || timeMode !== 'time') return
    const interval = setInterval(() => {
      if (startedAtRef.current === 0) return
      const left = timeLimitMs - ((pausedAtRef.current || now()) - startedAtRef.current)
      setRemainingMs(Math.max(0, left))
      if (left <= 0) {
        clearInterval(interval)
        onTimeUp()
      }
    }, TIMER_TICK_MS)
    return () => clearInterval(interval)
  }, [phase, timeMode, timeLimitMs])

  const onOpponentMove = useEffectEvent(() => advanceGame(runIdRef.current))

  useEffect(() => {
    if (!running || !opponentToMove || feedback || loadingGame) return
    const timer = setTimeout(onOpponentMove, OPPONENT_REPLY_DELAY_MS)
    return () => clearTimeout(timer)
  }, [running, opponentToMove, feedback, loadingGame, game])

  function answer(
    correct: boolean,
    shown: Feedback,
    missedSquare: VisionMissedSquare | null = null,
  ) {
    const runId = runIdRef.current
    if (correct) {
      hitsRef.current += 1
      setScore(visionScore(mode, timeMode, hitsRef.current, mistakesRef.current))
      if (gameMode) advanceGame(runId)
      else if (findsSet) {
        // The whole set stays up for a moment: nothing else says it's complete.
        setFeedback(shown)
        schedule(() => {
          setFeedback(null)
          nextPrompt()
        }, ATTACKS_DONE_SHOWN_MS)
      } else nextPrompt()
      return
    }
    mistakesRef.current += 1
    if (missedSquare) missedSquaresRef.current.push(missedSquare)
    setMistakes(mistakesRef.current)
    setScore(visionScore(mode, timeMode, hitsRef.current, mistakesRef.current))
    setFeedback(shown)
    if (timeMode === 'streak') {
      finish('streak')
      return
    }
    schedule(
      () => {
        if (runId !== runIdRef.current) return
        if (gameMode) advanceGame(runId)
        else {
          setFeedback(null)
          nextPrompt()
        }
      },
      attacksMode
        ? MISSED_ATTACKS_SHOWN_MS
        : forcingMode
          ? MISSED_FORCING_SHOWN_MS
          : gameMode || colorMode
            ? MISSED_MOVE_SHOWN_MS
            : MISSED_SQUARE_SHOWN_MS,
    )
  }

  function submitColor(color: SquareColor) {
    if (locked || prompt?.kind !== 'color') return
    const { square, orientation: seenFrom } = prompt
    const correct = color === squareColor(square)
    setHitFlash(correct ? (f) => ({ square, key: (f?.key ?? 0) + 1 }) : null)
    answer(correct, COLOR_FEEDBACK, { square, color: seenFrom })
  }

  function clickAttacked(square: string) {
    if (prompt?.kind !== 'attacks') return
    const { from, squares } = prompt.attack
    if (square === from || found.includes(square)) return
    if (boardColors.moveSounds) playMoveSound('move-self')
    if (!squares.includes(square)) {
      answer(false, { wrong: [square], answer: squares })
      return
    }
    const next = [...found, square]
    setFound(next)
    if (next.length === squares.length) answer(true, { wrong: [], answer: squares })
  }

  function showTheRest() {
    if (locked) return
    if (prompt?.kind === 'attacks') answer(false, { wrong: [], answer: prompt.attack.squares })
    else if (prompt?.kind === 'forcing') {
      setSelectedSquare(null)
      answer(false, { wrong: [], answer: [] })
    }
  }

  function attemptForcingMove(from: string, to: string) {
    if (prompt?.kind !== 'forcing') return
    setSelectedSquare(null)
    const { fen: position, moves } = prompt.forcing
    const key = forcingKey(from, to)
    if (found.includes(key)) return
    if (boardColors.moveSounds) playMoveSound('move-self')
    if (!moves.some((m) => forcingKey(m.from, m.to) === key)) {
      const legal = legalDestinations(position, from).some((m) => m.to === to)
      const label = `${from} → ${to}`
      const note = legal ? t.forcingQuiet(label) : t.forcingIllegal(label)
      answer(false, { wrong: [to], answer: [], move: { from, to, note } })
      return
    }
    setHitFlash((f) => ({ square: to, key: (f?.key ?? 0) + 1 }))
    const next = [...found, key]
    setFound(next)
    if (next.length === moves.length) answer(true, { wrong: [], answer: [] })
  }

  /** Typing: the square named for the square, piece or move shown. */
  function submitSquare(typed: string) {
    if (locked) return
    const asked = gameMode
      ? movePromptNow?.to
      : prompt?.kind === 'piece'
        ? prompt.piece.to
        : prompt?.kind === 'square'
          ? prompt.square
          : null
    if (!asked) return
    const color = gameMode ? userColor : (prompt?.orientation ?? userColor)
    const correct = typed === asked
    setHitFlash(correct ? (f) => ({ square: asked, key: (f?.key ?? 0) + 1 }) : null)
    answer(correct, { wrong: [typed], answer: [asked] }, { square: asked, color })
  }

  function attemptGameMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    if (boardLocked || !movePromptNow || !fen || from === to) return false
    if (!promotion) {
      if (pendingPromotion) return false
      if (legalDestinations(fen, from).some((m) => m.to === to && m.isPromotion)) {
        setSelectedSquare(null)
        setPendingPromotion({ from, to })
        return true
      }
    }
    setPendingPromotion(null)
    setSelectedSquare(null)
    const correct = matchesPrompt(movePromptNow, from, to, promotion)
    answer(correct, { wrong: [from, to], answer: [movePromptNow.from, movePromptNow.to] })
    return correct
  }

  function attemptPieceMove(from: string, to: string): boolean {
    if (boardLocked || prompt?.kind !== 'piece' || from !== prompt.piece.from || from === to)
      return false
    setSelectedSquare(null)
    const correct = to === prompt.piece.to
    setHitFlash(correct ? (f) => ({ square: to, key: (f?.key ?? 0) + 1 }) : null)
    answer(
      correct,
      { wrong: [to], answer: [prompt.piece.from, prompt.piece.to] },
      { square: prompt.piece.to, color: prompt.orientation },
    )
    return correct
  }

  function handleDrop({
    sourceSquare,
    targetSquare,
  }: {
    sourceSquare: string
    targetSquare: string | null
  }): boolean {
    if (!targetSquare) return false
    return gameMode
      ? attemptGameMove(sourceSquare, targetSquare)
      : attemptPieceMove(sourceSquare, targetSquare)
  }

  function handleSquareClick({ square, piece }: { square: string; piece: unknown | null }) {
    if (boardLocked || pendingPromotion) return
    if (prompt?.kind === 'square') {
      if (boardColors.moveSounds) playMoveSound('move-self')
      const correct = square === prompt.square
      setHitFlash(correct ? (f) => ({ square, key: (f?.key ?? 0) + 1 }) : null)
      answer(
        correct,
        { wrong: [square], answer: [prompt.square] },
        { square: prompt.square, color: prompt.orientation },
      )
      return
    }
    if (prompt?.kind === 'attacks') {
      clickAttacked(square)
      return
    }
    if (prompt?.kind === 'forcing') {
      // No legal-move dots: they would give the captures away.
      if (pieceColorAt(prompt.forcing.fen, square) === prompt.forcing.color) {
        setSelectedSquare(square === selectedSquare ? null : square)
      } else if (selectedSquare) attemptForcingMove(selectedSquare, square)
      return
    }
    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null)
        return
      }
      if (gameMode && piece && pieceColorAt(fen, square) === userColor) {
        setSelectedSquare(square)
        return
      }
      if (gameMode) attemptGameMove(selectedSquare, square)
      else attemptPieceMove(selectedSquare, square)
      return
    }
    if (!piece) return
    const origin = prompt?.kind === 'piece' ? prompt.piece.from : null
    if (gameMode ? pieceColorAt(fen, square) === userColor : square === origin) {
      setSelectedSquare(square)
    }
  }

  function choosePromotion(promotion: PromotionPiece) {
    if (!pendingPromotion) return
    attemptGameMove(pendingPromotion.from, pendingPromotion.to, promotion)
  }

  function changeMode(next: VisionMode) {
    setMode(next)
    resetToIdle()
  }

  function changeAnswer(next: VisionAnswer) {
    setChosenAnswer(next)
    resetToIdle()
  }

  function resetToIdle() {
    setPhase('idle')
    setGame(null)
    setPrompt(null)
    setFeedback(null)
    setFound([])
  }

  const attackedFrom = prompt?.kind === 'attacks' ? prompt.attack.from : null
  const markedOrigin = typing
    ? running && prompt?.kind === 'square' && !feedback
      ? prompt.square
      : null
    : running && movePromptNow?.disambiguated && !feedback
      ? movePromptNow.from
      : null
  const best = bests[visionCategoryKey(mode, answerBy, timeMode, timeLimitMs)]
  const arrows = prompt?.kind === 'forcing' ? forcingArrows(prompt.forcing, found, feedback) : []
  const neverDrags = isSquareMode(mode) || findsSet || colorMode || typing
  const marksSquares = !gameMode || typing
  const seconds = Math.ceil(remainingMs / 1000)

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-center">
      {/* lg+: 3.5rem ≈ chrome around the board (padding, coordinates). */}
      <div className="flex w-full max-w-160 shrink-0 flex-col gap-3 lg:max-w-[min(52rem,calc(100dvh-3.5rem))] xl:max-w-[min(56rem,calc(100dvh-3.5rem))] 2xl:max-w-[min(60rem,calc(100dvh-3.5rem))]">
        {/* Coordinates would give a typed answer away. */}
        <BoardCoordinates
          show={colorMode || (showCoords && !typing)}
          orientation={orientation}
          className="w-full"
        >
          <div
            ref={boardRef}
            className={`relative w-full overflow-hidden rounded shadow-lg ${gameMode || typing || colorMode ? '' : 'cursor-pointer'}`}
          >
            <Chessboard
              options={{
                id: boardId,
                position: boardFen,
                boardOrientation: orientation,
                allowDragging: !neverDrags && !boardLocked && !pendingPromotion,
                canDragPiece: ({ square }) =>
                  gameMode
                    ? pieceColorAt(fen, square ?? '') === userColor
                    : square === (prompt?.kind === 'piece' ? prompt.piece.from : null),
                onPieceDrop: handleDrop,
                onSquareClick: handleSquareClick,
                arrows,
                // Each of these prompts is an unrelated position.
                animationDurationInMs: findsSet ? 0 : BOARD_ANIMATION_DURATION_MS,
                squareRenderer: ({ square, children }) => (
                  <LegalMoveSquare
                    isSelected={square === selectedSquare}
                    isLegalMove={legalMoveMap.has(square)}
                    isCapture={legalMoveMap.get(square) ?? false}
                    isWrongMove={feedback?.wrong.includes(square)}
                    isAnswer={
                      feedback?.answer.includes(square) ||
                      found.includes(square) ||
                      square === hitFlash?.square
                    }
                    isHintOrigin={square === markedOrigin || square === attackedFrom}
                    isLastMove={square === lastMove?.from || square === lastMove?.to}
                  >
                    {children}
                    {marksSquares && square === hitFlash?.square && (
                      <SquareMark key={hitFlash.key} correct />
                    )}
                    {found.includes(square) && <SquareMark correct />}
                    {marksSquares && feedback?.wrong.includes(square) && (
                      <SquareMark correct={false} />
                    )}
                    {/* A ring, not a tint: the square's own color is the answer. */}
                    {colorMode &&
                      feedback &&
                      prompt?.kind === 'color' &&
                      square === prompt.square && (
                        <span className="pointer-events-none absolute inset-0 ring-6 ring-rose-600 ring-inset" />
                      )}
                  </LegalMoveSquare>
                ),
                darkSquareStyle: blankBoard
                  ? BLANK_SQUARE_STYLE
                  : { backgroundColor: boardColors.dark },
                lightSquareStyle: blankBoard
                  ? BLANK_SQUARE_STYLE
                  : { backgroundColor: boardColors.light },
                pieces: boardColors.pieces,
                showNotation: false,
                ...(neverDrags ? { boardStyle: STATIC_BOARD_STYLE } : DRAG_STYLES),
              }}
            />
            {phase === 'countdown' && (
              <div
                role="status"
                aria-live="assertive"
                className="absolute inset-0 z-10 flex items-center justify-center bg-zinc-950/40"
              >
                <span
                  key={countdown}
                  className="animate-pop-in text-8xl font-bold text-white tabular-nums drop-shadow-lg motion-reduce:animate-none"
                >
                  {countdown > 0 ? countdown : t.go}
                </span>
              </div>
            )}
            {pendingPromotion && (
              <PromotionPicker
                color={userColor}
                square={pendingPromotion.to}
                orientation={orientation}
                onChoose={choosePromotion}
              />
            )}
          </div>
        </BoardCoordinates>
      </div>

      {/* lg+: scrolls on its own, so a long reveal doesn't scroll the board away; 3rem = main's padding. */}
      <div className="flex w-full flex-col gap-4 lg:max-h-[calc(100dvh-3rem)] lg:max-w-xs lg:flex-1 lg:overflow-y-auto xl:max-w-sm">
        <div className={`flex flex-col gap-1 ${inRun ? 'max-md:hidden' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-base font-semibold">{t.title}</h1>
            {!inRun && (
              <Link href="/vision/stats" className={`text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}>
                {t.statsLink}
              </Link>
            )}
          </div>
          {!inRun && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.intro}</p>}
        </div>

        {/* Settings only between runs, so a run's sidebar is just the prompt. */}
        {!inRun && (
          <>
            <fieldset className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-medium">{t.modeLabel}</span>
                <Select
                  value={mode}
                  onChange={(e) => changeMode(e.target.value as VisionMode)}
                  className={`${INPUT_CLASS} w-full`}
                >
                  {VISION_MODES.map((m) => (
                    <option key={m} value={m}>
                      {visionModeName(m, chosenAnswer)}
                    </option>
                  ))}
                </Select>
                <span className="text-zinc-600 dark:text-zinc-400">
                  {(typing ? { ...t.modeHelp, ...t.typeModeHelp } : t.modeHelp)[mode]}
                </span>
              </label>
              {answers.length > 1 && (
                <Segmented
                  label={t.answerLabel}
                  options={answers.map((id) => ({ id, label: t.answers[id] }))}
                  selected={answerBy}
                  onSelect={changeAnswer}
                  help={t.answerHelp[answerBy]}
                />
              )}
              {sides.length > 1 && (
                <Segmented
                  label={t.sideLabel}
                  options={sides.map((id) => ({ id, label: t.sides[id] }))}
                  selected={side}
                  onSelect={(id) => {
                    setChosenSide(id)
                    if (phase === 'over') setPhase('idle')
                  }}
                />
              )}
              <Segmented
                label={t.timeModeLabel}
                options={VISION_TIME_MODES.map((id) => ({ id, label: t.timeModes[id] }))}
                selected={timeMode}
                onSelect={(id) => {
                  setTimeMode(id)
                  if (phase === 'over') setPhase('idle')
                }}
                help={
                  colorMode && timeMode === 'time'
                    ? `${t.timeModeHelp.time} ${t.colorTimeHelp}`
                    : t.timeModeHelp[timeMode]
                }
              />
              {timeMode === 'time' && (
                <Segmented
                  label={t.timeLimitLabel}
                  options={VISION_TIME_LIMITS_MS.map((ms) => ({
                    id: String(ms),
                    label: t.timeLimit(ms),
                  }))}
                  selected={String(timeLimitMs)}
                  onSelect={(id) => {
                    setTimeLimitMs(Number(id))
                    if (phase === 'over') setPhase('idle')
                  }}
                />
              )}
            </fieldset>

            {mode === 'weak' && (
              <div className="flex flex-col gap-1 text-sm text-zinc-600 dark:text-zinc-400">
                {tooFewWeak ? (
                  <p>{t.weakTooFew(MIN_WEAK_SQUARES)}</p>
                ) : (
                  sideColors(side).map((color) => (
                    <p key={color}>
                      {t.weakList(t.viewFrom(color))}{' '}
                      <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        {weakSquares[answerBy][color].map((w) => w.square).join(', ')}
                      </span>
                    </p>
                  ))
                )}
              </div>
            )}

            {!typing && !colorMode && (
              <label className="flex items-center gap-2 text-sm pointer-coarse:py-2.5">
                <input
                  type="checkbox"
                  checked={showCoords}
                  onChange={(e) => setShowCoords(e.target.checked)}
                />
                {t.showCoordinates}
              </label>
            )}
          </>
        )}

        {inRun && (
          <Card className="gap-3">
            {phase === 'countdown' ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.getReady}</p>
            ) : (
              <PromptView
                mode={mode}
                typing={typing}
                prompt={prompt}
                movePrompt={movePromptNow}
                loading={loadingGame}
                opponentToMove={opponentToMove}
                missed={feedback !== null}
                found={found}
                note={feedback?.move?.note}
              />
            )}
            {colorMode && running && (
              <ColorButtons
                locked={locked}
                reveal={feedback && prompt?.kind === 'color' ? squareColor(prompt.square) : null}
                onSubmit={submitColor}
              />
            )}
            {findsSet && running && (
              // aria-disabled, not disabled, so it keeps keyboard focus between prompts.
              <button
                type="button"
                aria-disabled={locked}
                onClick={showTheRest}
                className={`${buttonClass()} self-start aria-disabled:opacity-40`}
              >
                {t.showTheRest}
              </button>
            )}
            {typing && running && <SquareInput readOnly={locked} onSubmit={submitSquare} />}
            {gameMode && game && !loadingGame && (
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                {game.line.gameId ? t.fromYourGames : t.generatedGame}
              </p>
            )}
            <RunCounters
              timeMode={timeMode}
              score={score}
              mistakes={mistakes}
              seconds={seconds}
              remainingMs={remainingMs}
              timeLimitMs={timeLimitMs}
            />
          </Card>
        )}

        {phase === 'over' && endReason && (
          <Card className="max-md:-order-1">
            <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
              {endReason === 'time' ? t.timeUp : endReason === 'streak' ? t.streakOver : t.stopped}
            </p>
            {endReason === 'stopped' && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stoppedNotSaved}</p>
            )}
            <p className="text-3xl font-semibold tabular-nums">{score}</p>
            {timeMode === 'time' && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {t.mistakes}: {mistakes}
              </p>
            )}
            {endReason === 'streak' && feedback && prompt?.kind === 'forcing' && (
              <ForcingResult
                moves={prompt.forcing.moves}
                found={found}
                missed
                note={feedback.move?.note}
              />
            )}
            {endReason === 'streak' && feedback && prompt?.kind !== 'forcing' && (
              <p className="text-sm text-zinc-700 dark:text-zinc-300">
                {prompt?.kind === 'color'
                  ? t.squareColorIs(prompt.square, squareColor(prompt.square))
                  : prompt?.kind === 'attacks'
                    ? t.attacksWere([...prompt.attack.squares].sort())
                    : t.correctWas(answerLabel(mode, typing, prompt, movePromptNow))}
              </p>
            )}
            {newBest ? (
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                {t.newBest}
              </p>
            ) : (
              best !== undefined && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.best(best)}</p>
              )
            )}
            {saveState === 'failed' && (
              <ErrorText>
                {saveError ?? t.saveFailed}{' '}
                <button
                  onClick={() => lastRunRef.current && save(lastRunRef.current)}
                  className="font-medium underline"
                >
                  {t.retrySave}
                </button>
              </ErrorText>
            )}
          </Card>
        )}

        {phase === 'idle' && best !== undefined && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.best(best)}</p>
        )}

        {inRun ? (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => (running ? finish('stopped') : cancelCountdown())}
              className={buttonClass()}
            >
              {t.stop}
            </button>
          </div>
        ) : (
          <PhoneActionBar>
            <button
              onClick={start}
              disabled={tooFewWeak}
              className={buttonClass({ variant: 'primary' })}
            >
              {phase === 'over' ? t.playAgain : t.start}
            </button>
          </PhoneActionBar>
        )}
      </div>
    </div>
  )
}

// Only called from handlers and timers.
const now = () => performance.now()

const TIMER_TICK_MS = 100
const COUNTDOWN_STEPS = 3
const COUNTDOWN_STEP_MS = 500
const GO_SHOWN_MS = 500
const OPPONENT_REPLY_DELAY_MS = 250
const MISSED_SQUARE_SHOWN_MS = 600
const HIT_FLASH_MS = 300
const MISSED_MOVE_SHOWN_MS = 900
/** Long enough to compare a whole set, and that skipping a long one saves nothing. */
const MISSED_ATTACKS_SHOWN_MS = 2000
/** Adds arrows to follow and a line to read. */
const MISSED_FORCING_SHOWN_MS = 3500
const ATTACKS_DONE_SHOWN_MS = 300

function pieceColorAt(fen: string | null, square: string): Color | null {
  if (!fen || !/^[a-h][1-8]$/.test(square)) return null
  const rows = fen.split(' ')[0].split('/')
  const row = rows[8 - Number(square[1])]
  let file = 0
  for (const ch of row) {
    if (/\d/.test(ch)) file += Number(ch)
    else {
      if (file === 'abcdefgh'.indexOf(square[0])) return ch === ch.toUpperCase() ? 'white' : 'black'
      file += 1
    }
  }
  return null
}

function moveLabel(prompt: MovePrompt): string {
  const san = localizeSan(prompt.san)
  return prompt.enPassant ? `${san} ${getStrings().vision.enPassant}` : san
}

function answerLabel(
  mode: VisionMode,
  typing: boolean,
  prompt: Prompt | null,
  move: MovePrompt | null,
): string {
  if (isGameMode(mode)) return move ? (typing ? move.to : moveLabel(move)) : ''
  if (prompt?.kind === 'square') return prompt.square
  if (prompt?.kind === 'piece') return prompt.piece.to
  return ''
}

/** "Ng1 → ?" in the locale's letters; a pawn has none. */
function fromLabel(piece: PieceSymbol, from: string): string {
  return `${localizeSan(`${piece === 'p' ? '' : piece.toUpperCase()}${from}`)} → ?`
}

function NamePrompt({ piece, color, from }: { piece: PieceSymbol; color: Color; from: string }) {
  const t = getStrings().vision
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
        {t.whereDidItGo}
      </span>
      <span className="inline-flex items-center gap-2 text-3xl font-semibold whitespace-nowrap tabular-nums">
        <PieceGlyph
          piece={piece.toUpperCase() as SanPiece | 'P'}
          color={color}
          className="size-10 shrink-0"
        />
        {fromLabel(piece, from)}
      </span>
    </div>
  )
}

function PromptView({
  mode,
  typing,
  prompt,
  movePrompt,
  loading,
  opponentToMove,
  missed,
  found,
  note,
}: {
  mode: VisionMode
  typing: boolean
  prompt: Prompt | null
  movePrompt: MovePrompt | null
  loading: boolean
  opponentToMove: boolean
  missed: boolean
  found: readonly string[]
  /** Forcing mode: why the move tried was a miss. */
  note?: string
}) {
  const t = getStrings().vision
  if (isGameMode(mode)) {
    if (loading) return <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.loadingGame}</p>
    if (opponentToMove || !movePrompt) {
      return <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.opponentMoving}</p>
    }
    if (typing) {
      return <NamePrompt piece={movePrompt.piece} color={movePrompt.color} from={movePrompt.from} />
    }
    const glyph = movePrompt.piece.toUpperCase() as SanPiece | 'P'
    return (
      <div className="flex flex-col gap-1">
        <span className="text-xs tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
          {t.playTheMove}
        </span>
        <span className="inline-flex items-center gap-2 text-4xl font-semibold tabular-nums">
          <PieceGlyph piece={glyph} color={movePrompt.color} className="size-10 shrink-0" />
          {moveLabel(movePrompt)}
        </span>
      </div>
    )
  }
  if (mode === 'forcing' && loading) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{getStrings().symbols.loading}</p>
    )
  }
  if (!prompt) return null
  if (prompt.kind === 'color') {
    return (
      <div className="flex flex-col gap-1" aria-live="polite" aria-atomic>
        <span className="text-xs tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
          {t.lightOrDark}
        </span>
        <span className="text-5xl font-semibold whitespace-nowrap tabular-nums">
          {missed ? t.squareColorIs(prompt.square, squareColor(prompt.square)) : prompt.square}
        </span>
      </div>
    )
  }
  if (typing && prompt.kind === 'square') {
    return (
      <div className="flex flex-col gap-1">
        <ViewFrom color={prompt.orientation} />
        <span className="text-xs tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
          {t.nameTheSquare}
        </span>
      </div>
    )
  }
  if (typing && prompt.kind === 'piece') {
    return (
      <div className="flex flex-col gap-1">
        <ViewFrom color={prompt.orientation} />
        <NamePrompt
          piece={prompt.piece.piece}
          color={prompt.piece.color}
          from={prompt.piece.from}
        />
      </div>
    )
  }
  if (prompt.kind === 'square') {
    return (
      <div className="flex flex-col gap-1">
        <ViewFrom color={prompt.orientation} />
        <span className="text-xs tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
          {t.findSquare}
        </span>
        <span className="text-5xl font-semibold tabular-nums">{prompt.square}</span>
      </div>
    )
  }
  if (prompt.kind === 'attacks') {
    const { piece, color } = prompt.attack
    return (
      <div className="flex flex-col gap-1">
        <ViewFrom color={prompt.orientation} />
        <span className="text-xs tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
          {t.modes.attacks}
        </span>
        <span className="inline-flex items-center gap-2 text-3xl font-semibold">
          <PieceGlyph
            piece={piece.toUpperCase() as SanPiece | 'P'}
            color={color}
            className="size-10 shrink-0"
          />
          {pieceName(piece)}
        </span>
      </div>
    )
  }
  if (prompt.kind === 'forcing') {
    const { moves, gameId } = prompt.forcing
    return (
      <div className="flex flex-col gap-1">
        <ViewFrom color={prompt.orientation} />
        <span className="text-base font-semibold">{t.findForcing}</span>
        <ForcingResult moves={moves} found={found} missed={missed} note={note} />
        {!gameId && <p className="text-xs text-zinc-600 dark:text-zinc-400">{t.generatedGame}</p>}
      </div>
    )
  }
  const { piece } = prompt
  return (
    <div className="flex flex-col gap-1">
      <ViewFrom color={prompt.orientation} />
      <span className="text-xs tracking-wide text-zinc-600 uppercase dark:text-zinc-400">
        {t.moveThePiece}
      </span>
      <span className="inline-flex items-center gap-2 text-3xl font-semibold">
        <PieceGlyph
          piece={piece.piece.toUpperCase() as SanPiece | 'P'}
          color={piece.color}
          className="size-10 shrink-0"
        />
        {t.moveTo(pieceName(piece.piece), piece.to)}
      </span>
    </div>
  )
}

const FOUND_ARROW_COLOR = 'rgba(5, 150, 105, 0.9)'
const WRONG_ARROW_COLOR = 'rgba(225, 29, 72, 0.9)'

/** Arrows, not tinted squares: two pieces can capture on the same one. */
function forcingArrows(
  { moves }: ForcingPrompt,
  found: readonly string[],
  feedback: Feedback | null,
): { startSquare: string; endSquare: string; color: string }[] {
  const arrows = moves.flatMap(({ from, to }) => {
    const isFound = found.includes(forcingKey(from, to))
    if (!isFound && !feedback) return []
    const color = isFound ? FOUND_ARROW_COLOR : REVEAL_ARROW_COLOR
    return [{ startSquare: from, endSquare: to, color }]
  })
  if (feedback?.move) {
    const { from, to } = feedback.move
    arrows.push({ startSquare: from, endSquare: to, color: WRONG_ARROW_COLOR })
  }
  return arrows
}

/** The moves found so far and, once missed, what was left. */
function ForcingResult({
  moves,
  found,
  missed,
  note,
}: {
  moves: readonly ForcingMove[]
  found: readonly string[]
  missed: boolean
  note?: string
}) {
  const t = getStrings().vision
  const list = (shown: readonly ForcingMove[]) => shown.map((m) => localizeSan(m.san)).join(', ')
  const isFound = (m: ForcingMove) => found.includes(forcingKey(m.from, m.to))
  const left = missed ? moves.filter((m) => !isFound(m)) : []
  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300"
    >
      {note && <p className="text-rose-700 dark:text-rose-400">{note}</p>}
      {left.length > 0 && (
        <p className="font-medium text-amber-700 dark:text-amber-400">
          {t.forcingMissed(list(left))}
        </p>
      )}
      {found.length > 0 ? (
        <p>
          {t.forcingFound(
            list(found.flatMap((k) => moves.find((m) => forcingKey(m.from, m.to) === k) ?? [])),
          )}
        </p>
      ) : (
        !missed && <p>{t.forcingStart}</p>
      )}
    </div>
  )
}

const SQUARE_COLORS: readonly SquareColor[] = ['light', 'dark']

function ColorButtons({
  locked,
  reveal,
  onSubmit,
}: {
  locked: boolean
  /** The right answer, after a miss. */
  reveal: SquareColor | null
  onSubmit: (color: SquareColor) => void
}) {
  const t = getStrings().vision
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if ((e.target as HTMLElement | null)?.closest('input, textarea, select, dialog')) return
    const color = SQUARE_COLORS.find((c) => t.squareColorKeys[c] === e.key.toUpperCase())
    if (color) onSubmit(color)
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  return (
    <div role="group" aria-label={t.lightOrDark} className="grid grid-cols-2 gap-2">
      {SQUARE_COLORS.map((color) => (
        // aria-disabled, not disabled: a disabled button would drop keyboard focus on every miss.
        <button
          key={color}
          type="button"
          aria-disabled={locked}
          aria-keyshortcuts={t.squareColorKeys[color]}
          onClick={() => onSubmit(color)}
          className={`flex h-16 touch-manipulation items-center justify-center gap-2 rounded-lg border text-lg font-semibold ${
            reveal === color
              ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-700'
              : 'border-zinc-300 bg-white hover:bg-zinc-100 aria-disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700'
          }`}
        >
          {t.squareColors[color]}
          <kbd
            aria-hidden
            className="rounded border border-zinc-300 px-1.5 font-sans text-xs font-normal text-zinc-600 dark:border-zinc-600 dark:text-zinc-300 pointer-coarse:hidden"
          >
            {t.squareColorKeys[color]}
          </kbd>
        </button>
      ))}
    </div>
  )
}

/** Sends a square as soon as two characters name one, then clears for the next. */
function SquareInput({
  readOnly,
  onSubmit,
}: {
  readOnly: boolean
  onSubmit: (square: string) => void
}) {
  const t = getStrings().vision
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  // A click elsewhere (the inert board, the sidebar) takes focus; typing brings it back.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const input = inputRef.current
      if (!input || e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return
      const active = document.activeElement
      if (active === input || active?.closest('input, textarea, select, dialog')) return
      input.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  return (
    <input
      ref={inputRef}
      type="text"
      autoFocus
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      maxLength={2}
      aria-label={t.squareInputLabel}
      readOnly={readOnly}
      value={value}
      onChange={(e) => {
        const next = e.target.value
        const square = parseSquareInput(next)
        if (square) {
          setValue('')
          onSubmit(square)
        } else {
          // Two characters that aren't a square: start over rather than make it deleted.
          setValue(next.length >= 2 ? '' : next)
        }
      }}
      className="my-1 h-20 w-full rounded-xl border-2 border-zinc-300 bg-zinc-50 px-4 text-center indent-[0.3em] font-mono text-5xl font-semibold tracking-[0.3em] text-zinc-900 lowercase caret-emerald-600 shadow-inner transition-colors outline-none read-only:border-zinc-200 read-only:text-zinc-500 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:caret-emerald-400 dark:read-only:border-zinc-800 dark:read-only:text-zinc-400 dark:focus:border-emerald-400 dark:focus:bg-zinc-950 dark:focus:ring-emerald-400/20"
    />
  )
}

const LOW_TIME_SECONDS = 5

/** 23 -> "0:23". */
function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function RunCounters({
  timeMode,
  score,
  mistakes,
  seconds,
  remainingMs,
  timeLimitMs,
}: {
  timeMode: VisionTimeMode
  score: number
  mistakes: number
  seconds: number
  remainingMs: number
  timeLimitMs: number
}) {
  const t = getStrings().vision
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-3 text-sm">
        <span className="flex flex-col">
          <span className="text-zinc-600 dark:text-zinc-400">
            {timeMode === 'time' ? t.score : t.timeModes.streak}
          </span>
          <span className="text-2xl font-semibold tabular-nums">{score}</span>
        </span>
        {timeMode === 'time' && (
          <span className="flex flex-col items-end">
            <span className="text-zinc-600 tabular-nums dark:text-zinc-400">
              {t.mistakes}: {mistakes}
            </span>
            <span
              role="timer"
              aria-label={t.timeLeft}
              className={`text-3xl font-semibold tabular-nums ${
                seconds <= LOW_TIME_SECONDS ? 'text-rose-600 dark:text-rose-400' : ''
              }`}
            >
              {formatCountdown(seconds)}
            </span>
          </span>
        )}
      </div>
      {timeMode === 'time' && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-zinc-900 transition-[width] duration-100 ease-linear dark:bg-zinc-200"
            style={{ width: `${(remainingMs / timeLimitMs) * 100}%` }}
          />
        </div>
      )}
    </div>
  )
}

function SquareMark({ correct }: { correct: boolean }) {
  return (
    <span
      className={`animate-pop-in pointer-events-none absolute top-[6%] right-[6%] flex aspect-square w-[30%] items-center justify-center rounded-full text-white shadow ${correct ? 'bg-emerald-600' : 'bg-rose-600'}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-[65%] w-[65%]"
        aria-hidden
      >
        {correct ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M7 7l10 10M17 7L7 17" />}
      </svg>
    </span>
  )
}
