import type { Locale } from './i18n/locale'
import type { SymbolAnswer } from './symbols'

export type MyColor = 'white' | 'black'
export type MyResult = 'win' | 'draw' | 'loss'
export type GameSite = 'chesscom' | 'lichess'

export interface Game {
  id: string
  url: string
  pgn: string
  movesSan: string[] | null
  initialFen: string
  finalFen: string | null
  timeControl: string
  timeClass: string
  rules: string
  rated: boolean
  endTime: number
  whiteUsername: string
  whiteRating: number | null
  whiteResult: string
  blackUsername: string
  blackRating: number | null
  blackResult: string
  myColor: MyColor
  myResult: MyResult
  /** False for a pasted game the user didn't play; it's kept out of every
   *  stat, and `myColor` is just the board orientation. */
  isMine: boolean
  /** Starred by hand in the games list or game page. */
  favorite?: boolean
  /** Written by hand on the game page; absent when empty. */
  note?: string
  ecoCode: string | null
  ecoName: string | null
  ecoUrl: string | null
  archiveYm: string
  createdAt: string
  /** Where it was played; a practice game takes its source game's. */
  site: GameSite
  /** A practice game (`archiveYm: 'practice'`): played against the bot from `ply` of `gameId`.
   *  Kept out of every stat and list but its own. */
  practiceOf?: { gameId: string; ply: number }
}

export const RATED_CLASSES = ['bullet', 'blitz', 'rapid'] as const
/** An account's current rating per time class, where it has one, shown to confirm it's the right one. */
export type AccountRatings = Partial<Record<(typeof RATED_CLASSES)[number], number>>

/** A site's username saved in the database. */
export interface Account {
  site: GameSite
  /** As the site cases it. */
  username: string
  /** Chess.com's numeric id, which survives a rename; null for Lichess, or until fetched. */
  playerId: number | null
  /** "YYYY-MM": sync skips earlier months. Null syncs the account's whole history. */
  syncFrom: string | null
  addedAt: string
}

/** What deleting a set of games takes with it, the practice games played from them included. */
export interface GameDataCounts {
  games: number
  analyses: number
  drillCards: number
  favorites: number
  notes: number
  practiceGames: number
}

export interface ArchiveSyncStatus {
  archiveYm: string
  status: 'complete' | 'partial'
  gameCount: number
  syncedAt: string
}

export interface OpeningStats {
  /** Coach games included; every other number leaves them out. */
  games: number
  wins: number
  draws: number
  losses: number
  whiteGames: number
  whiteScore: number
  blackGames: number
  blackScore: number
  /** Games with an accuracy (analyzed), and their mean own-side accuracy; null with none. */
  analyzedGames: number
  avgAccuracy: number | null
  /** Analyzed games with an `openingEvalCp()`, and its mean; null with none. */
  openingEvalGames: number
  avgOpeningEvalCp: number | null
}

export interface OpeningLine extends OpeningStats {
  ecoName: string
  ecoUrl: string | null
}

export interface OpeningFamily extends OpeningStats {
  ecoCode: string | null
  label: string
  /** The moves all its games open with, set only when another family shares its label. */
  firstMoves: string[] | null
  lines: OpeningLine[]
}

export interface LessonMove {
  san: string
  explanation: Record<Locale, string>
}

/** A hand-authored opening (`lib/openingTheory.ts`), endgame (`lib/endgameTheory.ts`) or
 *  theoretical position (`lib/positionTheory.ts`) lesson. */
export interface Lesson {
  slug: string
  name: Record<Locale, string>
  initialFen: string
  /** Short line from `initialFen`. Endgame lessons run to mate (or promotion). */
  moves: LessonMove[]
  summary: Record<Locale, string>
  sourceUrl: string
  /** The side the lesson is framed around; Quiz mode defaults to it. */
  primaryColor: 'white' | 'black'
  /** What Play counts as a win when it isn't mate, or promotion for a line ending in one. */
  playGoal?: 'promotion' | 'draw'
}

/** A /learn lesson's progress. `playWon.elo` null: won (or held) at full strength. */
export interface LessonProgress {
  quizCompleted: boolean
  playWon: { elo: number | null } | null
}

/** Own games that reached an opening lesson's exact move prefix — see
 *  `countGamesReachingLine()`. */
export interface LessonGameStats {
  games: number
  wins: number
  draws: number
  losses: number
}

