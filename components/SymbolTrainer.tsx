'use client'

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { Chessboard } from 'react-chessboard'
import { getSymbolQuestions, saveSymbolRun } from '@/app/actions'
import { describeEval, evalSymbol, formatEval } from '@/lib/analysis'
import { getStrings } from '@/lib/i18n/strings'
import {
  SYMBOL_FORMATS,
  SYMBOL_MAX_ANSWERS,
  SYMBOL_MODES,
  SYMBOL_POINTS,
  SYMBOL_SET_SIZES,
  SYMBOL_STREAK_BATCH,
  gradeSymbolAnswer,
  symbolOf,
  type SymbolAnswer,
  type SymbolGrade,
  type SymbolQuestion,
} from '@/lib/symbols'
import { describeMaterial, materialNote } from '@/lib/symbolMaterial'
import { describeRunnerUpGap } from '@/lib/symbolRunnerUp'
import { symbolCategoryKey } from '@/lib/symbolStats'
import {
  BOARD_ANIMATION_DURATION_MS,
  JUDGED_MOVE_ARROW_COLOR,
  REVEAL_ARROW_COLOR,
} from '@/lib/theme'
import type {
  PositionEval,
  SymbolAnswerRecord,
  SymbolFormat,
  SymbolMode,
  SymbolRunInput,
} from '@/lib/types'
import { BoardCoordinates } from './BoardCoordinates'
import { STATIC_BOARD_STYLE } from './boardTouch'
import { Card } from './Card'
import { ErrorText } from './ErrorText'
import { PhoneActionBar } from './PhoneActionBar'
import { PieceMoveLabel } from './PieceMoveLabel'
import { Segmented } from './Segmented'
import { Select } from './Select'
import { useSettings } from './SettingsProvider'
import { SideToMove } from './SideToMove'
import { Spinner } from './Spinner'
import { INPUT_CLASS, LINK_CLASS, TAP_AREA_CLASS, buttonClass } from './styles'
import { useKeepAwake } from './useKeepAwake'

type Phase = 'idle' | 'loading' | 'running' | 'over'
type EndReason = 'finished' | 'streak' | 'exhausted' | 'stopped'

// A streak tops up its queue when this few questions are left.
const STREAK_REFILL_AT = 3
// Keys of recent questions, so back-to-back runs don't repeat positions.
const RECENT_KEYS = 200
const GRADE_CLASS: Record<SymbolGrade, string> = {
  exact: 'text-emerald-700 dark:text-emerald-400',
  close: 'text-amber-700 dark:text-amber-400',
  miss: 'text-rose-700 dark:text-rose-400',
}

const toEval = (score: Pick<PositionEval, 'cp' | 'mate'>): PositionEval => ({
  ...score,
  bestMove: null,
})

