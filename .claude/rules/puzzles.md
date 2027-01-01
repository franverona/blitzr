---
paths:
  - lib/puzzle*.ts
  - components/Puzzle*.tsx
  - app/*/puzzles/**
  - __tests__/puzzle*.test.ts
---

# Puzzles

Authoring rules for lessons and puzzles are in the `lessons` skill: load it before editing them.

**Points** (`lib/puzzlePoints.ts`) are a `puzzle_points` ledger of deltas as applied, clamped so
the total never goes below 0, which makes it a plain `SUM`. Only a puzzle's first solve pays
(`markPuzzleSolved()` checks its `puzzle_progress` insert); every wrong move costs points. On
`/puzzles` the points badge opens a chart of that running sum per day (`cumulativePointsByDay()`,
fetched on open); with an empty ledger (no points yet, or just reset) it's a plain badge.

**Filters** (`lib/puzzleFilters.ts`): `/puzzles`'s URL params are parsed, matched and written back
only there. It's client-safe, so it never imports `lib/puzzleSet.ts`. "Next unsolved" follows every
filter but the status. "Revealed" means revealed and still unsolved, what Today retries: a
`puzzle_reveals` row outlives the solve, so check `puzzle_progress` too. Only Lichess puzzles have a
`rating`; the rest are "unrated". Below `md`, `PuzzleFilters` is a button and a summary, with the
filters in a bottom sheet.

`/puzzles/:id` carries the same params, so Previous/Next, auto-advance and "back to list" stay in the
list it was opened from. A bare URL (Today, bookmarks) means the default filters, i.e. unsolved.
`puzzleNeighbors()` works from the full list, since the open puzzle may stop matching (just solved)
while `PuzzleBoard` is mounted: its neighbours must not change on that refresh.

**Wrong moves** (`lib/puzzleRefutation.ts`): `PuzzleBoard` shows the move, plays the opponent's reply,
then takes both back. It searches in the browser with its own move budget (tens of ms at worst) and
only says what it proved; out of budget, or a move that forces mate as well, means no reason shown.
It names the reply but never the right move: "no hints" is a deliberate rule.
