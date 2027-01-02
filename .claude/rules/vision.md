---
paths:
  - lib/vision*.ts
  - components/{VisionTrainer,VisionMissHeatmap,ResetVisionStatsButton}.tsx
  - app/*/vision/**
  - __tests__/vision*.test.ts
---

# Board vision

`/vision` (`components/VisionTrainer.tsx`, pure logic in `lib/vision.ts`): eight modes × two answers
(color, attacks and forcing modes have one) × time trial or streak, each finished run a `vision_runs` row (`saveVisionRun()`).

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
- **Weak mode** (`lib/visionWeak.ts`) is square mode with weighted prompts: a mode of its own, so its
  easier-or-harder runs keep their own bests, stats and heatmap. 7 prompts in 10 come from up to ten
  weak squares of the same answer and side (every mode's square misses but color's; attacks and forcing runs are left out too), the rest from
  any other square. Hits aren't stored per square, so a miss halves in weight every 100 prompts
  answered since with that answer and side, and is dropped below 1/4. A square counts once per run:
  weak runs ask it more, which mustn't make it weaker. Under 4 weak squares on a side the run shows,
  Start is disabled: a run on all squares would be saved as a weak one. `getWeakSquares()` reads only
  the last 100 runs. `/vision?mode=&answer=&side=` preselects the setup (`parseVisionSetup()`), as
  the heatmaps' links do.
- **Attacks mode** ("What does it attack?", `randomAttackPrompt()`): click every square the marked
  piece attacks. The last one found moves on by itself, a wrong one is a miss, and "Show the rest"
  (also a miss) is the way out when stuck; how many are left is never said, since counting them is
  the exercise. Clicks on the piece or a found square do nothing. A point is a whole set, so sets
  stay comparable: at most `MAX_ATTACKED_SQUARES`, and pieces are dealt in rounds of one each (no
  king). The rule is chess.js `attackers()`: the first piece in the way counts, either color. All
  the other pieces are the opponent's, so whether a defended piece is "attacked" never comes up. A
  miss is about a piece's reach, not a square, so it saves none and has no heatmap.
- **Forcing mode** ("Checks and captures", `lib/visionForcing.ts`): attacks mode's flow over every
  legal check and capture in a position from the user's games. Answers are moves (piece, then
  destination), not squares, since two pieces can capture on the same one; they're drawn as arrows,
  the SAN listed beside the board. Click only, no dragging, as the moves aren't played. Selecting a
  piece shows no legal-move dots, which would give captures away; any other move, illegal ones
  included, is a miss and says why. A promotion is one answer, in the set if any piece checks.
  En passant needs `captured` (chess.js's `isCapture()` leaves it out) and the last move on the
  board. `getForcingPrompts()` sends 20 positions of 1 to `MAX_FORCING_MOVES` answers, each from
  another game the user played as the chosen side; the clock stops while more load. It saves no
  missed squares.
- Today shows `visionSummary()` (days since the last run, the most-played category's best). Runs
  don't count toward Today's streak: it sits on the Drill card and means days with a drill review.
- **Misses:** each miss's asked-for square (the piece's target) and the side the board was seen
  from are saved as `vision_misses` rows (`run_id` cascades), for `/vision/stats`' heatmaps
  (`buildMissedSquares()`, one per mode, answer and side, since `both` flips the board per prompt).
  Clicking a game mode's move misses a move, not a square, so it saves none
  (`missesAreSquares()`).
