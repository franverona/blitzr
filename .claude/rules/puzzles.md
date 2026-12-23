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
`rating`; the rest are "unrated".
