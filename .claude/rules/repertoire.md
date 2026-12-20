---
paths:
  - lib/repertoire*.ts
  - components/Repertoire*.tsx
  - app/*/repertoire/**
  - __tests__/repertoire*.test.ts
---

# Repertoire

**Export:** `repertoirePgn()` (`lib/repertoirePgn.ts`, via `exportRepertoirePgn()`) writes one
color's tree as a PGN: the earliest-added sibling is the main line, the rest RAV variations. Nodes
are replayed from the start, so one that no longer replays is dropped with its subtree, and a
transposition appears under each branch. `[Orientation]` sets a Lichess study's board side.
