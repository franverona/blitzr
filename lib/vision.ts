import { Chess } from 'chess.js'
import type { PieceSymbol, Square } from 'chess.js'
import { START_FEN, startsFromStandardPosition } from './positions'
import type { Game, VisionAnswer, VisionMode, VisionSide, VisionTimeMode } from './types'

type Random = () => number
type Color = 'white' | 'black'

export const VISION_MODES: readonly VisionMode[] = [
  'squares',
  'weak',
  'piece',
  'game',
  'middlegame',
  'color',
  'attacks',
  'forcing',
]
const VISION_ANSWERS: readonly VisionAnswer[] = ['click', 'type']
export const VISION_TIME_MODES: readonly VisionTimeMode[] = ['time', 'streak']
/** A time trial's length; a saved time trial's `durationMs` is exactly one of these. */
export const VISION_TIME_LIMITS_MS: readonly number[] = [30_000, 60_000, 180_000]
/** A run's saved misses are capped; a 3 min trial stays far below it. */
export const VISION_MAX_MISSED_SQUARES = 500
/** Long enough that a middlegame start leaves moves to play. */
export const MIDDLEGAME_MIN_PLIES = 30
const MIDDLEGAME_FIRST_PLY = 16
const MIDDLEGAME_TAIL_PLIES = 10
const RANDOM_GAME_PLIES = 120
const GENERATED_GAME_RETRIES = 20

const FILES = 'abcdefgh'

/** Modes asking one square at a time on an empty board. */
export function isSquareMode(mode: VisionMode): boolean {
  return mode === 'squares' || mode === 'weak'
}

export function isGameMode(mode: VisionMode): boolean {
  return mode === 'game' || mode === 'middlegame'
}

/** Whether a miss is a square, saved for the heatmap; a game or forcing mode's click miss is a move,
 *  and an attacks one a piece's reach. */
export function missesAreSquares(mode: VisionMode, answer: VisionAnswer): boolean {
  return answer === 'type' || !(isGameMode(mode) || mode === 'attacks' || mode === 'forcing')
}

/** Whether `input` names a square, case ignored; it's then lowercased. */
export function parseSquareInput(input: string): string | null {
  const square = input.trim().toLowerCase()
  return /^[a-h][1-8]$/.test(square) ? square : null
}

/** Color mode has its own two buttons, saved as `click`; attacks and forcing modes only click. */
export function answersFor(mode: VisionMode): readonly VisionAnswer[] {
  return mode === 'color' || mode === 'attacks' || mode === 'forcing' ? ['click'] : VISION_ANSWERS
}

/** A game is played from one side, so game modes don't have `both`. A square's color
 *  is the same from either side, so color mode has just one. */
export function sidesFor(mode: VisionMode): VisionSide[] {
  if (mode === 'color') return ['white']
  return isGameMode(mode) ? ['white', 'black'] : ['white', 'black', 'both']
}

/** /vision's options as its query names them; anything unknown is left out. */
export interface VisionSetup {
  mode?: VisionMode
  answer?: VisionAnswer
  side?: VisionSide
}

export function parseVisionSetup(params: Record<string, unknown>): VisionSetup {
  const mode = VISION_MODES.find((m) => m === params.mode)
  if (!mode) return {}
  return {
    mode,
    answer: answersFor(mode).find((a) => a === params.answer),
    side: sidesFor(mode).find((s) => s === params.side),
  }
}

function randomInt(n: number, random: Random): number {
  return Math.min(n - 1, Math.floor(random() * n))
}

export function resolveSide(side: VisionSide, random: Random = Math.random): Color {
  if (side !== 'both') return side
  return random() < 0.5 ? 'white' : 'black'
}

function square(file: number, rank: number): string {
  return `${FILES[file]}${rank + 1}`
}

export const ALL_SQUARES: readonly string[] = Array.from({ length: 64 }, (_, i) =>
  square(i % 8, Math.floor(i / 8)),
)

export function randomSquare(random: Random = Math.random): string {
  return square(randomInt(8, random), randomInt(8, random))
}

export type SquareColor = 'light' | 'dark'

export function squareColor(name: string): SquareColor {
  return (FILES.indexOf(name[0]) + Number(name[1])) % 2 === 0 ? 'light' : 'dark'
}

/** Never `previous` again. The color stays a near-even pick after any run of the same one: capping
 *  runs would give the next answer away. */
export function randomColorSquare(previous: string | null, random: Random = Math.random): string {
  const squares = ALL_SQUARES.filter((s) => s !== previous)
  return squares[randomInt(squares.length, random)]
}

/** A run's score. A color guess is right half the time, so in a time trial each miss takes a point
 *  away; otherwise a miss only costs the time it's shown. */
export function visionScore(
  mode: VisionMode,
  timeMode: VisionTimeMode,
  hits: number,
  misses: number,
): number {
  return mode === 'color' && timeMode === 'time' ? Math.max(0, hits - misses) : hits
}