/** Own games that reached an endgame or position lesson's pieces (pawns aside) — see
 *  `findGamesReachingMaterial()`. */
export interface LessonEndgameGames extends LessonGameStats {
  recent: { gameId: string; ply: number; opponent: string; endTime: number; myResult: MyResult }[]
}

export type RepertoireColor = 'white' | 'black'

export interface RepertoireNode {
  id: string
  color: RepertoireColor
  parentId: string | null
  ply: number
  moveSan: string
  fen: string
  createdAt: string
}

export interface RepertoireDiffResult {
  /** How many plies of the game matched the repertoire before it left book. */
  inBookPlies: number
  /** 1-indexed ply where the user left their own prepared moves; null if
   *  they never did (an unprepared opponent move doesn't count). */
  deviationPly: number | null
  deviationMove: string | null
  /** The move(s) the repertoire had prepared at the deviation point. */
  expectedMoves: string[] | null
}

export interface BestMove {
  from: string
  to: string
  san: string
  /** The engine's principal variation after this move (SAN). Empty if the PV
   *  was short or the analysis predates this field (the repository fills it in). */
  bestLine: string[]
}

/** Always from White's perspective (normalized from UCI's side-to-move
 *  score). Exactly one of cp/mate is non-null; `bestMove` is null for a
 *  terminal position. */
export interface PositionEval {
  cp: number | null
  mate: number | null
  bestMove: BestMove | null
  /** The engine's second-best line's score, for spotting only moves. Absent on analyses saved
   *  before it was recorded; null when the position had a single legal move. */
  secondBest?: { cp: number | null; mate: number | null } | null
}

/** One line from a MultiPV search, White's perspective. */
export interface EngineLine {
  cp: number | null
  mate: number | null
  move: BestMove
}

export interface GameAnalysis {
  gameId: string
  /** One eval per position; index 0 is the starting position. */
  evals: PositionEval[]
  analyzedAt: string
  /** Undefined for analyses saved before it was recorded. */
  movetimeMs?: number
}

export interface UnanalyzedGame {
  id: string
  initialFen: string
  movesSan: string[]
  gameLabel: string
}

export interface Blunder {
  /** 1-indexed ply of the move that caused the swing. */
  ply: number
  moveSan: string
  evalBefore: PositionEval
  evalAfter: PositionEval
  /** Centipawns lost by the mover; display only. */
  swingCp: number
  /** Win % (0-100) lost by the mover; drives detection and severity. */
  winDrop: number
}

export interface HangingPieceReason {
  kind: 'hanging-piece'
  piece: string
  square: string
  /** Set when the piece is defended but attacked by a cheaper piece (the cheapest one); absent
   *  when it's simply undefended. */
  attacker?: { piece: string; square: string }
}

export interface ForkReason {
  kind: 'fork'
  attackerPiece: string
  attackerSquare: string
  targets: { piece: string; square: string }[]
}

/** Absolute pins only (pinned to the king). */
export interface PinReason {
  kind: 'pin'
  pinnedPiece: string
  pinnedSquare: string
  pinnerPiece: string
  pinnerSquare: string
}

/** A slider attacking two pieces in line; the front one must move, exposing
 *  the back one. */
export interface SkewerReason {
  kind: 'skewer'
  attackerPiece: string
  attackerSquare: string
  frontPiece: string
  frontSquare: string
  backPiece: string
  backSquare: string
}

export type BlunderReason = HangingPieceReason | ForkReason | PinReason | SkewerReason

export interface PieceCount {
  piece: 'q' | 'r' | 'b' | 'n' | 'p'
  count: number
}

/** `lost` is the losing side's and `won` what it got back, less the pieces traded like for like. */
export type MaterialOutcome =
  { lost: PieceCount[]; won: PieceCount[] } | { promoted: PieceCount['piece'] }

/** What a mistake cost by the engine's evals (`detectBlunderLoss()`). `moves` are the mating side's. */
export type BlunderLoss =
  | { kind: 'mate-allowed' | 'mate-missed'; moves: number }
  | ({ kind: 'material' | 'material-missed' } & MaterialOutcome)

/** `side` is the player whose piece is at risk, not the attacker. */
export interface ChecklistFinding {
  side: MyColor
  reason: BlunderReason
}

/** A spot where games left the repertoire tree without a deviation (`findRepertoireGaps()`). */
export interface RepertoireGap {
  /** The moves still in the tree, from the start. */
  line: string[]
  /** What was played next, with nothing in the tree for it. */
  next: string
  games: number
}

