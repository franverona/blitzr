---
paths:
  - lib/stockfish/**
  - lib/{analysis,blunders,blunderLoss,castling,moveQuality,tactics,hangingPiece,checklist,gameStory,annotatedPgn,material,endgameGames,drill}.ts
  - components/{GameAnalysisPanel,LiveAnalysis,LiveAnalysisPanel,BulkAnalysisProvider,BulkAnalysisIndicator,BulkAnalyzeButton,EvalGraph,EvalBar,BlunderStats,CastlingHabits,MoveQualityBadge,BoardContext}.tsx
  - app/*/blunders/**
  - __tests__/{analysis,blunders,blunderLoss,castling,moveQuality,tactics,hangingPiece,checklist,gameStory,annotatedPgn,material,endgameGames,drill}.test.ts
---

# Engine analysis

- Stockfish runs **client-side only** (`stockfish` npm package, WASM "lite single-threaded" build,
  in a Web Worker); Server Actions only persist results. Evals are normalized to White's
  perspective. `findBlunders()` and `lib/moveQuality.ts` share the blunder cutoff;
  `blunderSeverity()` is a separate scale.
- **Annotation symbols:** `evalSymbol()` (`=` … `+−`) uses `EVAL_BANDS_CP`, so it agrees with
  `describeEval()`. Batch analysis runs MultiPV 2 to store the runner-up's score as `secondBest`
  (absent on older analyses, null for a single legal move); `findGoodMoves()` gives `!`/`□` when
  the played best move's runner-up was at least a mistake, skipping decided positions and
  recaptures. `⨁` is `timeTroublePlies()`. The annotated PGN carries them as NAGs, a position's
  only where its band changes.
- Bulk "Analyze all" state lives in `BulkAnalysisProvider` (`app/(app)/layout.tsx`) so a run
  survives navigation; cancel is checked between games.
- Tactical explanations (`lib/tactics.ts`, `lib/hangingPiece.ts`) are deliberately narrow:
  one-ply lookback, no exchange evaluation, absolute pins only.
- **What a blunder cost** (`lib/blunderLoss.ts`): a mate allowed or missed, else material, from the
  stored evals and lines only. Material is compared with the position before the mistake, and says
  nothing unless the line ends quietly and the eval drop agrees. `explainBlunder()` words it with
  the tactical reason. It isn't a `BlunderReason`, so `/blunders`' reason counts don't include it.
- **Threat highlights:** `BoardView` marks squares and draws arrows for `buildPositionChecklist()`
  (`lib/checklist.ts`): hanging pieces, forks, skewers and pins against each side in the shown
  game position, at most 3 per side. It's static detection, no engine, so "Hide engine hints"
  doesn't hide it; it's all hidden while exploring (#562).
- **Re-analyzing a game can reset its drill progress:** another strength can shift which plies
  count as blunders, and the deck sync deletes cards whose ply no longer qualifies. Accepted.
- **`/drill?game=<id>`** retries your `?`/`??` moves in one game (`findRetryPlies()`, by
  `summarizeMoveQuality()`'s tiers) in the same `DrillSession`, with `retryGameId`. It must stay
  ungraded (no cards, no review or its day) and read only that game: `getRetrySession()` never calls
  `reconcileDrillCards()`.
- **Recall** (`drillRecall()`) counts only answers to a card last answered on an earlier local day, so
  "Shuffle and restart" repeats don't; a miss's ungraded second try writes no row at all.
- The game page's summary (`buildGameStory()`) words positions in `describeEval()`'s bands
  (`EVAL_BANDS_CP`), so it agrees with the text under the board, but counts a mistake or blunder as
  a turning point only if it changes the coarser `TURN_GROUP`, so slips that stay winning don't pad
  it.
- **Replaying is expensive:** per-phase stats run only in the game page, not across every game on
  `/blunders` (#304). An endgame lesson's "your games" line and Today's endgame suggestion do
  replay games, so `findGamesReachingMaterial()` prunes by final material and `app/actions.ts`
  stores each game's `piecesReached()` in `game_material` (see `.claude/rules/database.md`).
  Likewise `buildBlunderStats()` takes a `BlunderFactsMemo` (`blunderFactsMemo` there): each of
  your blunders' positions, reason and phase, per game, recomputed when its `analyzedAt`, color or
  move count changes. A change to what a fact holds needs no invalidation: a deploy restarts the
  server.
- **Castling habits** (`lib/castling.ts`) covers every game in the range, analyzed or not. Games
  under 20 own moves are left out of every bucket, and coach games are their own group: mostly
  wins, they'd hide the pattern in the rest. A bucket needs 10 games for a score, a group two
  such buckets to show, so the default week usually has none.
- `/blunders` opens on the last week, since all time recomputes every stat over every game and
  made a bare visit slow. All time is `?range=all`. Today's weak spot covers the same week, so its
  link agrees.
- `useLiveAnalysisContext()` returns an empty default without a provider, so `/learn` can render
  `BoardView` without an engine. Explore mode is never persisted.
