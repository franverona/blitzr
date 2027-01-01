'use client'

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { saveGameAnalysis } from '@/app/actions'
import { explainBlunder } from '@/lib/blunderLoss'
import { getStrings } from '@/lib/i18n/strings'
import { findRetryPlies } from '@/lib/drill'
import { buildGameStory, type TurningPoint } from '@/lib/gameStory'
import type { GamePhase } from '@/lib/material'
import { MOVE_QUALITY_TIERS, summarizeMoveQuality } from '@/lib/moveQuality'
import { buildPositions } from '@/lib/positions'
import { moveNumberOfPly, plyLabel } from '@/lib/san'
import { ANALYSIS_STRENGTHS, type AnalysisStrength, analyzeGame } from '@/lib/stockfish/analyze'
import type { GameAnalysis, MyColor, MyResult } from '@/lib/types'
import { useBoardContext } from './BoardContext'
import type { BadMoveTier } from './MoveQualityBadge'
import { EvalGraph, type EvalGraphMarkerTone } from './EvalGraph'
import { Badge } from './Badge'
import { FocusRow } from './FocusRow'
import { FlagIcon, TargetIcon } from './NavIcons'
import { RESULT_TONES } from './ResultBadge'
import { scrollWithin } from './scrollWithin'
import { PieceMoveLabel, useFormatSan } from './PieceMoveLabel'
import {
  accuracyTone,
  buttonClass,
  chipClass,
  LINK_CLASS,
  TAP_AREA_CLASS,
  TONE_TEXT_CLASS,
} from './styles'
import { TableShell } from './TableShell'

interface AnalysisContextValue {
  analysis: GameAnalysis | null
  progress: { done: number; total: number } | null
  error: string | null
  handleAnalyze: (strength: AnalysisStrength) => void
  movesSan: string[]
  myColor: MyColor
  /** FEN before each ply. */
  positions: string[]
}

const AnalysisContext = createContext<AnalysisContextValue | null>(null)

export function useAnalysisContext(): AnalysisContextValue {
  const ctx = useContext(AnalysisContext)
  if (!ctx) throw new Error('Must be used within <GameAnalysisProvider>')
  return ctx
}

export function GameAnalysisProvider({
  gameId,
  initialFen,
  movesSan,
  myColor,
  initialAnalysis,
  children,
}: {
  gameId: string
  initialFen: string
  movesSan: string[]
  myColor: MyColor
  initialAnalysis: GameAnalysis | null
  children: React.ReactNode
}) {
  const [analysis, setAnalysis] = useState(initialAnalysis)
  // "Analyze all" can save this game while it's open; the revalidated page brings it as a new prop.
  const [prevInitialAnalysis, setPrevInitialAnalysis] = useState(initialAnalysis)
  if (initialAnalysis?.analyzedAt !== prevInitialAnalysis?.analyzedAt) {
    setPrevInitialAnalysis(initialAnalysis)
    if (initialAnalysis) setAnalysis(initialAnalysis)
  }
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const positions = useMemo(() => buildPositions(initialFen, movesSan), [initialFen, movesSan])

  async function handleAnalyze(strength: AnalysisStrength) {
    setError(null)
    setProgress({ done: 0, total: movesSan.length + 1 })
    try {
      const movetimeMs = ANALYSIS_STRENGTHS[strength]
      const evals = await analyzeGame(
        initialFen,
        movesSan,
        (done, total) => setProgress({ done, total }),
        movetimeMs,
      )
      setAnalysis({ gameId, evals, analyzedAt: new Date().toISOString(), movetimeMs })
      const result = await saveGameAnalysis(gameId, evals, movetimeMs)
      if (!result.ok) setError(result.error)
    } catch (err) {
      // The engine's messages are English-only.
      console.error(err)
      setError(getStrings().analysisPanel.analysisFailed)
    } finally {
      setProgress(null)
    }
  }

  return (
    <AnalysisContext.Provider
      value={{ analysis, progress, error, handleAnalyze, movesSan, myColor, positions }}
    >
      {children}
    </AnalysisContext.Provider>
  )
}

/** The strength picker defaults to the saved analysis's strength, else the
 *  Settings value; changing it here doesn't change the setting. */