/** 'punish': the opponent just blundered and the user's reply let it go. 'mate': the user had a
 *  short forced mate and played a move that no longer mates. */
export type DrillSourceType = 'deviation' | 'blunder' | 'punish' | 'mate'

/** Only the review schedule is stored; the prompt is re-derived from the
 *  source game/repertoire/analysis at drill time (see lib/drill.ts). */
export interface DrillCard {
  gameId: string
  sourceType: DrillSourceType
  ply: number
  dueAt: string
  intervalDays: number
  easeFactor: number
  repetitions: number
  lastReviewedAt: string | null
  createdAt: string
}

export type DrillSchedule = Pick<
  DrillCard,
  'dueAt' | 'intervalDays' | 'easeFactor' | 'repetitions' | 'lastReviewedAt'
>

/** What `undoDrillAnswer()` needs: the schedule before the answer, when the answer was saved and
 *  its `drill_reviews` row. */
export interface DrillUndo {
  previous: DrillSchedule
  reviewedAt: string
  reviewId: number
}

/** One graded answer. Days are local "YYYY-MM-DD"; `previousDay` is null on a card's first. */
export interface DrillReview {
  day: string
  previousDay: string | null
  sourceType: DrillSourceType
  correct: boolean
}

export interface DrillRecall {
  sourceType: DrillSourceType
  correct: number
  total: number
}

export interface BlunderGroupStat {
  key: string
  label: string
  count: number
  /** Over real cp swings only; null if every blunder involved a forced mate. */
  avgSwingCp: number | null
}

/** One color or time class: own blunders over its analyzed games, and the score over all of it. */
export interface BlunderRateStat {
  key: string
  /** Analyzed games. */
  games: number
  blunders: number
  /** Every game, analyzed or not. */
  played: number
  /** A win 1, a draw ½, over `played`. */
  score: number
}

export interface WorstBlunder {
  gameId: string
  gameLabel: string
  /** The game's starting position, for move numbers. */
  initialFen: string
  myColor: MyColor
  ply: number
  moveSan: string
  swingCp: number
  winDrop: number
  evalBefore: PositionEval
  evalAfter: PositionEval
  moveDescription: string
  /** null when no simple tactical pattern explains it. */
  reason: BlunderReason | null
  /** What it cost by the engine; the stats by reason don't count it. */
  loss: BlunderLoss | null
  /** The position the blunder was played from; null if the game's moves don't replay. */
  fenBefore: string | null
}

export interface GameAccuracy {
  accuracy: number
  mistakes: number
  blunders: number
}

export interface AccuracyTrendPoint {
  gameId: string
  /** Unix seconds. */
  endTime: number
  accuracy: number
  /** Own side, as the game's move quality counts them. */
  blunders: number
  gameLabel: string
}

export interface BlunderStats {
  totalGames: number
  analyzedGames: number
  totalBlunders: number
  /** The opponent's blunders the user could reply to, and how many replies were near-best. */
  punish: { chances: number; punished: number }
  byOpening: BlunderGroupStat[]
  byPiece: BlunderGroupStat[]
  /** By `detectBlunderReason()` kind, with 'none' when no simple pattern explains it. */
  byReason: BlunderGroupStat[]
  /** Opening, middlegame, endgame (`gamePhase()`), in that order. */
  byPhase: BlunderGroupStat[]
  /** By the share of the starting clock left before the move; empty without clocked games. */
  byClock: BlunderGroupStat[]
  /** By the seconds spent on the move, in the same games as `byClock`. */
  byThinkTime: BlunderGroupStat[]
  /** White, then Black; only colors with a game. */
  byColor: BlunderRateStat[]
  /** By `Game.timeClass`, most played first. */
  byTimeClass: BlunderRateStat[]
  worst: WorstBlunder[]
  /** Oldest first, one point per analyzed game in scope. */
  trend: AccuracyTrendPoint[]
  /** `findThrownWins()`: drawn or lost after reaching a winning position, newest first. */
  thrownWins: ThrownWin[]
  /** `buildCastlingStats()`: over every game in scope, analyzed or not. */
  castling: CastlingGroup[]
}

export type CastlingBucket = 'early' | 'later' | 'never'

export interface CastlingGroup {
  key: 'other' | 'coach'
  /** `score`: a win 1, a draw ½, over `games`; null with too few. */
  buckets: { key: CastlingBucket; games: number; score: number | null }[]
}

