---
paths:
  - lib/vision*.ts
  - components/{VisionTrainer,VisionMissHeatmap,ResetVisionStatsButton}.tsx
  - app/*/vision/**
  - __tests__/vision*.test.ts
---

# Board vision

`/vision` (`components/VisionTrainer.tsx`, pure logic in `lib/vision.ts`): five modes × two answers
(color mode has one) × time trial or streak, each finished run a `vision_runs` row (`saveVisionRun()`).

- **A run stopped early isn't saved** (a streak ends only on a miss), so a saved time trial's
  `durationMs` is exactly its length: that's how stats and bests keep 30 s, 1 min and 3 min apart
  without a column of their own.
- **Game modes** replay a game from `getVisionGame()` (a generated one with no synced games); the
  user plays only their side, prompted as SAN in the locale's letters whatever the notation
  setting, and a run rolls into the next game when one ends. The clock starts once the first game
  has loaded and stops while the next one loads; `listVisionSourceGames()` reads only the columns
  `chooseVisionLine()` needs.
- Time trials open with a 3-2-1 countdown (streaks skip it); square and piece modes tick a hit and
  cross a miss.
- **Answer** (`vision_runs.answer`, a category of its own in stats and bests): `click` finds the
  named square on the board; `type` reverses it: the board shows a square, a lone piece's move or a
  game's move (from/to highlighted) and the user types the destination (`SquareInput`, sent on two
  characters). Coordinates are hidden and the board takes no input. Typing names every move of a
  game, both sides', so there's no opponent step; `shownPly` is one past `game.ply`, the move
  named.
- **Color mode** ("Light or dark?") has its own buttons and keys, so `answersFor()` and `sidesFor()`
  leave it one of each: runs are saved as `click` from `white`, and the setup hides both options.
  The board has both square colors alike until a miss, which shows the real ones with a ring
  (never a tint: the color is the answer). Guessing is right half the time, so a time trial's score
  is hits minus misses, never below 0 (`visionScore()`). `randomColorSquare()` doesn't cap runs of
  one color: a cap would give the next answer away.
- Today shows `visionSummary()` (days since the last run, the most-played category's best). Runs
  don't count toward Today's streak: it sits on the Drill card and means days with a drill review.
- **Misses:** each miss's asked-for square (the piece's target) and the side the board was seen
  from are saved as `vision_misses` rows (`run_id` cascades), for `/vision/stats`' heatmaps
  (`buildMissedSquares()`, one per mode, answer and side, since `both` flips the board per prompt).
  Clicking a game mode's move misses a move, not a square, so it saves none
  (`missesAreSquares()`).
