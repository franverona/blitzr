// Colors react-chessboard needs as plain CSS strings rather than Tailwind
// classes. `--color-accent` in app/globals.css is the class-side equivalent.

export interface BoardColorPreset {
  id: 'green' | 'brown' | 'blue' | 'purple' | 'teal' | 'slate' | 'grey'
  dark: string
  light: string
  /** The hint/vision target square: blue where the board isn't, orange where it is. */
  hint: string
}

const HINT_BLUE = 'rgba(14, 165, 233, 0.5)'
const HINT_ORANGE = 'rgba(249, 115, 22, 0.6)'

export const BOARD_COLOR_PRESETS: BoardColorPreset[] = [
  { id: 'green', dark: '#769656', light: '#eeeed2', hint: HINT_BLUE },
  { id: 'brown', dark: '#b58863', light: '#f0d9b5', hint: HINT_BLUE },
  { id: 'blue', dark: '#80a1b5', light: '#d5e0e6', hint: HINT_ORANGE },
  { id: 'purple', dark: '#8877b3', light: '#e6e1f5', hint: HINT_ORANGE },
  { id: 'teal', dark: '#4f8a8b', light: '#dbe9e6', hint: HINT_ORANGE },
  { id: 'slate', dark: '#5f6d82', light: '#ccd4df', hint: HINT_ORANGE },
  { id: 'grey', dark: '#8f8f8f', light: '#dedede', hint: HINT_BLUE },
]

/** Falls back to green for a missing or invalid value. */
export function getBoardColorPreset(id: string | undefined): BoardColorPreset {
  return BOARD_COLOR_PRESETS.find((preset) => preset.id === id) ?? BOARD_COLOR_PRESETS[0]
}

export const REVEAL_ARROW_COLOR = 'rgba(234, 179, 8, 0.9)'

export const LAST_MOVE_SQUARE_COLOR = 'rgba(250, 204, 21, 0.4)'

/** Shorter than react-chessboard's 300ms default: a captured piece stays
 *  visible under its capturer until the slide finishes. */
export const BOARD_ANIMATION_DURATION_MS = 150

/** Rose ("at risk"), distinct from the reveal-arrow amber since both can show. */
export const CHECKLIST_ARROW_COLOR = 'rgba(244, 63, 94, 0.9)'
export const CHECKLIST_SQUARE_COLOR = 'rgba(244, 63, 94, 0.35)'

export const GAME_END_SQUARE_COLORS = {
  loss: CHECKLIST_SQUARE_COLOR,
  flag: CHECKLIST_SQUARE_COLOR,
  win: 'rgba(16, 185, 129, 0.35)',
  draw: 'rgba(161, 161, 170, 0.35)',
}

/** Board orientation for lessons and puzzles; 'auto' is the side that plays. */
export type TrainingOrientation = 'auto' | 'white' | 'black'
export const TRAINING_ORIENTATIONS: TrainingOrientation[] = ['auto', 'white', 'black']

/** How move lists show pieces: glyphs, or the UI language's letters. */
export type MoveNotation = 'figurine' | 'letters'
export const MOVE_NOTATIONS: MoveNotation[] = ['figurine', 'letters']

export function getMoveNotation(raw: string | undefined): MoveNotation {
  return raw === 'letters' ? raw : 'figurine'
}

/** Board piece sets: react-chessboard's built-in one, or one hotlinked from Lichess's CDN. */
export const PIECE_SETS = [
  'default',
  'merida',
  'alpha',
  'chessnut',
  'california',
  'fantasy',
  'staunty',
] as const
export type PieceSet = (typeof PIECE_SETS)[number]

export function getPieceSet(raw: string | undefined): PieceSet {
  return PIECE_SETS.find((set) => set === raw) ?? 'default'
}

/** `piece` is react-chessboard's key, e.g. `wN`, which is also Lichess's file name. */
export function pieceImageUrl(set: Exclude<PieceSet, 'default'>, piece: string): string {
  return `https://lichess1.org/assets/piece/${set}/${piece}.svg`
}

export function getTrainingOrientation(raw: string | undefined): TrainingOrientation {
  return raw === 'white' || raw === 'black' ? raw : 'auto'
}

export function resolveOrientation(
  setting: TrainingOrientation,
  sideToPlay: 'white' | 'black',
): 'white' | 'black' {
  return setting === 'auto' ? sideToPlay : setting
}

/** Auto-play step interval (ms). Fast stays above BOARD_ANIMATION_DURATION_MS. */
export const PLAY_SPEEDS = { slow: 1000, normal: 500, fast: 250 } as const
export type PlaySpeed = keyof typeof PLAY_SPEEDS

export function getPlaySpeed(raw: string | undefined): PlaySpeed {
  return raw && Object.hasOwn(PLAY_SPEEDS, raw) ? (raw as PlaySpeed) : 'normal'
}

/** Blue, apart from the reveal amber: the move to judge on /symbols, shown with the engine's. */
export const JUDGED_MOVE_ARROW_COLOR = 'rgba(59, 130, 246, 0.85)'

/** <body>'s zinc-950 / zinc-100 as hex, for the browser's own bars. */
export const THEME_BACKGROUND = { dark: '#09090b', light: '#f4f4f5' }