/** Inline " · Accuracy 87" for the game header; toggles the move-quality panel. */
export function MoveQualityLink() {
  const { analysis, movesSan, myColor, positions } = useAnalysisContext()
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const s = getStrings()
  if (!analysis) return null

  const summary = summarizeMoveQuality(analysis.evals, movesSan, positions[0])
  const mine = myColor === 'white' ? summary.white : summary.black

  return (
    <>
      {' · '}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        title={s.analysisPanel.moveQualityLink}
        className={`cursor-pointer ${LINK_CLASS}`}
      >
        {s.analysisPanel.accuracy}{' '}
        <span
          className={`font-semibold tabular-nums ${mine.accuracy === null ? '' : TONE_TEXT_CLASS[accuracyTone(mine.accuracy)]}`}
        >
          {mine.accuracy ?? '—'}
        </span>
      </button>
      <MoveQualityPanel id={panelId} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Once the game is analyzed, a `/symbols` quiz on its positions. */
export function SymbolsQuizLink({ gameId }: { gameId: string }) {
  const { analysis } = useAnalysisContext()
  const t = getStrings().symbols
  if (!analysis) return null
  return (
    <>
      {' · '}
      <Link
        href={`/symbols?game=${encodeURIComponent(gameId)}`}
        title={t.gameLinkTitle}
        className={LINK_CLASS}
      >
        {t.gameLink}
      </Link>
    </>
  )
}

/** Always mounted so it can slide out too; `inert` keeps it out of the tab order while closed. */
function MoveQualityPanel({
  id,
  open,
  onClose,
}: {
  id: string
  open: boolean
  onClose: () => void
}) {
  const { analysis, movesSan, myColor, positions } = useAnalysisContext()
  const { ply: currentPly, exploring, setPly, exitExploring } = useBoardContext()
  const titleId = useId()
  const s = getStrings()

  // Capture phase, so BoardNavControls' Esc (leave explore mode) never sees it.
  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open, onClose])

  if (!analysis) return null

  const summary = summarizeMoveQuality(analysis.evals, movesSan, positions[0], positions)
  const mine = myColor === 'white' ? summary.white : summary.black
  const theirs = myColor === 'white' ? summary.black : summary.white
  const badTiers = BAD_TIERS.filter((tier) => mine.plies[tier].length > 0)

  // The move itself, so the move list highlights it with its badge.
  function jumpTo(ply: number) {
    exitExploring()
    setPly(ply)
  }

  return (
    <>
      <div
        aria-hidden
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-zinc-950/20 transition-opacity duration-200 motion-reduce:transition-none dark:bg-black/40 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <aside
        id={id}
        aria-labelledby={titleId}
        inert={!open}
        className={`fixed inset-y-0 right-0 z-40 w-full max-w-md space-y-4 overflow-y-auto border-l border-zinc-300 bg-white p-6 text-sm text-zinc-900 shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-base font-semibold">
            {s.analysisPanel.moveQualityLink}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={s.common.close}
            className={`${TAP_AREA_CLASS} text-zinc-600 hover:text-zinc-900 dark:text-zinc-500 dark:hover:text-zinc-200`}
          >
            ✕
          </button>
        </div>
        <TableShell
          headClassName="bg-zinc-100 dark:bg-zinc-950"
          head={
            <>
              <th className="px-3 py-2"></th>
              <th className="px-3 py-2 text-right">{s.analysisPanel.you}</th>
              <th className="px-3 py-2 text-right">{s.analysisPanel.opponent}</th>
            </>
          }
        >
          <tr className="font-medium">
            <td className="px-3 py-2">{s.analysisPanel.accuracy}</td>
            <td className="px-3 py-2 text-right">{mine.accuracy ?? '—'}</td>
            <td className="px-3 py-2 text-right">{theirs.accuracy ?? '—'}</td>
          </tr>
          {GAME_PHASES.map((phase) => (
            <tr key={phase} className="text-zinc-600 dark:text-zinc-400">
              <td className="py-2 pr-3 pl-6">{s.analysisPanel.phases[phase]}</td>
              <td className="px-3 py-2 text-right">{mine.byPhase?.[phase] ?? '—'}</td>
              <td className="px-3 py-2 text-right">{theirs.byPhase?.[phase] ?? '—'}</td>
            </tr>
          ))}
          {MOVE_QUALITY_TIERS.map((tier) => (
            <tr key={tier} className="text-zinc-600 dark:text-zinc-400">
              <td className="px-3 py-2">{s.analysisPanel.moveQuality[tier]}</td>
              <td className="px-3 py-2 text-right">{mine.counts[tier]}</td>
              <td className="px-3 py-2 text-right">{theirs.counts[tier]}</td>
            </tr>
          ))}
        </TableShell>
        <EvalGraph
          evals={analysis.evals}
          movesSan={movesSan}
          initialFen={positions[0]}
          currentPly={exploring ? null : currentPly}
          onSelect={jumpTo}
        />
        {badTiers.length > 0 && (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">{s.analysisPanel.yourMoves}</p>
            {badTiers.map((tier) => (
              <div key={tier} className="flex flex-col gap-1.5">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {s.analysisPanel.moveQuality[tier]}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {mine.plies[tier].map((ply) => (
                    <button
                      key={ply}
                      onClick={() => jumpTo(ply)}
                      aria-current={!exploring && ply === currentPly ? 'step' : undefined}
                      className={`${chipClass(!exploring && ply === currentPly)} tabular-nums`}
                    >
                      {plyLabel(ply, positions[0])} {movesSan[ply - 1]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </>
  )
}

function turningPointTone(tp: TurningPoint): EvalGraphMarkerTone {
  if (!tp.mine) return 'emerald'
  return tp.size === 'slip' ? 'amber' : 'rose'
}

/** A plain-words account of the analyzed game, for the board's sidebar; each move named in it
 *  jumps the board there. Unanalyzed, it points to the analysis instead. */
export function GameStoryPanel({
  ecoName,
  myResult,
  finalResults,
  retryGameId,
}: {
  ecoName: string | null
  myResult: MyResult
  finalResults: { white: string; black: string }
  /** The game, when its mistakes can be retried at `/drill?game=`. */
  retryGameId?: string
}) {
  const { analysis, movesSan, myColor, positions } = useAnalysisContext()
  const { ply: currentPly, exploring, setPly, exitExploring } = useBoardContext()
  const formatSan = useFormatSan()
  const story = useMemo(
    () =>
      analysis &&
      buildGameStory(
        analysis.evals,
        movesSan,
        positions,
        myColor,
        myResult === 'win',
        finalResults,
      ),
    [analysis, movesSan, positions, myColor, myResult, finalResults],
  )
  const scrollRef = useRef<HTMLDivElement>(null)
  // Keeps the turning point being viewed in sight, as MoveList does for the current move; also on
  // resize, since BoardView caps the sidebar's height only after measuring the board.
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const scroll = () => {
      const item = el.querySelector('[aria-current="step"]')?.closest('[data-story-item]')
      if (item instanceof HTMLElement) scrollWithin(el, item)
    }
    scroll()
    const observer = new ResizeObserver(scroll)
    observer.observe(el)
    return () => observer.disconnect()
  }, [currentPly, exploring, story])
  const s = getStrings()
  const t = s.gameStory
  const panelClass =
    'flex w-full flex-col gap-3 overflow-y-auto rounded border border-zinc-300 bg-white p-4 shadow-sm dark:shadow-none text-sm leading-relaxed text-zinc-700 max-h-140 lg:max-h-none lg:min-h-0 lg:flex-1 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
  if (!story) {
    return (
      <div className={`${panelClass} items-center justify-center text-center`}>
        <p className="max-w-60 text-zinc-600 dark:text-zinc-400">{t.analyzeFirst}</p>
      </div>
    )
  }
  const initialFen = positions[0]

  const moveChip = (ply: number) => (
    <button
      onClick={() => {
        exitExploring()
        setPly(ply)
      }}
      aria-current={!exploring && ply === currentPly ? 'step' : undefined}
      className={`${chipClass(!exploring && ply === currentPly)} min-w-28 shrink-0 text-center tabular-nums`}
    >
      {plyLabel(ply, initialFen)} <PieceMoveLabel san={movesSan[ply - 1]} />
    </button>
  )

  const phases = GAME_PHASES.flatMap((phase) => {
    const accuracy = story.byPhase[phase]
    return accuracy === null ? [] : [{ phase, accuracy }]
  })
  const ranked = [...phases].sort((a, b) => b.accuracy - a.accuracy)
  const best = ranked[0]
  const worst = ranked.at(-1)
  const { mine: myAccuracy, theirs: theirAccuracy } = story.accuracy
  const accuracyText = (accuracy: number | null) =>
    accuracy === null ? '' : TONE_TEXT_CLASS[accuracyTone(accuracy)]
  const ending = t.ending[myResult]
  const endReason = story.endReason
  const endText =
    endReason && endReason in ending ? ending[endReason as keyof typeof ending] : ending.other

  return (
    <div ref={scrollRef} className={panelClass}>
      <EvalGraph
        evals={analysis!.evals}
        movesSan={movesSan}
        initialFen={initialFen}
        currentPly={exploring ? null : currentPly}
        onSelect={(ply) => {
          exitExploring()
          setPly(ply)
        }}
        markers={story.turningPoints.map((tp) => ({
          ply: tp.ply,
          tone: turningPointTone(tp),
          label: `${plyLabel(tp.ply, initialFen)} ${formatSan(tp.san)}`,
        }))}
      />
      <p>
        {story.afterOpening
          ? t.opening(
              ecoName,
              String(moveNumberOfPly(story.afterOpening.ply, initialFen)),
              t.standing[story.afterOpening.standing],
            )
          : t.shortGame}
      </p>
      {story.turningPoints.length === 0 ? (
        <p>{t.quiet}</p>
      ) : (
        <>
          <p>{t.turningPointsIntro(story.turningPoints.length)}</p>
          <ul className="flex flex-col gap-4">
            {story.turningPoints.map((tp) => (
              <li key={tp.ply} data-story-item className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  {moveChip(tp.ply)}
                  <span className={`font-medium ${TONE_TEXT_CLASS[turningPointTone(tp)]}`}>
                    {tp.size === 'slip'
                      ? tp.mine
                        ? t.mineSlip
                        : t.theirsSlip
                      : tp.mine
                        ? t.mine[tp.tier]
                        : t.theirs[tp.tier]}
                  </span>
                </div>
                <p>
                  {tp.missedChance && `${t.missedChance} `}
                  {t.shift(t.standing[tp.before], t.standing[tp.after])}
                  {(tp.reason || tp.loss) && ` ${explainBlunder(tp.reason, tp.loss)}`}
                  {tp.mine && tp.bestSan && ` ${t.better(formatSan(tp.bestSan))}`}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      {retryGameId && <RetryMistakesLink gameId={retryGameId} />}
      {story.slippedWin && story.slippedWin.ply > 0 && (
        <div data-story-item className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            {moveChip(story.slippedWin.ply)}
            <span className="font-medium">{t.slippedWinTitle}</span>
          </div>
          <p>{t.slippedWin}</p>
        </div>
      )}
      <ul className="mt-1 flex flex-col gap-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <FocusRow
          icon={<TargetIcon className="size-4" />}
          tone={myAccuracy === null ? 'zinc' : accuracyTone(myAccuracy)}
          label={s.analysisPanel.accuracy}
        >
          <p className="tabular-nums">
            {s.analysisPanel.you}{' '}
            <span className={`text-base font-semibold ${accuracyText(myAccuracy)}`}>
              {myAccuracy ?? '—'}
            </span>
            <span className="text-zinc-600 dark:text-zinc-400">
              {' · '}
              {s.analysisPanel.opponent}{' '}
              <span className={`font-medium ${accuracyText(theirAccuracy)}`}>
                {theirAccuracy ?? '—'}
              </span>
            </span>
          </p>
          {phases.length > 0 && (
            <div className="my-1.5 flex flex-wrap gap-1.5">
              {phases.map(({ phase, accuracy }) => (
                <Badge key={phase} tone={accuracyTone(accuracy)} shape="pill">
                  {s.analysisPanel.phases[phase]} {accuracy}
                </Badge>
              ))}
            </div>
          )}
          {best && worst && (
            <p className="text-zinc-600 dark:text-zinc-400">
              {best !== worst
                ? t.phaseRange(
                    t.phases[best.phase],
                    best.accuracy,
                    t.phases[worst.phase],
                    worst.accuracy,
                  )
                : t.phaseOne(t.phases[best.phase], best.accuracy)}
            </p>
          )}
        </FocusRow>
        <FocusRow
          icon={<FlagIcon className="size-4" />}
          tone={RESULT_TONES[myResult]}
          label={t.endingLabel}
        >
          <p className="font-medium">{endText}</p>
          {endReason !== 'checkmate' && (
            <p className="text-zinc-600 dark:text-zinc-400">
              {t.finalStanding(t.standing[story.finalStanding])}
            </p>
          )}
        </FocusRow>
      </ul>
    </div>
  )
}

function RetryMistakesLink({ gameId }: { gameId: string }) {
  const { analysis, progress, movesSan, myColor, positions } = useAnalysisContext()
  const count = useMemo(
    () =>
      analysis
        ? findRetryPlies({ initialFen: positions[0], movesSan, myColor }, analysis.evals).length
        : 0,
    [analysis, movesSan, myColor, positions],
  )
  // Until a new analysis is saved, /drill would still read the old one.
  if (count === 0 || progress) return null
  return (
    <Link
      href={`/drill?game=${encodeURIComponent(gameId)}`}
      className={`inline-flex w-fit shrink-0 items-center gap-1.5 ${buttonClass()}`}
    >
      <TargetIcon className="size-4 shrink-0" />
      {getStrings().drillRetry.link(count)}
    </Link>
  )
}

const BAD_TIERS: readonly BadMoveTier[] = ['blunder', 'mistake', 'inaccuracy']
const GAME_PHASES: readonly GamePhase[] = ['opening', 'middlegame', 'endgame']