const KNIGHT_STEPS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
]
const KING_STEPS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
]
const ROOK_DIRS = KING_STEPS.filter(([f, r]) => f === 0 || r === 0)
const BISHOP_DIRS = KING_STEPS.filter(([f, r]) => f !== 0 && r !== 0)

const onBoard = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8

/** Where a lone piece can go on an otherwise empty board (no castling, captures or promotion). */
export function pieceDestinations(piece: PieceSymbol, color: Color, from: string): string[] {
  const f = FILES.indexOf(from[0])
  const r = Number(from[1]) - 1
  const out: string[] = []
  const step = (steps: number[][]) => {
    for (const [df, dr] of steps) if (onBoard(f + df, r + dr)) out.push(square(f + df, r + dr))
  }
  const slide = (dirs: number[][]) => {
    for (const [df, dr] of dirs) {
      for (let i = 1; onBoard(f + df * i, r + dr * i); i++) out.push(square(f + df * i, r + dr * i))
    }
  }
  switch (piece) {
    case 'n':
      step(KNIGHT_STEPS)
      break
    case 'k':
      step(KING_STEPS)
      break
    case 'r':
      slide(ROOK_DIRS)
      break
    case 'b':
      slide(BISHOP_DIRS)
      break
    case 'q':
      slide(KING_STEPS)
      break
    case 'p': {
      const dir = color === 'white' ? 1 : -1
      if (onBoard(f, r + dir)) out.push(square(f, r + dir))
      const startRank = color === 'white' ? 1 : 6
      if (r === startRank) out.push(square(f, r + 2 * dir))
      break
    }
  }
  return out
}

export interface PiecePrompt {
  piece: PieceSymbol
  color: Color
  from: string
  to: string
}

const PIECES: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q', 'k']

export function randomPiecePrompt(color: Color, random: Random = Math.random): PiecePrompt {
  const piece = PIECES[randomInt(PIECES.length, random)]
  let from: string
  if (piece === 'p') {
    // Ranks 2–6 from the pawn's side, so its move never promotes.
    const rank = randomInt(5, random) + 1
    from = square(randomInt(8, random), color === 'white' ? rank : 7 - rank)
  } else {
    from = randomSquare(random)
  }
  const destinations = pieceDestinations(piece, color, from)
  return { piece, color, from, to: destinations[randomInt(destinations.length, random)] }
}

/** A display-only FEN with just the prompt's piece (no kings, so chess.js won't load it). */
export function piecePromptFen({ piece, color, from }: PiecePrompt): string {
  const f = FILES.indexOf(from[0])
  const r = Number(from[1]) - 1
  const letter = color === 'white' ? piece.toUpperCase() : piece
  const rows: string[] = []
  for (let rank = 7; rank >= 0; rank--) {
    if (rank !== r) rows.push('8')
    else rows.push(`${f > 0 ? f : ''}${letter}${7 - f > 0 ? 7 - f : ''}`)
  }
  return `${rows.join('/')} ${color === 'white' ? 'w' : 'b'} - - 0 1`
}

export interface AttackPrompt {
  piece: PieceSymbol
  color: Color
  from: string
  /** Display-only, like `piecePromptFen()`'s. */
  fen: string
  /** Every square the piece attacks. */
  squares: string[]
}

/** No king: its squares take many clicks and little thought. */
const ATTACK_PIECES: readonly PieceSymbol[] = ['p', 'n', 'b', 'r', 'q']
/** More would make a prompt a clicking race; a queen has 8 directions, so it can't go below 8. */
export const MAX_ATTACKED_SQUARES = 10
const ATTACK_EXTRA_PIECES: readonly PieceSymbol[] = ['p', 'p', 'n', 'b', 'r']

/** The pieces to ask about, one of each: dealing them in rounds gives every run the same mix. */
export function shuffledAttackPieces(random: Random = Math.random): PieceSymbol[] {
  const left = [...ATTACK_PIECES]
  return ATTACK_PIECES.map(() => left.splice(randomInt(left.length, random), 1)[0])
}

/** The squares the piece on `from` attacks: up to and including the first piece in its way, of
 *  either color. */
export function attackedSquares(chess: Chess, from: string): string[] {
  const color = chess.get(from as Square)?.color
  return ALL_SQUARES.filter((s) => chess.attackers(s as Square, color).includes(from as Square))
}