/** `game` limits the questions to that one game; such runs aren't saved. */
export function SymbolTrainer({
  initialBests,
  game,
}: {
  initialBests: Record<string, number>
  game?: { id: string; label: string }
}) {
  const s = getStrings()
  useKeepAwake()
  const t = s.symbols
  const boardColors = useSettings()
  const boardId = useId()
  const boardRef = useRef<HTMLDivElement>(null)

  const [mode, setMode] = useState<SymbolMode>('rate')
  const [format, setFormat] = useState<SymbolFormat>('set')
  const [setSize, setSetSize] = useState(SYMBOL_SET_SIZES[0])

  const [phase, setPhase] = useState<Phase>('idle')
  const [endReason, setEndReason] = useState<EndReason | null>(null)
  const [queue, setQueue] = useState<SymbolQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [guess, setGuess] = useState<SymbolAnswer | null>(null)
  const [score, setScore] = useState(0)
  const [answered, setAnswered] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [bests, setBests] = useState(initialBests)
  const [newBest, setNewBest] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Next was pressed at the end of a streak's queue while a refill was on its way.
  const [waiting, setWaiting] = useState(false)

  const runIdRef = useRef(0)
  const recentKeysRef = useRef<string[]>([])
  const refillingRef = useRef(false)
  const lastRunRef = useRef<SymbolRunInput | null>(null)
  const waitingRef = useRef(false)
  // A refill lands with the totals of when it was asked for, so it reads them here.
  const totalsRef = useRef({ score: 0, answered: 0, correct: 0 })
  const answersRef = useRef<SymbolAnswerRecord[]>([])

  const question = queue[index] ?? null
  const grade = question && guess ? gradeSymbolAnswer(mode, question.answer, guess) : null
  const running = phase === 'running'
  // One game may have fewer positions than the set: it's capped to what the game offers.
  const runSize = game ? queue.length : setSize
  const total = format === 'set' ? runSize : null
  const categoryKey = symbolCategoryKey(mode, format, format === 'set' ? setSize : null)
  const best = game ? undefined : bests[categoryKey]

  function excludeKeys(extra: SymbolQuestion[] = []): string[] {
    return [...recentKeysRef.current, ...extra.map((q) => q.key)]
  }

  async function start() {
    const runId = ++runIdRef.current
    // Start stays on a phone's screen while the settings are scrolled, which hides the board.
    boardRef.current?.scrollIntoView({ block: 'nearest' })
    setPhase('loading')
    setEndReason(null)
    setLoadError(null)
    setSaveError(null)
    setNewBest(false)
    setQueue([])
    setIndex(0)
    setGuess(null)
    setScore(0)
    setAnswered(0)
    setCorrect(0)
    setWaiting(false)
    waitingRef.current = false
    totalsRef.current = { score: 0, answered: 0, correct: 0 }
    answersRef.current = []
    try {
      const count = format === 'set' ? setSize : SYMBOL_STREAK_BATCH
      const needed = format === 'set' ? setSize : 1
      // Quizzing one game asks for its positions whether or not they came up lately.
      let questions = await getSymbolQuestions(mode, count, game ? [] : excludeKeys(), game?.id)
      if (runId !== runIdRef.current) return
      // A small pool runs dry on recent questions alone: repeat them rather than refuse.
      if (!game && questions.length < needed && recentKeysRef.current.length > 0) {
        recentKeysRef.current = []
        questions = await getSymbolQuestions(mode, count, [])
        if (runId !== runIdRef.current) return
      }
      if (questions.length === 0 || (!game && format === 'set' && questions.length < setSize)) {
        setLoadError(
          questions.length === 0
            ? game
              ? t.gameNoQuestions
              : t.noQuestions
            : t.notEnough(questions.length),
        )
        setPhase('idle')
        return
      }
      setQueue(questions)
      setPhase('running')
    } catch (err) {
      console.error(err)
      if (runId !== runIdRef.current) return
      setLoadError(t.loadFailed)
      setPhase('idle')
    }
  }

  async function refill(current: SymbolQuestion[]) {
    if (refillingRef.current) return
    refillingRef.current = true
    const runId = runIdRef.current
    let added = 0
    try {
      const more = await getSymbolQuestions(mode, SYMBOL_STREAK_BATCH, excludeKeys(current))
      if (runId === runIdRef.current && more.length > 0) {
        added = more.length
        setQueue((q) => [...q, ...more])
      }
    } catch (err) {
      console.error(err)
    } finally {
      refillingRef.current = false
    }
    if (runId !== runIdRef.current || !waitingRef.current) return
    waitingRef.current = false
    setWaiting(false)
    if (added > 0) {
      setIndex(current.length)
      setGuess(null)
    } else {
      finish('exhausted', totalsRef.current)
    }
  }

  function answer(choice: SymbolAnswer) {
    if (!running || !question || guess) return
    const result = gradeSymbolAnswer(mode, question.answer, choice)
    setGuess(choice)
    if (answersRef.current.length < SYMBOL_MAX_ANSWERS) {
      answersRef.current = [...answersRef.current, { asked: question.answer, given: choice }]
    }
    const nextScore = score + SYMBOL_POINTS[result]
    const nextAnswered = answered + 1
    const nextCorrect = correct + (result === 'exact' ? 1 : 0)
    setScore(nextScore)
    setAnswered(nextAnswered)
    setCorrect(nextCorrect)
    recentKeysRef.current = [...recentKeysRef.current, question.key].slice(-RECENT_KEYS)
    const totals = { score: nextScore, answered: nextAnswered, correct: nextCorrect }
    totalsRef.current = totals
    if (format === 'streak' && result === 'miss') finish('streak', totals)
    else if (format === 'set' && nextAnswered === runSize) finish('finished', totals)
  }

  function next() {
    if (!running || !guess) return
    const nextIndex = index + 1
    if (nextIndex >= queue.length) {
      // A streak that has used every position available ends there, still saved.
      if (!refillingRef.current) finish('exhausted', { score, answered, correct })
      else {
        waitingRef.current = true
        setWaiting(true)
      }
      return
    }
    setIndex(nextIndex)
    setGuess(null)
    if (format === 'streak' && queue.length - nextIndex <= STREAK_REFILL_AT) void refill(queue)
  }

  function finish(reason: EndReason, totals: { score: number; answered: number; correct: number }) {
    runIdRef.current += 1
    waitingRef.current = false
    setWaiting(false)
    setPhase('over')
    setEndReason(reason)
    // A capped set would break a saved set's size, and replaying one game would inflate bests.
    if (reason === 'stopped' || totals.answered === 0 || game) return
    const run: SymbolRunInput = {
      mode,
      format,
      setSize: format === 'set' ? setSize : null,
      ...totals,
      answers: answersRef.current,
    }
    lastRunRef.current = run
    if (run.score > 0 && (best === undefined || run.score > best)) {
      setNewBest(true)
      setBests({ ...bests, [categoryKey]: run.score })
    }
    save(run)
  }

  function save(run: SymbolRunInput) {
    setSaveError(null)
    saveSymbolRun(run).then(
      (result) => {
        if (!result.ok) setSaveError(result.error)
      },
      (err) => {
        console.error(err)
        setSaveError(t.saveFailed)
      },
    )
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('input, textarea, select, dialog')) return
    if (!question || event.metaKey || event.ctrlKey || event.altKey) return
    if ((event.key === 'Enter' || event.key === 'ArrowRight') && guess && running) {
      event.preventDefault()
      next()
      return
    }
    const n = Number(event.key)
    if (Number.isInteger(n) && n >= 1 && n <= question.choices.length) {
      answer(question.choices[n - 1])
    }
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  function changeSettings(apply: () => void) {
    apply()
    if (phase === 'over') setPhase('idle')
    setQueue([])
    setGuess(null)
    setLoadError(null)
  }

  const revealed = !!guess && !!question
  const arrows: { startSquare: string; endSquare: string; color: string }[] = []
  if (question?.move) {
    arrows.push({
      startSquare: question.move.from,
      endSquare: question.move.to,
      color: JUDGED_MOVE_ARROW_COLOR,
    })
  }
  const bestMove = question?.bestMove
  // Arrows are keyed by their squares, so the engine's move can't repeat the played one.
  if (
    revealed &&
    bestMove &&
    !(bestMove.from === question.move?.from && bestMove.to === question.move?.to)
  ) {
    arrows.push({ startSquare: bestMove.from, endSquare: bestMove.to, color: REVEAL_ARROW_COLOR })
  }
  const fen = question?.fen ?? '8/8/8/8/8/8/8/8 w - - 0 1'
  const sideToMove = fen.split(' ')[1] === 'b' ? 'black' : 'white'
  const orientation = question?.orientation ?? 'white'
  const inRun = phase === 'loading' || running

  return (
    <div className="flex flex-col gap-4 max-md:gap-2 lg:flex-row lg:items-start lg:justify-center">
      {/* lg+: 3.5rem ≈ chrome around the board (padding, coordinates). */}
      <div className="flex w-full max-w-160 shrink-0 flex-col gap-3 lg:max-w-[min(52rem,calc(100dvh-3.5rem))] xl:max-w-[min(56rem,calc(100dvh-3.5rem))] 2xl:max-w-[min(60rem,calc(100dvh-3.5rem))]">
        <BoardCoordinates
          show={boardColors.showCoordinates}
          orientation={orientation}
          className="w-full"
        >
          <div ref={boardRef} className="relative w-full overflow-hidden rounded shadow-lg">
            <Chessboard
              options={{
                id: boardId,
                position: fen,
                boardOrientation: orientation,
                allowDragging: false,
                arrows,
                animationDurationInMs: BOARD_ANIMATION_DURATION_MS,
                darkSquareStyle: { backgroundColor: boardColors.dark },
                lightSquareStyle: { backgroundColor: boardColors.light },
                pieces: boardColors.pieces,
                showNotation: false,
                boardStyle: STATIC_BOARD_STYLE,
              }}
            />
          </div>
        </BoardCoordinates>
      </div>

      {/* lg+: scrolls on its own, so a long reveal doesn't scroll the board away; 3rem = main's padding. */}
      <div className="flex w-full flex-col gap-4 lg:max-h-[calc(100dvh-3rem)] lg:max-w-xs lg:flex-1 lg:overflow-y-auto xl:max-w-sm">
        {/* Hidden in a phone's run: every answer has to fit on screen under the board. */}
        <div className={`flex flex-col gap-1 ${inRun ? 'max-md:hidden' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-base font-semibold">{game ? t.gameTitle : t.title}</h1>
            {!inRun && !game && (
              <Link href="/symbols/stats" className={`text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}>
                {t.statsLink}
              </Link>
            )}
          </div>
          {game ? (
            <>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.gameIntro(game.label)}</p>
              {!inRun && (
                <p className="flex flex-wrap gap-x-3 text-sm">
                  <Link href={`/games/${encodeURIComponent(game.id)}`} className={LINK_CLASS}>
                    {t.backToGame}
                  </Link>
                  <Link href="/symbols" className={LINK_CLASS}>
                    {t.allGames}
                  </Link>
                </p>
              )}
            </>
          ) : (
            !inRun && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.intro}</p>
          )}
        </div>

        {phase === 'loading' && (
          <p className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
            <Spinner /> {t.loading}
          </p>
        )}

        {phase === 'over' && endReason && (
          <Card className="max-md:-order-1">
            <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
              {
                {
                  finished: t.finished,
                  streak: t.streakOver,
                  exhausted: t.exhausted,
                  stopped: t.stopped,
                }[endReason]
              }
            </p>
            {endReason === 'stopped' && !game && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.stoppedNotSaved}</p>
            )}
            {game && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.gameNotSaved}</p>}
            <p className="text-3xl font-semibold tabular-nums">{score}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {t.correct(correct, answered)}
            </p>
            {newBest ? (
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                {t.newBest}
              </p>
            ) : (
              best !== undefined && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.best(best)}</p>
              )
            )}
            {saveError && (
              <ErrorText>
                {saveError}{' '}
                <button
                  onClick={() => lastRunRef.current && save(lastRunRef.current)}
                  className="font-medium underline"
                >
                  {t.retrySave}
                </button>
              </ErrorText>
            )}
            {/* Up here, since the last question and the settings below can push the sidebar past the fold. */}
            <PhoneActionBar>
              <button onClick={start} className={buttonClass({ variant: 'primary' })}>
                {t.playAgain}
              </button>
            </PhoneActionBar>
          </Card>
        )}

        {/* Once a run is over, its last answered question stays up with its reveal. */}
        {question && (running || revealed) && (
          <Card className="gap-3 max-md:flex-row max-md:flex-wrap max-md:items-center max-md:gap-x-2 max-md:gap-y-1.5 max-md:p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-600 max-md:grow max-md:text-xs dark:text-zinc-400">
              <span>{t.question(index + 1, total)}</span>
              <span className="tabular-nums">
                {t.score}: {score}
              </span>
            </div>
            <SideToMove
              color={sideToMove}
              className="max-md:-order-1 max-md:gap-1.5 max-md:text-xs"
            />
            <p className="text-sm font-medium">{t.prompts[mode]}</p>
            {question.move && (
              <p className="text-lg font-semibold">
                <PieceMoveLabel san={question.move.san} />
              </p>
            )}
            <div
              className={`flex flex-col gap-1 max-md:w-full ${revealed ? '' : 'max-md:grid max-md:grid-cols-3'}`}
            >
              {question.choices.map((choice) => {
                const isAnswer = revealed && choice === question.answer
                const isWrongGuess = revealed && choice === guess && choice !== question.answer
                return (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => answer(choice)}
                    disabled={revealed}
                    className={`flex items-center gap-2 rounded-md border px-2 py-1 text-left text-sm leading-tight max-md:min-h-10 max-md:gap-1 max-md:px-1.5 ${revealed ? '' : 'max-md:text-xs'} ${
                      isAnswer
                        ? 'border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-900/30'
                        : isWrongGuess
                          ? 'border-rose-600 bg-rose-50 dark:border-rose-500 dark:bg-rose-900/30'
                          : 'border-zinc-300 bg-white hover:bg-zinc-100 disabled:hover:bg-white disabled:max-md:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:disabled:hover:bg-zinc-900'
                    }`}
                  >
                    {symbolOf(choice) && (
                      <span className="w-7 shrink-0 text-center font-bold max-md:w-5 max-md:text-sm">
                        {symbolOf(choice)}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">{t.choices[choice]}</span>
                  </button>
                )
              })}
            </div>
            {revealed && grade && (
              <Reveal
                question={question}
                grade={grade}
                onNext={running ? next : undefined}
                waiting={waiting}
              />
            )}
            {running && !revealed && (
              <p className="hidden text-xs text-zinc-500 lg:block">
                {t.keyboardHint(question.choices.length)}
              </p>
            )}
          </Card>
        )}

        {!inRun && (
          <fieldset className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t.modeLabel}</span>
              <Select
                value={mode}
                onChange={(e) => {
                  const next = e.target.value as SymbolMode
                  changeSettings(() => setMode(next))
                }}
                className={`${INPUT_CLASS} w-full`}
              >
                {SYMBOL_MODES.map((id) => (
                  <option key={id} value={id}>
                    {t.modes[id]}
                  </option>
                ))}
              </Select>
              <span className="text-zinc-600 dark:text-zinc-400">
                {t.modeHelp[mode]} {t.scoringHelp[mode]}
              </span>
            </label>
            {/* One game is too few positions for a streak. */}
            {!game && (
              <Segmented
                label={t.formatLabel}
                options={SYMBOL_FORMATS.map((id) => ({ id, label: t.formats[id] }))}
                selected={format}
                onSelect={(id) => changeSettings(() => setFormat(id))}
                help={t.formatHelp[format]}
              />
            )}
            {format === 'set' && (
              <Segmented
                label={t.setSizeLabel}
                options={SYMBOL_SET_SIZES.map((n) => ({ id: String(n), label: t.setSize(n) }))}
                selected={String(setSize)}
                onSelect={(id) => changeSettings(() => setSetSize(Number(id)))}
              />
            )}
          </fieldset>
        )}

        {phase === 'idle' && best !== undefined && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.best(best)}</p>
        )}
        {loadError && (
          <ErrorText>
            {loadError}{' '}
            {loadError === t.noQuestions && (
              <Link href="/games" className="font-medium underline">
                {t.analyzeGames}
              </Link>
            )}
          </ErrorText>
        )}

        {inRun ? (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => finish('stopped', { score, answered, correct })}
              className={buttonClass()}
            >
              {t.stop}
            </button>
          </div>
        ) : (
          phase === 'idle' && (
            <PhoneActionBar>
              <button onClick={start} className={buttonClass({ variant: 'primary' })}>
                {t.start}
              </button>
            </PhoneActionBar>
          )
        )}
      </div>
    </div>
  )
}

