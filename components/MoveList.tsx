'use client'

import { Fragment, useEffect, useMemo, useRef } from 'react'
import { detectBlunderLoss, explainBlunder } from '@/lib/blunderLoss'
import { describeEval, evalSymbol, findBlunders, formatEval, formatSwing } from '@/lib/analysis'
import { whiteToMove } from '@/lib/drill'
import { getStrings } from '@/lib/i18n/strings'
import { findGoodMoves, summarizeMoveQuality } from '@/lib/moveQuality'
import { describeMove, moveNumberOfPly } from '@/lib/san'
import { describeBetterMove, detectBlunderReason } from '@/lib/tactics'
import type { Blunder, MyColor, PositionEval } from '@/lib/types'
import { AnnotationLegend } from './AnnotationLegend'
import { MoveQualityBadge, type BadMoveTier, type MoveGlyph } from './MoveQualityBadge'
import { MoveSequence } from './MoveSequence'
import { PieceMoveLabel, useFormatSan } from './PieceMoveLabel'
import { PlanBoardButton } from './PlanBoard'
import { scrollWithin } from './scrollWithin'

interface MoveEntry {
  san: string
  ply: number
}

interface MovePair {
  moveNumber: number
  white?: MoveEntry
  black?: MoveEntry
}

// A game from a FEN can start with Black to move, leaving its first row's White slot empty.
function buildMovePairs(movesSan: string[], initialFen: string): MovePair[] {
  const pairs: MovePair[] = []
  movesSan.forEach((san, i) => {
    const ply = i + 1
    if (whiteToMove(ply, initialFen) || pairs.length === 0) {
      pairs.push({ moveNumber: moveNumberOfPly(ply, initialFen) })
    }
    pairs[pairs.length - 1][whiteToMove(ply, initialFen) ? 'white' : 'black'] = { san, ply }
  })
  return pairs
}

// A blunder's ply always carries a bad tier; the fallback only narrows the type.
export function badTier(glyph: MoveGlyph | undefined): BadMoveTier {
  return glyph === 'inaccuracy' || glyph === 'mistake' ? glyph : 'blunder'
}

/** Detail shown under a selected blunder ply. */
export function BlunderDetail({
  blunder,
  tier,
  fenBefore,
  fenAfter,
  myColor,
}: {
  blunder: Blunder
  tier: BadMoveTier
  fenBefore: string
  fenAfter: string
  myColor: MyColor
}) {
  const s = getStrings()
  const explanation = explainBlunder(
    detectBlunderReason(fenBefore, fenAfter, myColor),
    detectBlunderLoss(fenBefore, fenAfter, blunder.evalBefore, blunder.evalAfter, myColor),
  )
  const bestMove = blunder.evalBefore.bestMove
  // The inline text drops the plan sentence since MoveSequence below already shows the line.
  const formatSan = useFormatSan()
  const betterMoveHead = bestMove
    ? describeBetterMove(fenBefore, blunder.moveSan, { ...bestMove, bestLine: [] }, myColor, {
        formatSan,
      })
    : null

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <MoveQualityBadge tier={tier} />
        <span className="text-xs text-zinc-600 dark:text-zinc-400">
          {formatEval(blunder.evalBefore)} → {formatEval(blunder.evalAfter)} ({formatSwing(blunder)}
          )
        </span>
      </div>
      <div className="text-sm text-zinc-700 dark:text-zinc-300">
        {describeMove(fenBefore, blunder.moveSan)}
      </div>
      {explanation && <div className="text-xs text-zinc-600 dark:text-zinc-400">{explanation}</div>}
      {betterMoveHead && (
        <div className="text-xs text-zinc-600 dark:text-zinc-400">
          {s.common.betterWas} {betterMoveHead}
          {bestMove && bestMove.bestLine.length > 0 && (
            <PlanBoardButton
              title={`${s.common.betterWas} ${formatSan(bestMove.san)}`}
              description={betterMoveHead}
              fenBefore={fenBefore}
              moves={[bestMove.san, ...bestMove.bestLine]}
              boardOrientation={myColor}
            />
          )}
        </div>
      )}
      {bestMove && bestMove.bestLine.length > 0 && (
        <div className="text-sm text-zinc-700 dark:text-zinc-300">
          <MoveSequence fen={fenBefore} moves={[bestMove.san, ...bestMove.bestLine]} />
        </div>
      )}
    </div>
  )
}

/** Own blunders and both sides' move glyphs, shared by `MoveList` and `MoveStrip`. */
export function useMoveAnnotations(
  evals: PositionEval[] | undefined,
  movesSan: string[],
  positions: string[],
  myColor: MyColor,
) {
  // Own moves only.
  const blunderByPly = useMemo(() => {
    if (!evals) return new Map<number, Blunder>()
    const own = findBlunders(evals, movesSan, positions[0]).filter(
      (b) => whiteToMove(b.ply, positions[0]) === (myColor === 'white'),
    )
    return new Map(own.map((b) => [b.ply, b]))
  }, [evals, movesSan, positions, myColor])

  // Same tiers as the move-quality panel, so a move is named the same in both. Both sides, so the
  // list reads like an annotated game.
  const glyphByPly = useMemo(() => {
    const map = new Map<number, MoveGlyph>()
    if (!evals) return map
    const summary = summarizeMoveQuality(evals, movesSan, positions[0])
    for (const side of [summary.white, summary.black]) {
      for (const tier of ['inaccuracy', 'mistake', 'blunder'] as const) {
        for (const p of side.plies[tier]) map.set(p, tier)
      }
    }
    for (const [p, glyph] of findGoodMoves(evals, movesSan, positions[0])) map.set(p, glyph)
    return map
  }, [evals, movesSan, positions])
  return { blunderByPly, glyphByPly }
}

