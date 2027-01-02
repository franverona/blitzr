import type { Generated } from 'kysely'

export interface GamesTable {
  id: string
  url: string
  pgn: string
  moves_san: string | null
  initial_fen: string
  final_fen: string | null
  time_control: string
  time_class: string
  rules: string
  rated: number
  end_time: number
  white_username: string
  white_rating: number | null
  white_result: string
  black_username: string
  black_rating: number | null
  black_result: string
  my_color: string
  my_result: string
  is_mine: number
  favorite: number
  note: string | null
  eco_code: string | null
  eco_name: string | null
  eco_url: string | null
  archive_ym: string
  created_at: string
  site: string
  source_game_id: string | null
  source_ply: number | null
  // foldForSearch() of white_username, black_username, note; written with them.
  white_folded: string
  black_folded: string
  note_folded: string | null
}

export interface SyncStateTable {
  archive_ym: string
  status: string
  game_count: number
  synced_at: string
}

export interface AccountsTable {
  site: string
  username: string
  player_id: number | null
  sync_from: string | null
  added_at: string
}

/** App-wide values, one row each (`onboarding_step`). */
export interface AppStateTable {
  key: string
  value: string
}

export interface RepertoireMovesTable {
  id: string
  color: string
  parent_id: string | null
  ply: number
  move_san: string
  fen: string
  created_at: string
}

export interface GameAnalysisTable {
  game_id: string
  evals: string
  analyzed_at: string
  movetime_ms: number | null
}

export interface AnalysisSummariesTable {
  game_id: string
  analyzed_at: string
  moves_count: number
  my_color: string
  version: number
  accuracy: number | null
  mistakes: number
  blunders: number
  /** JSON `AnalysisSummary['drillPlies']`. */
  drill_plies: string
  opening_eval_cp: number | null
}

export interface GameMaterialTable {
  game_id: string
  moves_count: number
  version: number
  /** JSON object of `piecesReached()`'s entries. */
  reached: string
}

export interface DrillCardsTable {
  game_id: string
  source_type: string
  ply: number
  due_at: string
  interval_days: number
  ease_factor: number
  repetitions: number
  last_reviewed_at: string | null
  created_at: string
}

export interface PuzzleProgressTable {
  puzzle_id: number
  solved_at: string
}

export interface PuzzleRevealsTable {
  puzzle_id: number
  revealed_at: string
}

/** One row per point change; `delta` is as applied, so the total is a plain sum. */
export interface PuzzlePointsTable {
  id: Generated<number>
  puzzle_id: number
  delta: number
  created_at: string
}

export interface LessonProgressTable {
  slug: string
  quiz_completed_at: string | null
  play_won_at: string | null
  /** NULL with `play_won_at` set: won at full strength. */
  play_best_elo: number | null
}

export interface DrillReviewDaysTable {
  /** Local "YYYY-MM-DD". */
  day: string
}

/** One graded drill answer. */
export interface DrillReviewsTable {
  id: Generated<number>
  /** Local "YYYY-MM-DD", like `previous_day`. */
  day: string
  /** When the card was last answered before; null on its first answer. */
  previous_day: string | null
  source_type: string
  correct: number
}

/** One finished /vision run. */
export interface VisionRunsTable {
  id: Generated<number>
  mode: string
  answer: string
  side: string
  time_mode: string
  score: number
  mistakes: number
  duration_ms: number
  created_at: string
}

/** One missed square of a /vision run (only where `missesAreSquares()`). */
export interface VisionMissesTable {
  id: Generated<number>
  run_id: number
  square: string
  /** The side the board was seen from. */
  color: string
}

/** One finished /symbols run. */
export interface SymbolRunsTable {
  id: Generated<number>
  mode: string
  format: string
  set_size: number | null
  score: number
  answered: number
  correct: number
  created_at: string
}

/** One answer of a /symbols run. */
export interface SymbolAnswersTable {
  id: Generated<number>
  run_id: number
  /** The run's mode, so each row reads on its own. */
  mode: string
  asked: string
  given: string
}

export interface DbSchema {
  games: GamesTable
  sync_state: SyncStateTable
  accounts: AccountsTable
  app_state: AppStateTable
  repertoire_moves: RepertoireMovesTable
  game_analysis: GameAnalysisTable
  analysis_summaries: AnalysisSummariesTable
  game_material: GameMaterialTable
  drill_cards: DrillCardsTable
  puzzle_progress: PuzzleProgressTable
  puzzle_reveals: PuzzleRevealsTable
  puzzle_points: PuzzlePointsTable
  drill_review_days: DrillReviewDaysTable
  drill_reviews: DrillReviewsTable
  lesson_progress: LessonProgressTable
  vision_runs: VisionRunsTable
  vision_misses: VisionMissesTable
  symbol_runs: SymbolRunsTable
  symbol_answers: SymbolAnswersTable
}