/** After an answer: the grade, the right symbol and what it means, the evals and the engine's move. */
/** `onNext` is left out once the run is over. */
function Reveal({
  question,
  grade,
  onNext,
  waiting,
}: {
  question: SymbolQuestion
  grade: SymbolGrade
  onNext?: () => void
  waiting: boolean
}) {
  const s = getStrings()
  const t = s.symbols
  const before = toEval(question.evalBefore)
  // A side answer has no symbol of its own: show the position's, to link the two.
  const side = symbolOf(question.answer) === null
  const symbol = symbolOf(question.answer) ?? evalSymbol(before)
  const meaning = [...s.annotations.moves, ...s.annotations.positions].find((entry) =>
    entry.symbol.split(' / ').includes(symbol),
  )
  const runnerUpGap = describeRunnerUpGap(question)
  const note = materialNote(question.fen, question.evalBefore, question.bestMove?.san)
  const gradeText = <p className={`font-semibold ${GRADE_CLASS[grade]}`}>{t.grades[grade]}</p>
  return (
    <div className="flex flex-col gap-1.5 border-t border-zinc-200 pt-3 text-sm max-md:w-full max-md:pt-2 dark:border-zinc-800">
      {/* Next sits beside the grade, so it's in view however long the card gets. */}
      {onNext ? (
        <PhoneActionBar className="items-center justify-between">
          {gradeText}
          <button
            onClick={onNext}
            disabled={waiting}
            className={`flex items-center gap-1.5 max-md:justify-center ${buttonClass({ variant: 'primary', size: 'sm' })}`}
          >
            {waiting && <Spinner />}
            {t.next}
          </button>
        </PhoneActionBar>
      ) : (
        gradeText
      )}
      <p>
        {t.answerWas} {!side && <span className="font-bold">{symbol}</span>}{' '}
        {t.choices[question.answer]}
      </p>
      {side && (
        <p>
          {t.symbolIs} <span className="font-bold">{symbol}</span> {t.choices[evalSymbol(before)]}
        </p>
      )}
      {meaning && <p className="text-xs text-zinc-600 dark:text-zinc-400">{meaning.body}</p>}
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        {question.evalAfter
          ? t.evalChange(
              `${evalSymbol(before)} ${formatEval(before)}`,
              `${evalSymbol(question.evalAfter)} ${formatEval(toEval(question.evalAfter))}`,
            )
          : `${t.evalIs(formatEval(before))} · ${describeEval(before)}`}
      </p>
      {runnerUpGap && <p className="text-xs text-zinc-600 dark:text-zinc-400">{runnerUpGap}</p>}
      {!question.move && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {describeMaterial(question.fen)}.{note && ` ${t.materialNotes[note]}`}
        </p>
      )}
      {question.bestMove && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {t.engineBest} <PieceMoveLabel san={question.bestMove.san} />
        </p>
      )}
      <Link
        href={`/games/${question.gameId}?ply=${question.ply}`}
        target="_blank"
        className={`text-xs ${LINK_CLASS}`}
      >
        {t.openGame}
      </Link>
    </div>
  )
}