export interface ThrownWin {
  gameId: string
  gameLabel: string
  initialFen: string
  myColor: MyColor
  result: 'draw' | 'loss'
  /** Position index (0 = start) where the user's win chance peaked; the move before it is `moveSan`. */
  peakPly: number
  moveSan: string | null
  peakEval: PositionEval
  /** The user's own move (1-indexed ply) after the peak that lost the most win chance. */
  throwPly: number | null
  throwSan: string | null
}

export interface DrillPrompt {
  gameId: string
  sourceType: DrillSourceType
  ply: number
  fen: string
  color: MyColor
  /** Deviation cards accept any prepared reply; blunder cards the engine's
   *  move, or another move `isNearBestMove()` accepts. */
  correctMoves: string[]
  /** Saved eval of `fen`, for grading other moves; null on deviation cards. */
  evalBefore: PositionEval | null
  /** Punish cards: what the opponent's blunder allowed, if a simple pattern explains it. Optional
   *  so a session stored before it existed still resumes. */
  opponentMistake?: BlunderReason | null
  /** The opponent's move into `fen`, highlighted on the board. Optional like `opponentMistake`. */
  lastMove?: { from: string; to: string } | null
  gameLabel: string
  opponentUsername: string
  /** Null until fetched, and if Chess.com has none or the fetch failed. */
  opponentAvatarUrl: string | null
  /** The game's note, if it has one. */
  gameNote?: string
  /** Only when retrying one game's mistakes: the move played and its `?`/`??` tier. */
  mistake?: { san: string; tier: MistakeTier }
}

export type MistakeTier = 'mistake' | 'blunder'

/** /vision: name the square (any, or mostly the most missed), move a lone piece, play a game's moves from its notation, tell a
 *  square's color from its name, find every square a piece attacks, or every check and capture. */
export type VisionMode =
  'squares' | 'weak' | 'piece' | 'game' | 'middlegame' | 'color' | 'attacks' | 'forcing'
/** `time`: most correct in 30 s; `streak`: the first miss ends the run. */
export type VisionTimeMode = 'time' | 'streak'
/** `both` (not in game modes): each prompt picks a side at random. Color mode is always
 *  `white`. */
export type VisionSide = 'white' | 'black' | 'both'
/** `click`: the prompt names a square, found on the board; `type`: the board shows it, its name is
 *  typed. Color mode, answered on two buttons, and attacks and forcing modes are always `click`. */
export type VisionAnswer = 'click' | 'type'

export interface VisionRunInput {
  mode: VisionMode
  answer: VisionAnswer
  side: VisionSide
  timeMode: VisionTimeMode
  score: number
  mistakes: number
  durationMs: number
  /** The square asked for, once per miss. Empty in game modes, unless typing, and in attacks and forcing modes. */
  missedSquares: VisionMissedSquare[]
}

/** `color`: the side the board was seen from, so a flipped board's misses stay apart. */
export interface VisionMissedSquare {
  square: string
  color: 'white' | 'black'
}

export interface VisionRun extends Omit<VisionRunInput, 'missedSquares'> {
  id: number
  createdAt: string
}

/** One missed square, with the mode of the run it was missed in. */
export interface VisionMiss extends VisionMissedSquare {
  mode: VisionMode
  answer: VisionAnswer
}

/** /symbols: rate a played move (`!` … `??`), say who's better, or evaluate a position (`=` … `+−`). */
export type SymbolMode = 'rate' | 'side' | 'eval'
/** `set`: a fixed number of questions; `streak`: until the first miss. Both untimed. */
export type SymbolFormat = 'set' | 'streak'

export interface SymbolRunInput {
  mode: SymbolMode
  format: SymbolFormat
  /** A set's length; null for a streak. */
  setSize: number | null
  score: number
  answered: number
  /** Exact answers; an eval question answered one band off scores but isn't counted here. */
  correct: number
  /** Each answer in order, up to `SYMBOL_MAX_ANSWERS`. */
  answers: SymbolAnswerRecord[]
}

/** One answered question: the right answer and the one picked. */
export interface SymbolAnswerRecord {
  asked: SymbolAnswer
  given: SymbolAnswer
}

/** One saved answer, with the mode of its run. */
export interface SymbolAnswerRow extends SymbolAnswerRecord {
  mode: SymbolMode
}

export interface SymbolRun extends Omit<SymbolRunInput, 'answers'> {
  id: number
  createdAt: string
}
