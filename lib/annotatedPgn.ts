import { evalSymbol, whiteToMove, type EvalSymbol } from './analysis'
import { findGoodMoves, summarizeMoveQuality, type MoveQualityTier } from './moveQuality'
import type { PositionEval } from './types'

/** Lichess's `[%eval]` value: White's perspective, pawns ("0.17", "-1.50") or mate ("#3", "#-2"). */
export function pgnEval(evaluation: PositionEval): string {
  if (evaluation.mate !== null) return `#${evaluation.mate}`
  const pawns = ((evaluation.cp ?? 0) / 100).toFixed(2)
  return pawns === '-0.00' ? '0.00' : pawns
}

/** `[%clk]`'s h:mm:ss, keeping tenths when there are any (179.9 → "0:02:59.9"). */
export function pgnClock(seconds: number): string {
  const tenths = Math.round(seconds * 10)
  const whole = Math.floor(tenths / 10)
  const h = Math.floor(whole / 3600)
  const mm = String(Math.floor((whole % 3600) / 60)).padStart(2, '0')
  const ss = String(whole % 60).padStart(2, '0')
  return `${h}:${mm}:${ss}${tenths % 10 ? `.${tenths % 10}` : ''}`
}

const HEADER = /^\[\w+\s+"(?:[^"\\]|\\.)*"\]$/

const TIER_NAG: Partial<Record<MoveQualityTier, string>> = {
  inaccuracy: '$6',
  mistake: '$2',
  blunder: '$4',
}

const SYMBOL_NAG: Record<EvalSymbol, string> = {
  '=': '$10',
  '⩲': '$14',
  '⩱': '$15',
  '±': '$16',
  '∓': '$17',
  '+−': '$18',
  '−+': '$19',
}

/** Each ply's NAGs: its move glyph, the position's symbol where its band changes, and time
 *  trouble on each side's first move under it. */
function plyNags(
  movesSan: string[],
  initialFen: string,
  evals: PositionEval[] | null | undefined,
  timeTrouble: number[] | undefined,
): string[][] {
  const nags: string[][] = movesSan.map(() => [])
  if (evals?.length) {
    const summary = summarizeMoveQuality(evals, movesSan, initialFen)
    for (const side of [summary.white, summary.black]) {
      for (const [tier, nag] of Object.entries(TIER_NAG)) {
        for (const ply of side.plies[tier as MoveQualityTier]) nags[ply - 1].push(nag)
      }
    }
    for (const [ply, glyph] of findGoodMoves(evals, movesSan, initialFen)) {
      nags[ply - 1].push(glyph === 'only' ? '$7' : '$1')
    }
    movesSan.forEach((san, i) => {
      const before = evals[i]
      const after = evals[i + 1]
      if (!before || !after || san.endsWith('#')) return
      if (evalSymbol(after) !== evalSymbol(before)) nags[i].push(SYMBOL_NAG[evalSymbol(after)])
    })
  }
  const flagged = new Set<boolean>()
  for (const ply of timeTrouble ?? []) {
    const white = whiteToMove(ply, initialFen)
    if (flagged.has(white) || ply > movesSan.length) continue
    flagged.add(white)
    nags[ply - 1].push(white ? '$138' : '$139')
  }
  return nags
}

/**
 * The game's PGN rebuilt with NAGs (`plyNags()`) and a `{ [%eval …] [%clk …] }` comment after
 * each move, as Lichess exports it: the original headers, then the moves. Either part may be missing (`evals[i]` is the
 * position before ply i+1, `clocks` as `plyClocks()` returns them). With neither, the stored PGN is
 * returned as is, since rebuilding would only drop its other comments.
 */
export function annotatedPgn({
  pgn,
  initialFen,
  movesSan,
  evals,
  clocks,
  timeTrouble,
}: {
  pgn: string
  initialFen: string
  movesSan: string[]
  evals?: PositionEval[] | null
  clocks?: number[] | null
  /** `timeTroublePlies()`. */
  timeTrouble?: number[]
}): string {
  if (!movesSan.length || (!evals?.length && !clocks)) return pgn

  const lines = pgn.trim().split(/\r?\n/)
  const headers: string[] = []
  for (const line of lines) {
    if (!HEADER.test(line.trim())) break
    headers.push(line.trim())
  }
  const result = pgn.match(/^\[Result\s+"(1-0|0-1|1\/2-1\/2|\*)"\]$/m)?.[1] ?? '*'

  const [, side, , , , fullmove] = initialFen.split(' ')
  let moveNumber = Number(fullmove) || 1
  let whiteMoves = side !== 'b'
  let afterComment = true
  const tokens: string[] = []
  const nags = plyNags(movesSan, initialFen, evals, timeTrouble)
  movesSan.forEach((san, i) => {
    if (whiteMoves) tokens.push(`${moveNumber}.`)
    else if (afterComment) tokens.push(`${moveNumber}...`)
    tokens.push(san, ...nags[i])

    const tags: string[] = []
    const evaluation = evals?.[i + 1]
    // Lichess leaves the eval off a mating move; ours would read as a mate in 1.
    if (evaluation && !san.endsWith('#')) tags.push(`[%eval ${pgnEval(evaluation)}]`)
    if (clocks?.[i] != null) tags.push(`[%clk ${pgnClock(clocks[i])}]`)
    afterComment = tags.length > 0
    if (afterComment) tokens.push(`{ ${tags.join(' ')} }`)

    if (!whiteMoves) moveNumber++
    whiteMoves = !whiteMoves
  })
  tokens.push(result)

  return `${headers.length ? `${headers.join('\n')}\n\n` : ''}${tokens.join(' ')}\n`
}
