---
paths:
  - lib/db/**
  - lib/backups.ts
  - lib/analysisSummary.ts
  - lib/dataDir.ts
  - scripts/backup-db.mjs
  - components/BackupButton.tsx
  - __tests__/helpers/testDb.ts
  - __tests__/sqliteRepository.test.ts
  - __tests__/migrate.test.ts
---

# Database, migrations and backups

- **Backends:** SQLite (Kysely + `better-sqlite3`) behind `getRepository()`; libSQL (Turso)
  instead when `TURSO_DATABASE_URL` is set (`TURSO_AUTH_TOKEN` too, for a hosted one), through our
  own dialect over `@libsql/client/web` (`lib/db/sqlite/libsql.ts`; `@libsql/kysely-libsql` pins a
  stale client and its native module). `better-sqlite3` is imported lazily, so a Turso deploy
  never loads it. Same SQL on both: nothing in it may call a JS function (`db.function()`).
- `getRepository()` keeps its instance on `globalThis` but replaces one from an older class, so hot
  reloads of the repository take effect.
- **Migrations** run idempotently in `ensureSchema()` (`lib/db/sqlite/migrate.ts`) — no version
  table. On libSQL, where each statement is a round trip on every cold start, they're skipped while
  `app_state.migrations_hash` matches this build's `BLITZR_MIGRATIONS_HASH`, `migrate.ts`'s own hash
  (`next.config.ts`): nothing to bump, but keep every migration in that file. New columns go through `alter()` after a `PRAGMA table_info` check; it backs up the
  database first (once per server process), except on libSQL (`isRemoteDb()`), where `VACUUM INTO`
  is refused and Turso's 24-hour point-in-time restore stands in: **before merging a schema
  change, run `pnpm backup:hosted` by hand** (hosted, the migration runs on the first request after
  the deploy; `pnpm backup` reads Turso when `TURSO_DATABASE_URL` is set, which `backup:hosted`
  sets from `.env.backup`).
- **Backups on libSQL** (Settings → Data's export, `pnpm backup` with `TURSO_DATABASE_URL`) go
  through `copyLibsqlDatabase()` (`lib/db/sqlite/libsqlCopy.ts`): one read transaction (so a
  read-only token works), rows paged under sqld's 10 MB response cap, written with `node:sqlite`
  (`better-sqlite3` is never loaded hosted) from an `intMode: 'bigint'` client, since
  `node:sqlite` binds every JS number as REAL. The export is gzipped (Vercel's 4.5 MB response
  cap) and un-gzipped by `BackupButton`. The Mac's daily pull (`pnpm backup:hosted`) reads a
  read-only token from `.env.backup`, never `.env.local` (README, Backups).
- **Backups are pruned** per kind by `pruneBackups()` (`lib/backups.ts`): after writing one, the
  migration, `pnpm backup` and an account change or pasted-game removal keep the newest
  `BLITZR_BACKUPS_KEEP` (default 10, `0` keeps all) of `pre-migration-*`, `local-*`
  (`hosted-*` from libSQL) and `pre-account-change-*` respectively (`backupDatabase()`, `lib/db/sqlite/backup.ts`). Only exact
  `<kind>-<ISO stamp>.db` names are ever deleted, never the one just written; a pruning error only
  logs, so it can't block a migration. `pnpm backup` once named local and hosted copies alike,
  `blitzr-<time>.db`: they can't be told apart, so nothing prunes them.
- **Stored per-game facts (#568):** hosted, reading every `game_analysis.evals` from Turso made
  each list slow, and Vercel restarts servers often, so in-memory memos start empty. So
  `analysis_summaries` (`lib/analysisSummary.ts`: own accuracy, mistakes, blunders, drill
  candidate plies and eval after move 12 per analysis) and `game_material` (`piecesReached()`) are
  tables, filled lazily on read in `app/actions.ts` (`cachedAnalysisSummaries()`, `withEndgameGamesMemo()`), never by a
  write path, and stored per chunk of 100, so a fill cut short by a timeout keeps its work. A summary is used only while its `analyzedAt`, move count, color and version match;
  a stale one is recomputed from just its analysis. **Bump `ANALYSIS_SUMMARY_VERSION` or
  `PIECES_REACHED_VERSION`** when what they store changes meaning. Lists read summaries; only the
  evals a page shows are fetched (`getGameAnalyses(ids)`): the drill session's cards, Today's week
  and last game, a `/blunders` range. `/symbols` and all-time `/blunders` still read them all.
- **`drill_reviews`** has one row per graded drill answer, for `/drill`'s recall. It stores days and
  the card type, never the game or card, so the history survives a re-analysis, an account change
  and a pasted-game removal, like the streak's `drill_review_days`. `recordDrillAnswer()` writes it
  in the schedule's transaction; `undoDrillAnswer()` deletes it by id.
- **Search folds:** the games list's `?q=` searches `white_folded`, `black_folded` and
  `note_folded`, copies the repository folds (`foldForSearch()`) whenever it writes their source
  column, since SQLite's `lower()` is ASCII-only and a remote libSQL connection can't call our JS.
  A new write of a username or the note must set its copy too; raw SQL seeds (CI's smoke test)
  fill them with `lower()`.
- **Tests:** the repository and migration tests get their database from `testDb()`
  (`testRawDb()` adds raw SQL, to build the old schemas an upgrade starts from). CI's `libsql` job
  reruns them against a libsql-server container (`BLITZR_TEST_LIBSQL_URL`), where every `testDb()`
  empties the one database, so suites on the shared `repo` come before those opening a fresh one.
  Fake only `Date` there: faking every timer hangs the libSQL client's `fetch`.