export function MoveList({
  movesSan,
  ply,
  onSelect,
  result,
  evals,
  positions,
  myColor,
  timeTrouble,
  className = '',
}: {
  movesSan: string[]
  ply: number
  onSelect: (ply: number) => void
  result?: string
  /** Saved analysis; drives the inline blunder badges and per-move evals. */
  evals?: PositionEval[]
  /** FEN before each ply. */
  positions: string[]
  myColor: MyColor
  /** `timeTroublePlies()`, marked ⨁. */
  timeTrouble?: number[]
  className?: string
}) {
  const pairs = useMemo(() => buildMovePairs(movesSan, positions[0]), [movesSan, positions])
  const activeRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const s = getStrings()

  const { blunderByPly, glyphByPly } = useMoveAnnotations(evals, movesSan, positions, myColor)
  const timeTroubleSet = useMemo(() => new Set(timeTrouble), [timeTrouble])

  useEffect(() => {
    // The starting-position button sits above the list, so it's always in view.
    if (listRef.current && activeRef.current && ply > 0) {
      scrollWithin(listRef.current, activeRef.current)
    }
  }, [ply])

  return (
    <div
      className={`flex w-full flex-col overflow-hidden rounded border border-zinc-300 bg-white shadow-sm lg:min-h-0 lg:flex-1 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none ${className}`}
    >
      <button
        ref={ply === 0 ? activeRef : undefined}
        onClick={() => onSelect(0)}
        className={`border-b border-zinc-200 px-3 py-1.5 text-left text-sm dark:border-zinc-800 ${
          ply === 0
            ? 'bg-accent/50 font-semibold text-zinc-900 dark:text-white'
            : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/60'
        }`}
      >
        {s.board.startingPositionButton}
      </button>
      <ol
        ref={listRef}
        className="max-h-70 overflow-y-auto text-sm lg:max-h-none lg:min-h-0 lg:flex-1"
      >
        {pairs.map((pair, i) => {
          const activeBlunder = blunderByPly.get(ply)
          const showDetailForPair =
            activeBlunder && (pair.white?.ply === ply || pair.black?.ply === ply)
          return (
            <Fragment key={pair.moveNumber}>
              <li className={`flex ${i % 2 === 1 ? 'bg-zinc-100 dark:bg-zinc-800/25' : ''}`}>
                <span className="w-8 shrink-0 px-2 py-1.5 text-zinc-600 tabular-nums dark:text-zinc-500">
                  {pair.moveNumber}.
                </span>
                {(['white', 'black'] as const).map((side) => {
                  const move = pair[side]
                  if (!move) {
                    return <span key={side} className="flex-1 px-2 py-1.5" />
                  }
                  const isActive = move.ply === ply
                  const glyph = glyphByPly.get(move.ply)
                  const evaluation = evals?.[move.ply]
                  return (
                    <button
                      key={side}
                      ref={isActive ? activeRef : undefined}
                      onClick={() => onSelect(move.ply)}
                      className={`flex flex-1 items-center gap-1.5 px-2 py-1.5 text-left ${
                        isActive
                          ? 'bg-accent/50 font-semibold text-zinc-900 dark:text-white'
                          : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <PieceMoveLabel san={move.san} />
                      {glyph && <MoveQualityBadge tier={glyph} compact />}
                      {timeTroubleSet.has(move.ply) && (
                        <span
                          title={s.annotations.timeTrouble}
                          className="text-xs font-normal text-zinc-500 dark:text-zinc-400"
                        >
                          <span aria-hidden="true">⨁</span>
                          <span className="sr-only">{s.annotations.timeTrouble}</span>
                        </span>
                      )}
                      {evaluation && (
                        <span className="ml-auto text-xs font-normal whitespace-nowrap text-zinc-600 tabular-nums dark:text-zinc-400">
                          <abbr title={describeEval(evaluation)} className="no-underline">
                            {evalSymbol(evaluation)}
                          </abbr>{' '}
                          {formatEval(evaluation)}
                        </span>
                      )}
                    </button>
                  )
                })}
              </li>
              {showDetailForPair && activeBlunder && (
                <li className="bg-accent/10 border-t border-zinc-200 px-3 py-4 dark:border-zinc-800">
                  <BlunderDetail
                    blunder={activeBlunder}
                    tier={badTier(glyphByPly.get(activeBlunder.ply))}
                    fenBefore={positions[activeBlunder.ply - 1]}
                    fenAfter={positions[activeBlunder.ply]}
                    myColor={myColor}
                  />
                </li>
              )}
            </Fragment>
          )
        })}
        {result && (
          <li className="px-2 py-1.5 font-medium text-zinc-600 dark:text-zinc-400">
            <span className="pl-8">{result}</span>
          </li>
        )}
      </ol>
      {(evals || timeTroubleSet.size > 0) && <AnnotationLegend />}
    </div>
  )
}
