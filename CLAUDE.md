# Blitzr — Claude Code instructions

## What this is

A single-user chess repertoire trainer built from the owner's own Chess.com and Lichess games. Public
and open-source, but scoped for one person: local by default, or hosted for that one person on
Vercel + Turso behind a password (#568, README "Hosting"). No accounts, no multi-user support.
Local stays the default: nothing hosted changes behaviour unless its env vars are set.

Built incrementally, one feature or fix at a time — don't scaffold speculative future work.

## Stack

- **Next.js** App Router with Server Actions (`'use server'`)
  — newer than model training data; check `node_modules/next/dist/docs/` before using an API
- **SQLite** (Kysely + `better-sqlite3`) behind `getRepository()` (`lib/db/`); **libSQL** (Turso)
  instead when `TURSO_DATABASE_URL` is set (`TURSO_AUTH_TOKEN` too, for a hosted one), through our
  own dialect over `@libsql/client/web` (`lib/db/sqlite/libsql.ts`; `@libsql/kysely-libsql` pins a
  stale client and its native module). `better-sqlite3` is imported lazily, so a Turso deploy
  never loads it. Same SQL on both: nothing in it may call a JS function (`db.function()`).
- **Tailwind CSS v4**, **TypeScript**
- **chess.js** for PGN/move validation, **react-chessboard** (v5, `options` prop API) for boards
- **react-hot-toast** for toasts, rendered with our own classes by `components/Toast.tsx`
- **Stockfish** (`stockfish` npm package, WASM "lite single-threaded" build) in a browser Web Worker

`pnpm-workspace.yaml`'s `allowBuilds` lists the only dependencies pnpm may run install scripts for:
`unrs-resolver` (behind `eslint-config-next`). `better-sqlite3` is `false`: it ships a prebuilt
binary, and building it would need node-gyp for nothing. `public/stockfish/` comes from our own
`postinstall` (`scripts/setup-stockfish.mjs`), and `pnpm build` runs it again: Vercel restores a
cached `node_modules`, so its install skips `postinstall` and the deploy would have no engine. A new
dependency that builds on install needs adding.

Node is 22.18+ (`.nvmrc`, `engines`, the `preinstall` guard). `engines` is `^22.18.0`, not `>=`, or
Vercel would follow it to the next major. `@types/node` stays on the same
major, so tsc rejects APIs Node 22 lacks; Dependabot ignores its majors. CI's `node-floor` job runs
on exactly 22.18.0, since `.nvmrc` tracks the newest 22.x. Bump all of them together.

## Where things live

- `app/actions.ts` — every Server Action: all DB reads/writes and sync/analysis triggers.
- `lib/` — pure logic (aggregations, drill, tactics, repertoire diff), one test file each.
  `lib/chesscom/`, `lib/lichess/` (API clients), `lib/stockfish/` (UCI wrapper), `lib/db/`.
- `components/` — `styles.ts` holds shared class helpers (no `'use client'`, so Server Components
  can import it).
- `proxy.ts` — 403 unless `Host` is loopback or in `BLITZR_ALLOWED_HOSTS`; the login for the
  latter; per-request CSP nonce; redirects `/` to the first sidebar section.
- `app/layout.tsx` holds only `<html>`/`<body>`, fonts and the theme; the app shell (providers,
  sidebar, onboarding) is `app/(app)/layout.tsx`, over every page but `/login`. It's
  `force-dynamic`, so `next build` never renders a page against the database (hosted, Turso). Unmatched URLs hit
  `app/(app)/[...missing]` so their 404 keeps the shell.
- `instrumentation.ts` — runs once at server start: warms the Chess.com avatar
  (`lib/chesscom/CLAUDE.md`).
- `scripts/` — postinstall, `pnpm backup`, the puzzle importers, `check-defenses.mjs`,
  `check-lessons.mjs` (Lichess tablebase), and `stockfish.mjs` (native Stockfish, for the defence importer and checker).

`data/` (database, backups, `polgar-mates.json`) and `public/stockfish/` are created at
install/runtime and gitignored. `BLITZR_DATA_DIR` moves `data/` (`lib/dataDir.ts`). Scripts load
`.env.local`, then `.env`, themselves (`process.loadEnvFile`), since only Next does it for the app.

## Key conventions

- **Comments are terse** — only where needed, stating what's really important (a non-obvious why,
  a gotcha), never restating the code.