/** The other pieces are all the opponent's, so a piece defending its own never comes up. */
export function randomAttackPrompt(
  piece: PieceSymbol,
  color: Color,
  random: Random = Math.random,
): AttackPrompt {
  const [own, enemy] = color === 'white' ? (['w', 'b'] as const) : (['b', 'w'] as const)
  const chess = new Chess()
  chess.clear()
  const from =
    piece === 'p' ? square(randomInt(8, random), randomInt(6, random) + 1) : randomSquare(random)
  chess.put({ type: piece, color: own }, from as Square)

  const isEmpty = (s: string) => !chess.get(s as Square)
  const pick = <T>(from: readonly T[]): T => from[randomInt(from.length, random)]
  const addEnemy = (at: string) => {
    const type = /[18]$/.test(at) ? 'n' : pick(ATTACK_EXTRA_PIECES)
    chess.put({ type, color: enemy }, at as Square)
  }

  const extras = 2 + randomInt(2, random)
  for (let i = 0; i < extras; i++) {
    const attacked = attackedSquares(chess, from).filter(isEmpty)
    addEnemy(pick(i % 2 === 0 && attacked.length > 0 ? attacked : ALL_SQUARES.filter(isEmpty)))
  }

  let squares = attackedSquares(chess, from)
  let candidates = squares.filter(isEmpty)
  while (squares.length > MAX_ATTACKED_SQUARES) {
    const at = pick(candidates)
    addEnemy(at)
    const next = attackedSquares(chess, from)
    // At the end of a line it hides nothing.
    if (next.length === squares.length) chess.remove(at as Square)
    squares = next
    candidates = candidates.filter((s) => s !== at && next.includes(s))
  }
  return { piece, color, from, fen: chess.fen(), squares }
}

export interface MovePrompt {
  san: string
  piece: PieceSymbol
  color: Color
  from: string
  to: string
  promotion?: PieceSymbol
  enPassant: boolean
  /** Another piece of the same kind could reach `to`, so SAN names the origin. */
  disambiguated: boolean
}

export function movePrompt(fen: string, san: string): MovePrompt {
  const chess = new Chess(fen)
  const moves = chess.moves({ verbose: true })
  const move = chess.move(san)
  const disambiguated =
    move.piece !== 'p' &&
    moves.some((m) => m.piece === move.piece && m.to === move.to && m.from !== move.from)
  return {
    san: move.san,
    piece: move.piece,
    color: move.color === 'w' ? 'white' : 'black',
    from: move.from,
    to: move.to,
    promotion: move.promotion,
    enPassant: move.isEnPassant(),
    disambiguated,
  }
}

export function matchesPrompt(
  prompt: Pick<MovePrompt, 'from' | 'to' | 'promotion'>,
  from: string,
  to: string,
  promotion?: string,
): boolean {
  return (
    prompt.from === from && prompt.to === to && (prompt.promotion ?? null) === (promotion ?? null)
  )
}

/** Random legal moves from the start, until the game ends or `plies` are played. */
export function randomGameMoves(
  plies: number = RANDOM_GAME_PLIES,
  random: Random = Math.random,
): string[] {
  const chess = new Chess()
  const out: string[] = []
  while (out.length < plies && !chess.isGameOver()) {
    const moves = chess.moves()
    const san = moves[randomInt(moves.length, random)]
    chess.move(san)
    out.push(san)
  }
  return out
}

/** A random ply in the middle: past the opening, with moves left to play. */
export function pickStartPly(length: number, random: Random = Math.random): number {
  const last = Math.max(MIDDLEGAME_FIRST_PLY, length - MIDDLEGAME_TAIL_PLIES)
  return Math.min(length, MIDDLEGAME_FIRST_PLY + randomInt(last - MIDDLEGAME_FIRST_PLY + 1, random))
}

export interface VisionGameLine {
  /** Null for a generated game. */
  gameId: string | null
  initialFen: string
  movesSan: string[]
  startPly: number
}

type VisionSourceGame = Pick<Game, 'id' | 'rules' | 'initialFen' | 'movesSan' | 'isMine'>

/** A random game to play through, avoiding `excludeIds` while others are left; a generated one
 *  when there are no games. */
export function chooseVisionLine(
  games: VisionSourceGame[],
  mode: VisionMode,
  excludeIds: readonly string[] = [],
  random: Random = Math.random,
): VisionGameLine {
  const minPlies = mode === 'middlegame' ? MIDDLEGAME_MIN_PLIES : 2
  const usable = games.filter(
    (g) => g.isMine && startsFromStandardPosition(g) && (g.movesSan?.length ?? 0) >= minPlies,
  )
  const excluded = new Set(excludeIds)
  const fresh = usable.filter((g) => !excluded.has(g.id))
  const pool = fresh.length > 0 ? fresh : usable
  if (pool.length > 0) {
    const game = pool[randomInt(pool.length, random)]
    const movesSan = game.movesSan ?? []
    return {
      gameId: game.id,
      initialFen: START_FEN,
      movesSan,
      startPly: mode === 'middlegame' ? pickStartPly(movesSan.length, random) : 0,
    }
  }
  let movesSan = randomGameMoves(RANDOM_GAME_PLIES, random)
  // A random game can end in a quick mate, before the middlegame's start ply.
  for (let i = 0; i < GENERATED_GAME_RETRIES && movesSan.length < minPlies; i++) {
    movesSan = randomGameMoves(RANDOM_GAME_PLIES, random)
  }
  return {
    gameId: null,
    initialFen: START_FEN,
    movesSan,
    startPly: mode === 'middlegame' ? Math.min(20, movesSan.length) : 0,
  }
}
