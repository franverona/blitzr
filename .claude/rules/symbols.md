---
paths:
  - lib/symbol*.ts
  - components/{SymbolTrainer,ResetSymbolStatsButton}.tsx
  - app/*/symbols/**
  - __tests__/symbol*.test.ts
---

# Symbols trainer

`/symbols` (`components/SymbolTrainer.tsx`, pure logic in `lib/symbols.ts`) copies `/vision`'s
shape (`.claude/rules/vision.md`): runs stopped early aren't saved, Today shows a summary
(`symbolSummary()`), runs don't count toward Today's streak.

- `getSymbolQuestions()` builds questions from saved analyses, each finished run is a `symbol_runs`
  row, stats in `lib/symbolStats.ts`. `chooseSymbolQuestions()` picks an answer class first, then a
  ply, so rare answers (`??`, `+−`) come up as often as "fine" and `=`.
- Move ratings use the game page's own tiers and `findGoodMoves()`, so both always agree; `!`/`□`
  are offered only where the eval has `secondBest`, and a forced move (`secondBest: null`, one
  legal move) gets no rate question. Eval answers one band off score 1 of 2 points ("close") and
  don't end a streak.
- A `!`/`□` answer's reveal compares the move with the runner-up (`lib/symbolRunnerUp.ts`). Analyses
  store only the runner-up's score, so never name that move or say what it loses.
- The `side` mode ("Who's better?", the warm-up for `eval`) asks for `white`/`equal`/`black`, its own
  answer ids, so its stats stay apart. Slight edges (`⩲`, `⩱`) are never asked, and grading is exact
  or miss. A side has no glyph (`symbolOf()` is null); the reveal adds the position's real symbol.
- A position question's reveal (never the question: it'd be a hint) says the material balance, and why
  it and the eval disagree when they do (`lib/symbolMaterial.ts`). A best move that captures or
  promotes means the count is mid-exchange, so the position isn't credited then.
- Sets and streaks are untimed; a saved set always has `setSize` answers (`isValidSymbolRun()`).
- Each saved run also stores its answers as `symbol_answers` rows (`asked`, `given`, the run's
  `mode`; `run_id` cascades), at most `SYMBOL_MAX_ANSWERS`; below the cap `isValidSymbolRun()`
  checks they add up to the run's `correct` and `score`. `/symbols/stats` shows per mode what each
  answer was mistaken for (`buildSymbolConfusion()`, `topConfusion()`).
- `/symbols?game=<id>` quizzes one game (the game page's `SymbolsQuizLink`, once it has an
  analysis): `getSymbolQuizGame()` accepts only a standard, non-practice game whose analysis covers
  every ply (`toSymbolSource()`). The set is capped to the positions it has, there are no streaks,
  and its runs aren't saved (so no `symbol_answers` either): a short set would break the `setSize`
  invariant, and replaying one game would inflate bests.
