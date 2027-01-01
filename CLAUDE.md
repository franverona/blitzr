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
- **SQLite** (Kysely + `better-sqlite3`) behind `getRepository()` (`lib/db/`), or **libSQL**
  (Turso) when `TURSO_DATABASE_URL` is set. Same SQL on both: nothing in it may call a JS function
  (`db.function()`).
- **Tailwind CSS v4**, **TypeScript**, **chess.js** for PGN/move validation, **react-chessboard**
  (v5, `options` prop API), **react-hot-toast**
- **Stockfish** (WASM) in a browser Web Worker
- Node 22.18+, pnpm

## Where things live

- `app/actions.ts` — every Server Action: all DB reads/writes and sync/analysis triggers.
- `lib/` — pure logic (aggregations, drill, tactics, repertoire diff), one test file each.
  `lib/chesscom/`, `lib/lichess/` (API clients), `lib/stockfish/` (UCI wrapper), `lib/db/`.
- `components/` — `styles.ts` holds shared class helpers.
- `proxy.ts` — host check, hosted login, CSP nonce. `app/route.ts` redirects `/`.
- `app/layout.tsx` is only `<html>`/`<body>`; the app shell is `app/(app)/layout.tsx`.
- `instrumentation.ts` — runs once at server start: warms the Chess.com avatar.
- `scripts/` — postinstall, `pnpm backup`, the puzzle importers, `check-defenses.mjs`,
  `check-lessons.mjs` (Lichess tablebase), and `stockfish.mjs` (native Stockfish, for the defence
  importer and checker).

`data/` (database, backups, `polgar-mates.json`) and `public/stockfish/` are created at
install/runtime and gitignored. `BLITZR_DATA_DIR` moves `data/` (`lib/dataDir.ts`). Scripts load
`.env.local`, then `.env`, themselves (`process.loadEnvFile`), since only Next does it for the app.

## Scoped rules

Details for one area live in `.claude/rules/`, loaded when a file of that area is read. A change
made only in `app/actions.ts` loads none of them: read the matching one first.

- `accounts-sync.md` — accounts, onboarding, sync, PGN inbox, manual games
- `analysis.md` — Stockfish, blunders, annotation symbols, threat highlights, `/blunders`
- `database.md` — migrations, libSQL, backups, stored per-game facts, search folds, DB tests
- `hosting-auth.md` — host check, hosted login, CSP, framing, time zone (`BLITZR_TIME_ZONE`)
- `puzzles.md` — points ledger (authoring: the `lessons` skill)
- `repertoire.md` — repertoire PGN export
- `symbols.md`, `vision.md` — the two trainers
- `toolchain.md` — Node version, pnpm install scripts, Stockfish setup, CI smoke test
- `ui.md` — layout, phones, theme, settings cookies, sidebar, shared components, boards

Per-site API quirks live in `lib/chesscom/CLAUDE.md` and `lib/lichess/CLAUDE.md`.

## Key conventions

- **Comments are terse** — only where needed, stating what's really important (a non-obvious why,
  a gotcha), never restating the code.
- **Server Actions** for all DB reads/writes and triggers — no API routes. They're plain POST
  endpoints, so an action storing a client-built payload checks it first (`lib/validate.ts`), and
  replays moves server-side rather than trusting client SAN/FEN. They have no auth of their own
  (`hosting-auth.md`).
- **Domain types are camelCase** (`lib/types.ts`), **DB columns snake_case** (`lib/db/types.ts`);
  the repository maps between them. Never leak snake_case past it.
- **Aggregations, repertoire diffing and blunder detection are pure functions**, not repository
  methods — backend-agnostic and unit-testable.
- **UI:** shared components before new class strings, every `<dialog>` a `Dialog`, and every light
  class paired with a `dark:` one (`ui.md`).
- **`BoardProvider`'s `myColor`** is the user's side. Never read `boardOrientation` as "my color" —
  it's only the view, so a flip button can't change whose moves count.
- **A component seeding state from props (`useState(initialX)`) needs `key={id}`** wherever it can
  receive a different record (exceptions in `ui.md`).
- **Beginner jargon is explained in place** (`<abbr title>` tooltips, `EvalHelp`), not removed.
- **Docs:** update README.md alongside this file and the rules.

## Games

Every game has a `site` (`chesscom` | `lichess`). **At least one site account is required**, else
every route renders only onboarding.

- **Practice games** (vs the bot, `lib/practiceGame.ts`) are saved only when the user presses "Save
  game" at the end, never on their own, and rebuilt server-side from the moves the client sends.
  **They count nowhere**: `listAllGames()` and `listGames()` leave them out, and every stat reads
  through those two — never read `games` around them. A practice game can't be practiced from,
  starred or noted.
- **"Not me"** (`isMine: false`) games are skipped by every stat, the repertoire diff and the
  result/color filters.
- **Variants aren't supported** (Chess960 included); daily games are kept. Opening features also
  need `startsFromStandardPosition()` (a Lichess "From Position" game is standard rules from a FEN).
- **Favorites** (`games.favorite`, `setGameFavorite()`) and **notes** (`games.note`, null when
  empty, `setGameNote()`, checked by `isValidGameNote()`, `GAME_NOTE_MAX_LENGTH`) are set only by
  those actions: `upsertGames()`'s conflict update leaves them alone, so a sync keeps them. Drill
  cards show a note only once answered, since it can give the move away. The games list's `?q=`
  matches note text as well as the opponent, and `?note=1` keeps games with one.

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
network or browser, except the SQLite repository and migration tests (`database.md`). Worker-driven
code isn't unit-tested; its pure parsers are.

## Before considering a feature or fix done

```bash
pnpm format:check
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
```

CI also smoke-tests `pnpm start` against seeded rows: a page whose data path needs rows needs a seed
and a `check` (`toolchain.md`).

## Running

```bash
pnpm dev                          # development, localhost only like start
pnpm build && pnpm start -p 9877  # production, localhost only
```

**`pnpm build` corrupts a running `pnpm dev`'s Turbopack cache** (they share `.next/`), so the
dev server silently serves stale code. Restart it after building.

## Git workflow

- **Never commit to `main`.** Branch, commit, `gh pr create`.
- **Conventional commits** (`feat:`, `fix:`, `chore:`, `style:`, lowercase) for commit messages
  (enforced by commitlint) and PR titles (linted by `pr-title.yml`, since squash merges use them).
