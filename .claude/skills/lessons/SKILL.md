---
name: lessons
description: Rules for adding or editing /learn lessons (opening, endgame, position) and puzzles. Use before touching lib/openingTheory.ts, lib/endgameTheory.ts, lib/positionTheory.ts, lib/puzzleSet.ts, lib/mateProblems.ts or the puzzle import scripts.
---

- Puzzles are hardcoded (`lib/puzzleSet.ts`, server only); client code imports only
  `lib/mateProblems.ts`, so the puzzle data never ships to the browser. Ids key `puzzle_progress`,
  so the import scripts keep existing ids when re-run.
- **Polgár puzzles are local only** (copyrighted): `scripts/import-polgar-mates.mjs` writes the
  gitignored `data/polgar-mates.json`.
- Lesson content is hand-authored (`lib/openingTheory.ts`, `lib/endgameTheory.ts`,
  `lib/positionTheory.ts`); `/learn`'s Defenses tab is the opening lessons framed for Black.
- Play's goal is mate, promotion, or a lesson's `playGoal` (a draw to hold). It's
  offered in either color (`swapColors()`); Study and Quiz aren't, since their text names squares.
- `lesson_progress` is keyed by slug (keep slugs stable) and stores the quiz and the strongest
  Play win; a lesson is done with both (openings: the quiz).
- Read every `sourceUrl` live before citing it. **Summaries are paraphrased, never copied**
  (Wikibooks is CC BY-SA, this repo is MIT).
- A new endgame or position line passes `node scripts/check-lessons.mjs <slug>` (tablebase,
  ≤ 7 pieces; network, so not in CI).