- **Server Actions** for all DB reads/writes and triggers — no API routes. They're plain POST
  endpoints, so an action storing a client-built payload checks it first (`lib/validate.ts`), and
  replays moves server-side rather than trusting client SAN/FEN. Locally they have no auth: they
  rely on both servers binding `127.0.0.1` and on `proxy.ts` rejecting any other `Host` (DNS
  rebinding sends a matching `Origin`, which Next's CSRF check accepts).
- **Hosted (#568):** a `BLITZR_ALLOWED_HOSTS` host needs the `__Host-blitzr-session` cookie
  (`lib/auth.ts`: HMAC-signed expiry, 30 days, `BLITZR_SESSION_SECRET`) on every request but
  `GET /login`, `/_next/static/*` and `/icon.svg`; else a page redirects to `/login` and anything
  else (a `Next-Action` POST) gets 401. Missing or malformed auth vars refuse every request there
  (fail closed). Login and logout are plain form POSTs **handled in `proxy.ts`**, never Server
  Actions: an action POST can carry any action's id to any path, so none can be exempted. The
  password is checked as SHA-256 against `BLITZR_AUTH_PASSWORD_HASH` (a slow hash would spend
  Vercel's CPU quota on every guess). CI's "Smoke test (hosted)" covers all of it.
- **No page can be framed** (`X-Frame-Options: DENY`, `frame-ancestors 'none'`): a framed page's
  clicks would reach Server Actions with Blitzr's own `Origin`.
- **CSP** is set per request in `proxy.ts`; scripts need its nonce. A new external sound, script or
  font needs adding there; images already allow any `https:`.
- **Domain types are camelCase** (`lib/types.ts`), **DB columns snake_case** (`lib/db/types.ts`);
  the repository maps between them. Never leak snake_case past it.
- **Migrations** run idempotently in `ensureSchema()` (`lib/db/sqlite/migrate.ts`) — no version
  table. New columns go through `alter()` after a `PRAGMA table_info` check; it backs up the
  database first (once per server process), except on libSQL (`isRemoteDb()`), where `VACUUM INTO`
  is refused and Turso's 24-hour point-in-time restore stands in: **before merging a schema
  change, run `pnpm backup:hosted` by hand** (hosted, the migration runs on the first request after
  the deploy; `pnpm backup` reads Turso when `TURSO_DATABASE_URL` is set, which `backup:hosted`
  sets from `.env.backup`). `getRepository()` keeps its instance on `globalThis`
  but replaces one from an older class, so hot reloads of the repository take effect.
- **Backups on libSQL** (Settings → Data's export, `pnpm backup` with `TURSO_DATABASE_URL`) go
  through `copyLibsqlDatabase()` (`lib/db/sqlite/libsqlCopy.ts`): one read transaction (so a
  read-only token works), rows paged under sqld's 10 MB response cap, written with `node:sqlite`
  (`better-sqlite3` is never loaded hosted) from an `intMode: 'bigint'` client, since
  `node:sqlite` binds every JS number as REAL. The export is gzipped (Vercel's 4.5 MB response
  cap) and un-gzipped by `BackupButton`. The Mac's daily pull (`pnpm backup:hosted`) reads a
  read-only token from `.env.backup`, never `.env.local` (README, Backups).
- **Stored per-game facts (#568):** hosted, reading every `game_analysis.evals` (~5 MB) from Turso
  made each list slow, and Vercel restarts servers often, so in-memory memos start empty. So
  `analysis_summaries` (`lib/analysisSummary.ts`: own accuracy, mistakes, blunders and drill
  candidate plies per analysis) and `game_material` (`piecesReached()`) are tables, filled lazily
  on read in `app/actions.ts` (`cachedAnalysisSummaries()`, `withEndgameGamesMemo()`), never by a
  write path. A summary is used only while its `analyzedAt`, move count, color and version match;
  a stale one is recomputed from just its analysis. **Bump `ANALYSIS_SUMMARY_VERSION` or
  `PIECES_REACHED_VERSION`** when what they store changes meaning. Lists read summaries; only the
  evals a page shows are fetched (`getGameAnalyses(ids)`): the drill session's cards, Today's week
  and last game, a `/blunders` range. `/symbols` and all-time `/blunders` still read them all.
- **Backups are pruned** per kind by `pruneBackups()` (`lib/backups.ts`): after writing one, the
  migration, `pnpm backup` and an account change or pasted-game removal keep the newest
  `BLITZR_BACKUPS_KEEP` (default 10, `0` keeps all) of `pre-migration-*`, `blitzr-*` and
  `pre-account-change-*` respectively (`backupDatabase()`, `lib/db/sqlite/backup.ts`). Only exact `<kind>-<ISO stamp>.db` names are ever
  deleted, never the one just written; a pruning error only logs, so it can't block a migration.
- **Aggregations, repertoire diffing and blunder detection are pure functions**, not repository
  methods — backend-agnostic and unit-testable.
- **Repertoire export:** `repertoirePgn()` (`lib/repertoirePgn.ts`, via `exportRepertoirePgn()`)
  writes one color's tree as a PGN: the earliest-added sibling is the main line, the rest RAV
  variations. Nodes are replayed from the start, so one that no longer replays is dropped with its
  subtree, and a transposition appears under each branch. `[Orientation]` sets a Lichess study's
  board side.
- **Layout:** page content sits in a `max-w-7xl` wrapper. Every board is capped by viewport height
  at `lg+` (`max-w-[min(<width>,calc(100dvh-<N>rem))]`, `N` = that page's chrome) so it fits a 13"
  laptop — adding content above/below a board means re-measuring `N`. The game page has no header
  row: `BoardView`'s `boardTop`/`boardBottom` hold the player strips and `sidebarHeader` the meta
  line. Lesson and puzzle pages likewise put their title and actions atop the sidebar. Button rows
  sharing space with localized labels need `flex-wrap`.
- **Phones:** below `md` the sidebar is hidden and `MobileTabBar` (fixed at the bottom) takes its
  place, with a scroll-away logo row atop `<main>`; `<main>` is `px-3` below `sm` and pads its bottom for the bar. Boards stack above their
  sidebar there, so `BoardView`'s `navControls` slot (`BoardNavControls`) sticks to the bottom of
  the screen below `lg`; its negative offsets start inside `<main>`'s bottom padding. `/games` shows
  `GameCard`s below `md` instead of the table, and sorts from the filters panel. Hide keyboard hints
  on touch with `pointer-coarse:hidden`. Toasts sit top-center there, clear of both bars.
  `viewport-fit=cover` means safe-area insets are ours to pad: `<body>`'s sides, the bottom bars.
- **Shared UI before new class strings:** `PageHeader`, `Dialog`, `Badge`, `Card` /
  `SectionLabel`, `TableShell`, `IconButton`, `ErrorText`, `Spinner`, `Select`, `Tabs`
  (`orientation="vertical"` for a side rail, as on `/settings`), `FocusRow`, and the helpers in `components/styles.ts`. Toasts: pass an `id` so a newer one from the same source replaces the last.
- **Every `<dialog>` is a `Dialog`** (named by its `<h2>` via `useId()`); the caller owns the `ref`
  and `showModal()`.
- **Light/dark theme:** `blitzr-theme` cookie (default `dark`), read in `app/layout.tsx` to set
  `.dark` before first paint. Every component needs an explicit light class alongside its `dark:`
  one. `EvalBar` is deliberately not themed. Light surfaces (cards, tables, panels) are `bg-white`
  with `border-zinc-300 shadow-sm` on the `zinc-100` canvas, paired with `dark:shadow-none`; muted
  light text is no fainter than `text-zinc-500`. A light class with no `dark:` partner applies in
  both themes, so changing one means adding the old value as its `dark:` class.
- **Per-viewer settings** live in `SettingsProvider`, each in a `blitzr-*` cookie read in
  `app/(app)/layout.tsx` — cookies, not localStorage, because react-chessboard's square colors are
  inline-style props and must be right on first render. **Cookie names are duplicated as literals**
  in `layout.tsx` and the client modules — a constant exported from a `'use client'` module reads as
  `undefined` in a Server Component. One lives outside it: the drill's auto-advance checkbox
  writes `blitzr-drill-auto-advance` itself (`DrillSession.tsx`), read in `app/(app)/drill/page.tsx`.
- **Sidebar sections** come from `NAV_KEYS` (`lib/sidebar.ts`) in the order and visibility saved in
  `blitzr-sidebar` (Settings → Sidebar, dragged with dnd-kit); hidden ones sit under "More", which
  opens on a hidden page. A new page needs `NAV_KEYS` and `NAV_HREFS` entries and a `NAV_ICONS` one
  (`NavLinks.tsx`); saved layouts get it appended at the end. On phones, the first four shown are
  `MobileTabBar`'s tabs and the rest (then the hidden ones, Settings, accounts) sit in its "More"
  sheet (`Dialog` `placement="bottom"`). Today lives at `/today`: `/` has no
  page, `proxy.ts` redirects it to the first section shown (`homeHref()`), since a page's
  `redirect()` under the root `loading.tsx` would only redirect client-side.
- **`BoardProvider`'s `myColor`** is the user's side. Never read `boardOrientation` as "my color" —
  it's only the view, so a flip button can't change whose moves count.
- **A component seeding state from props (`useState(initialX)`) needs `key={id}`** wherever it can
  receive a different record. Exceptions re-sync from props during render: the games list's filter
  form (so its side panel stays open) and `GameAnalysisProvider` (a bulk run saving the open game).
- **react-chessboard:** a unique `options.id` (`useId()`) when two boards share a page; arrows are
  keyed by start/end square only, so dedupe them. `showNotation` is always `false`
  (`BoardCoordinates` draws them outside, in a gutter narrower below `sm`; a sibling like `EvalBar`
  then needs `mb-5 sm:mb-7`).
- **`BoardNavControls`** binds its keys globally, ignoring form fields and `<dialog>`s.
- **Move sounds, site favicons and piece sets** are hotlinked from the sites' CDNs (not
  redistributed; most Lichess piece sets aren't MIT-compatible). A piece image that fails falls
  back to react-chessboard's built-in piece (`components/pieceSets.tsx`), checked on mount too,
  since a server-rendered `<img>` can fail before hydration attaches `onError`.
- **Beginner jargon is explained in place** (`<abbr title>` tooltips, `EvalHelp`), not removed.
- **Docs:** update README.md alongside this file.

## Sites and ingestion

Every game has a `site` (`chesscom` | `lichess`). `siteAccount(site)` / `siteUsername(site)`
(`lib/config.ts`, async, `cache()`d per request) read the `accounts` table, the only source:
`CHESSCOM_USERNAME` / `LICHESS_USERNAME` are no longer read. **At least one site is required**, else
every route renders only onboarding. An account's `sync_from` (`YYYY-MM`) keeps
`listPendingArchives()` off earlier months; a stored Chess.com account missing `player_id` gets it
on its next sync. `lookupAccount()` checks a name's format (`isValidUsername()`) and that the
account exists, returning the site's own casing (#569).

- **Settings → Accounts** (`AccountSettings`, `AccountChangeDialog`) adds, changes or removes a
  site. `planAccountChange()` (`app/actions.ts`) runs for the preview and again for the change,
  never trusting the client; the change refuses if its plan differs from the one the dialog showed
  (`seen`), as a lookup failing only the second time would turn "same" into a silent wipe.
  `detectAccountChange()`: the same name in any casing, or Chess.com's same `player_id`, is a
  **rename** (`renameSiteAccount()` rewrites the name in the site's games, which stay); anything
  else, or a removal, deletes the site's synced games and `sync_state` in one transaction after a
  backup (`replaceSiteAccount()`; analyses, drill cards and practice games cascade). Without both
  ids it's `unknown` and the user picks, defaulting to "different". A site with synced games but no
  row (synced from an env var, before accounts were stored) takes the old name from its newest game
  (`latestSyncedUsername()`). New or replaced accounts sync six months back; "Sync older games" only
  moves `sync_from` back. Pasted games are never touched: Settings → Data removes them
  (`removeManualGames()`).
- **Onboarding** (`components/Onboarding.tsx`) replaces the app shell, on any route and with no
  sidebar or auto-sync, while no site has a username (from Welcome) or `app_state.onboarding_step`
  is set and not `done` (resuming there; `onboardingView()`). `app/(app)/layout.tsx` mounts the providers
  around both, so a sync started there keeps running in `SyncProvider` once the app takes over.
  Steps: welcome, accounts (`checkOnboardingAccount()` as typed, with avatar and ratings;
  `saveOnboardingAccounts()` saves all or none and is refused once any site has a username,
  re-checked in its transaction, as later changes belong to Settings → Accounts). A site whose games
  were synced before accounts were stored (the upgrade path) gets Settings' rename-or-replace, shown
  under the field (`existing`, with the same `unknown` choice) and checked against `seen`. The save
  stores `preferences` only if no step is stored, so a finished onboarding stays `done`. Then
  preferences (`AppearanceControls`, shared with Settings), first sync (`SyncProgress`), what's
  next. `setOnboardingStep()` only moves forward. Server Actions run one at a time, so finishing can
  wait for a sync month in flight.
- **The sync lock:** Accounts' buttons are disabled while a sync or "Analyze all" runs, and
  `syncArchive()` re-reads the account uncached (`readSiteAccount()`) before saving, so a month
  fetched for the old account can't land after the wipe; a month before the account's `sync_from`
  (listed in another tab before a replace) is skipped.

- Sync is client-driven, month by month, serially (`listArchivesToSync()`, then
  `syncArchiveMonth()`). A failed month doesn't stop the rest: `SyncProvider` keeps each month's
  status (`months`) for `SyncProgress`, which offers a Retry, and the next sync picks it up anyway.
  `sync_state` marks months
  `complete`/`partial`; the current month (and the previous, for a day) is always re-fetched.
  Auto-sync on open is `SyncProvider` (`BLITZR_AUTO_SYNC_MINUTES`, `0` turns it off).
- A sync first runs `importPgnInbox()`: since Nov 2026 Chess.com's API leaves out "Play vs Coach"
  games (only reachable logged in, which we don't automate), so the site's archive downloads
  (`chess_com_games_*.pgn`) in `BLITZR_PGN_INBOX` are imported as pasted games, deduped by
  `findDuplicateGame()` (they have no `Link`, so it compares `EndDate`/`EndTime`), and each file is
  deleted once imported, or renamed to `*.imported` if any game was skipped as a duplicate.
  Hosted there's no folder: "Add game by PGN" imports the same file (`importPgnBatch()`), split in
  the browser (`splitPgnGames()`) and sent `PGN_BATCH_MAX_GAMES` games per call, each at most
  `PGN_MAX_LENGTH`, to stay under a Server Action's 1 MB body; both paths share `saveNewGames()`.
  Polgár mates (`data/polgar-mates.json`) are local only too: hosted has no set.
- **Variants aren't supported:** `syncArchive()` drops any game that isn't `isStandardChess()`
  (Chess960 included), "Add game by PGN" refuses one, and `ensureSchema()` deletes any left from
  before. Daily games are kept. Opening features also need `startsFromStandardPosition()` (a
  Lichess "From Position" game is standard rules from a FEN).
- Per-site API quirks live in `lib/chesscom/CLAUDE.md` and `lib/lichess/CLAUDE.md`.

## Games that aren't synced

- **Manual games** (`parseManualGame()`, "Add game by PGN") get a random UUID and
  `archiveYm: 'manual'`, so sync never overwrites them; `findDuplicateGame()` checks duplicates by
  the site's game id or by players + moves. **"Not me"** (`isMine: false`) games are skipped by
  every stat, the repertoire diff and the result/color filters.
- **Practice games** (vs the bot, `lib/practiceGame.ts`) are rebuilt server-side from the moves
  the client sends. **They count nowhere**: `listAllGames()` and `listGames()` leave them out, and
  every stat reads through those two — never read `games` around them. A practice game can't be
  practiced from.
- Only manual and practice games can be deleted; FKs cascade to analysis and drill cards.
- **Favorites** are a `games.favorite` column, set only by `setGameFavorite()`: `upsertGames()`'s
  conflict update leaves it alone, so a sync keeps the star. Practice games can't be starred.
- **Notes** (`games.note`, null when empty) work the same way: set only by `setGameNote()` (checked
  by `isValidGameNote()`, `GAME_NOTE_MAX_LENGTH`), kept by a sync, none on practice games. Drill
  cards show it only once answered, since a note on what went wrong can give the move away. The
  games list's `?q=` search matches note text as well as the opponent, and `?note=1` keeps games
  with one. It searches `white_folded`, `black_folded` and `note_folded`, copies the repository
  folds (`foldForSearch()`) whenever it writes their source column, since SQLite's `lower()` is
  ASCII-only and a remote libSQL connection can't call our JS. A new write of a username or the
  note must set its copy too; raw SQL seeds (CI's smoke test) fill them with `lower()`.

## Engine analysis

- Stockfish runs **client-side only**; Server Actions only persist results. Evals are normalized
  to White's perspective. `findBlunders()` and `lib/moveQuality.ts` share the blunder cutoff;
  `blunderSeverity()` is a separate scale.
- **Annotation symbols:** `evalSymbol()` (`=` … `+−`) uses `EVAL_BANDS_CP`, so it agrees with
  `describeEval()`. Batch analysis runs MultiPV 2 to store the runner-up's score as `secondBest`
  (absent on older analyses, null for a single legal move); `findGoodMoves()` gives `!`/`□` when
  the played best move's runner-up was at least a mistake, skipping decided positions and
  recaptures. `⨁` is `timeTroublePlies()`. The annotated PGN carries them as NAGs, a position's
  only where its band changes.
- Bulk "Analyze all" state lives in `BulkAnalysisProvider` (root layout) so a run survives
  navigation; cancel is checked between games.
- Tactical explanations (`lib/tactics.ts`, `lib/hangingPiece.ts`) are deliberately narrow:
  one-ply lookback, no exchange evaluation, absolute pins only.
- **Threat highlights:** `BoardView` marks squares and draws arrows for `buildPositionChecklist()`
  (`lib/checklist.ts`): hanging pieces, forks, skewers and pins against each side in the shown
  game position, at most 3 per side. It's static detection, no engine, so "Hide engine hints"
  doesn't hide it; it's all hidden while exploring (#562).
- **Re-analyzing a game can reset its drill progress:** another strength can shift which plies
  count as blunders, and the deck sync deletes cards whose ply no longer qualifies. Accepted.
- The game page's summary (`buildGameStory()`) words positions in `describeEval()`'s bands
  (`EVAL_BANDS_CP`), so it agrees with the text under the board, but counts a mistake or blunder as
  a turning point only if it changes the coarser `TURN_GROUP`, so slips that stay winning don't pad it.
- Building positions replays the game, so per-phase stats run only in the game page, not
  across every game on `/blunders` (#304). An endgame lesson's "your games" line and Today's endgame
  suggestion do replay games, so `findGamesReachingMaterial()` prunes by final material and
  `app/actions.ts` memoizes each game's `piecesReached()`, stored in `game_material` (see "Stored
  per-game facts"). Likewise
  `buildBlunderStats()` takes a `BlunderFactsMemo` (`blunderFactsMemo` there): each of your
  blunders' positions, reason and phase, per game, recomputed when its `analyzedAt`, color or move
  count changes. Replaying was 5 s of all-time `/blunders`' 5.2 s (#568); a cold server still pays
  it once. A change to what a fact holds needs no invalidation: a deploy restarts the server.
- `/blunders` opens on the last week, since all time recomputes every stat over every game and
  made a bare visit slow. All time is `?range=all`. Today's weak spot covers the same week, so
  its link agrees.
- `useLiveAnalysisContext()` returns an empty default without a provider, so `/learn` can render
  `BoardView` without an engine. Explore mode is never persisted.

## Puzzles and lessons

Authoring rules are in the `lessons` skill (`.claude/skills/lessons/`); load it before editing
lessons or puzzles.

**Points** (`lib/puzzlePoints.ts`) are a `puzzle_points` ledger of deltas as applied, clamped so
the total never goes below 0, which makes it a plain `SUM`. Only a puzzle's first solve pays
(`markPuzzleSolved()` checks its `puzzle_progress` insert); every wrong move costs points.
On `/puzzles` the points badge opens a chart of that running sum per day (`cumulativePointsByDay()`,
fetched on open); with an empty ledger (no points yet, or just reset) it's a plain badge.

## Board vision

`/vision` (`components/VisionTrainer.tsx`, pure logic in `lib/vision.ts`): four modes × two answers
× time trial or streak, each finished run a `vision_runs` row (`saveVisionRun()`). A run stopped early isn't
saved (a streak ends only on a miss), so a saved time trial's `durationMs` is exactly its length:
that's how stats and bests keep 30 s, 1 min and 3 min apart without a column of their own. Game
modes replay a game from `getVisionGame()` (a generated one with no synced games); the user plays
only their side, prompted as SAN in the locale's letters whatever the notation setting, and a run
rolls into the next game when one ends. The clock starts once the first game has loaded and stops
while the next one loads; `listVisionSourceGames()` reads only the columns `chooseVisionLine()`
needs. Time trials open with a 3-2-1 countdown (streaks skip it); square and piece modes tick a hit
and cross a miss.
**Answer** (`vision_runs.answer`, a category of its own in stats and bests): `click` finds the named
square on the board, as above; `type` reverses it: the board shows a square, a lone piece's move or
a game's move (from/to highlighted) and the user types the destination (`SquareInput`, sent on two
characters). Coordinates are hidden and the board takes no input. Typing names every move of a
game, both sides', so there's no opponent step; `shownPly` is one past `game.ply`, the move named.
Today shows `visionSummary()` (days since the last run, the most-played category's best). Runs
don't count toward Today's streak: it sits on the Drill card and means days with a drill review.
Each miss's asked-for square (the piece's target) and the side the board was seen from are saved
as `vision_misses` rows (`run_id` cascades), for `/vision/stats`' heatmaps (`buildMissedSquares()`,
one per mode, answer and side, since `both` flips the board per prompt). Clicking a game mode's move
misses a move, not a square, so it saves none (`missesAreSquares()`).

## Symbols trainer

`/symbols` (`components/SymbolTrainer.tsx`, pure logic in `lib/symbols.ts`) copies `/vision`'s
shape: `getSymbolQuestions()` builds questions from saved analyses, each finished run is a
`symbol_runs` row, stats in `lib/symbolStats.ts`. `chooseSymbolQuestions()` picks an answer class
first, then a ply, so rare answers (`??`, `+−`) come up as often as "fine" and `=`. Move ratings use
the game page's own tiers and `findGoodMoves()`, so both always agree; `!`/`□` are offered only
where the eval has `secondBest`, and a forced move (`secondBest: null`, one legal move) gets no rate
question. Eval answers one band off score 1 of 2 points ("close") and don't end a streak. Sets and
streaks are untimed; a run stopped early isn't saved, so a saved set always has `setSize` answers
(`isValidSymbolRun()`). Today shows `symbolSummary()`, like `visionSummary()`; runs don't count
toward Today's streak.
Each saved run also stores its answers as `symbol_answers` rows (`asked`, `given`, the run's
`mode`; `run_id` cascades), at most `SYMBOL_MAX_ANSWERS`; below the cap `isValidSymbolRun()` checks
they add up to the run's `correct` and `score`. `/symbols/stats` shows per mode what each answer
was mistaken for (`buildSymbolConfusion()`, `topConfusion()`); runs from before the table have none.
`/symbols?game=<id>` quizzes one game (the game page's `SymbolsQuizLink`, once it has an analysis):
`getSymbolQuizGame()` accepts only a standard, non-practice game whose analysis covers every ply
(`toSymbolSource()`). The set is capped to the positions it has, there are no streaks, and its runs
aren't saved (so no `symbol_answers` either): a short set would break the `setSize` invariant, and
replaying one game would inflate bests.

## i18n

English and Spanish via `NEXT_PUBLIC_LOCALE` (rebuild to change). `es` is typed against
`typeof en`, so missing keys fail `tsc`. SAN, square names and `ecoName` are never translated in
data; only display localizes piece letters (`localizeSan()`), when the "Letters" notation setting
is on: `PieceMoveLabel` for a lone move, `useFormatSan()` for SAN inside text (the "better was"
line, its plan, the game summary), which `describeBetterMove()` takes as `formatSan`. So
`/blunders` gets `fenBefore` and builds that line client-side. `/vision`'s move prompts always do.
User-facing errors come from the dictionary, and Server Actions **return** them
(`{ ok: false, error }`) rather than throw, since Next redacts thrown messages in production.

## Testing

**Vitest** (`pnpm test`), in `__tests__/`, one file per `lib/` module, against fixtures — no DB,
network or browser, except the SQLite repository and migration tests. Worker-driven code isn't
unit-tested; its pure parsers are. Those two files get their database from `testDb()`
(`__tests__/helpers/testDb.ts`; `testRawDb()` adds raw SQL, to build the old schemas an upgrade
starts from): CI's `libsql` job reruns them against a libsql-server container
(`BLITZR_TEST_LIBSQL_URL`), where every `testDb()` empties the one database, so suites on the
shared `repo` come before those opening a fresh one. Fake only `Date` there: faking every timer
hangs the libSQL client's `fetch`.

## Before considering a feature or fix done

```bash
pnpm format:check
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
```

CI (`.github/workflows/ci.yml`) also smoke-tests `pnpm start`. A page that throws still answers 200
(`loading.tsx` streams), so it greps the server log for `⨯`. It loads every `lib/` file a script
imports under plain Node, whose type stripping rejects enums, parameter properties and imports
without `.ts` (all of which tsc allows). The `node-floor` job reruns install, tests and those
imports on Node 22.18.0. The smoke test seeds rows for the pages it checks (a vision miss, a symbol
run, an analyzed game): a page whose data path needs rows needs a seed and a `check`.

## Running

```bash
pnpm dev                          # development, localhost only like start
pnpm build && pnpm start -p 9877  # production, localhost only (pm2 manages this, see README)
```

**`pnpm build` corrupts a running `pnpm dev`'s Turbopack cache** (they share `.next/`), so the
dev server silently serves stale code. Restart it after building.

## Git workflow

- **Never commit to `main`.** Branch, commit, `gh pr create`.
- **Conventional commits** (`feat:`, `fix:`, `chore:`, `style:`, lowercase) for commit messages
  (enforced by commitlint) and PR titles (linted by `pr-title.yml`, since squash merges use them).
