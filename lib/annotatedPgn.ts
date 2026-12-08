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

/**
 * The game's PGN rebuilt with a `{ [%eval …] [%clk …] }` comment after each move, as Lichess
 * exports it: the original headers, then the moves. Either part may be missing (`evals[i]` is the
 * position before ply i+1, `clocks` as `plyClocks()` returns them). With neither, the stored PGN is
 * returned as is, since rebuilding would only drop its other comments.
 */
export function annotatedPgn({
  pgn,
  initialFen,
  movesSan,
  evals,
  clocks,
}: {
  pgn: string
  initialFen: string
  movesSan: string[]
  evals?: PositionEval[] | null
  clocks?: number[] | null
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
  movesSan.forEach((san, i) => {
    if (whiteMoves) tokens.push(`${moveNumber}.`)
    else if (afterComment) tokens.push(`${moveNumber}...`)
    tokens.push(san)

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
