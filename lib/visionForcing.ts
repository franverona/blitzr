import { Chess } from 'chess.js'
import { moveBetween } from './legalMoves'
import { START_FEN, buildPositions, startsFromStandardPosition } from './positions'
import type { Game, VisionSide } from './types'
import { randomGameMoves, resolveSide } from './vision'

type Color = 'white' | 'black'
type Random = () => number

export interface ForcingMove {
  from: string
  to: string
  san: string
}

export interface ForcingPrompt {
  /** Null for a generated game. */
  gameId: string | null
  fen: string
  color: Color
  /** Shown on the board: without it, a legal en passant capture can't be known. */
  lastMove: { from: string; to: string } | null
  /** Every legal check and capture. */
  moves: ForcingMove[]
}

/** More would make a prompt a clicking race. */
export const MAX_FORCING_MOVES = 8
/** Positions sent at once, each from another game while there are enough. */
export const FORCING_BATCH = 20
/** Earlier positions have few captures and come back in game after game. */
export const FORCING_FIRST_PLY = 8
const PLIES_TRIED = 4
const GENERATED_GAMES = 4

export const forcingKey = (from: string, to: string) => `${from}${to}`

/** The side to move's legal moves that check or capture, one per from/to: a promotion is a single
 *  answer, in it if any piece checks, and named by one that does, a queen if it can be. */
export function forcingMoves(fen: string): ForcingMove[] {
  const found = new Map<string, ForcingMove & { checks: boolean }>()
  for (const { from, to, san, captured, promotion } of new Chess(fen).moves({ verbose: true })) {
    const checks = /[+#]$/.test(san)
    // `captured`, as chess.js's isCapture() leaves en passant out.
    if (!checks && !captured) continue
    const key = forcingKey(from, to)
    const known = found.get(key)
    const better = known && (checks === known.checks ? promotion === 'q' : checks)
    if (!known || better) found.set(key, { from, to, san, checks })
  }
  return [...found.values()].map(({ from, to, san }) => ({ from, to, san }))
}

interface Source {
  gameId: string | null
  movesSan: string[]
  myColor: Color | null
}

type ForcingSourceGame = Pick<
  Game,
  'id' | 'rules' | 'initialFen' | 'movesSan' | 'isMine' | 'myColor'
>

const pick = <T>(from: readonly T[], random: Random): T =>
  from[Math.min(from.length - 1, Math.floor(random() * from.length))]

function pickPosition(
  { gameId, movesSan }: Source,
  color: Color,
  seen: ReadonlySet<string>,
  random: Random,
): ForcingPrompt | null {
  const positions = buildPositions(START_FEN, movesSan)
  const parity = color === 'white' ? 0 : 1
  const plies = movesSan.flatMap((_, i) => (i >= FORCING_FIRST_PLY && i % 2 === parity ? [i] : []))
  for (let i = 0; i < PLIES_TRIED && plies.length > 0; i++) {
    const ply = pick(plies, random)
    plies.splice(plies.indexOf(ply), 1)
    const fen = positions[ply]
    if (seen.has(fen)) continue
    const moves = forcingMoves(fen)
    if (moves.length === 0 || moves.length > MAX_FORCING_MOVES) continue
    return { gameId, fen, color, lastMove: moveBetween(positions[ply - 1], fen), moves }
  }
  return null
}

function pickBatch(
  sources: readonly Source[],
  side: VisionSide,
  excludeIds: readonly string[],
  random: Random,
): ForcingPrompt[] {
  const used = new Set<string | null>(excludeIds)
  const seen = new Set<string>()
  const out: ForcingPrompt[] = []
  for (let i = 0; i < FORCING_BATCH * 3 && out.length < FORCING_BATCH; i++) {
    const color = resolveSide(side, random)
    const own = sources.filter((g) => g.myColor === color)
    const pool = own.length > 0 ? own : sources
    const fresh = pool.filter((g) => !used.has(g.gameId))
    const source = pick(fresh.length > 0 ? fresh : pool, random)
    if (source.gameId) used.add(source.gameId)
    const prompt = pickPosition(source, color, seen, random)
    if (!prompt) continue
    seen.add(prompt.fen)
    out.push(prompt)
  }
  return out
}

/** Random positions with `side` to move and 1 to `MAX_FORCING_MOVES` checks and captures, from the
 *  games the user played as that side (the other side's if there are none), avoiding `excludeIds`
 *  while others are left; from generated games when there are none. */
export function chooseForcingPrompts(
  games: readonly ForcingSourceGame[],
  side: VisionSide,
  excludeIds: readonly string[] = [],
  random: Random = Math.random,
): ForcingPrompt[] {
  const usable = games.flatMap((g): Source[] =>
    g.isMine && startsFromStandardPosition(g) && (g.movesSan?.length ?? 0) > FORCING_FIRST_PLY
      ? [{ gameId: g.id, movesSan: g.movesSan ?? [], myColor: g.myColor }]
      : [],
  )
  const prompts = usable.length > 0 ? pickBatch(usable, side, excludeIds, random) : []
  if (prompts.length > 0) return prompts
  const generated = Array.from({ length: GENERATED_GAMES }, () => ({
    gameId: null,
    movesSan: randomGameMoves(undefined, random),
    myColor: null,
  }))
  return pickBatch(generated, side, [], random)
}
