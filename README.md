<div align="center">

<img src="./app/icon.svg" alt="Blitzr logo" width="64" height="64" />

<h3>Blitzr</h3>

Train on your own blunders, not generic puzzles — a local chess trainer built from your real Chess.com and Lichess games.

</div>

## What this is

A **personal side project**, not a product: it runs for one person, against that person's
Chess.com and/or Lichess history. By default on your own machine; optionally hosted for yourself
on Vercel and Turso, behind a password (see [Hosting](#hosting-vercel--turso)). Either way there are
no accounts and no multi-user support.

**Blitzr is unaffiliated with Chess.com and Lichess** and doesn't use their names, logos or marks in
any way that implies endorsement.

## Features

- **Sync** from Chess.com's [Published-Data API](https://www.chess.com/news/view/published-data-api)
  and the [Lichess API](https://lichess.org/api) (either or both), plus adding any game by PGN
- **Games list** with search by opponent or note text, filters (result, color, rated, site, time
  class, accuracy, favorites, games with a note) and sorting by date, rating, accuracy or errors
- **Game page**: replay with player strips and clocks, in-browser Stockfish analysis (blunders with
  plain-English explanations: the tactic, or the mate or material it cost; move quality, accuracy by
  phase, eval graph, a written summary), standard annotation symbols on both sides' moves (`!`, `□`, `?!`, `?`, `??`, `⨁` for
  time trouble) and evals (`=`, `⩲`, `±`, `+−`…) with a legend, threat highlights (hanging pieces,
  forks, pins and skewers on the board, shown even with engine hints hidden), live engine lines,
  free exploration, playing any position out against Stockfish (~800–2500 Elo), a note of your own
  that a re-sync keeps, and a symbols quiz on the game once it's analyzed. On a phone the board
  stays in view: moves run on one row under it, and the game's details, engine lines and summary
  open on demand
- **Openings** by ECO and a **repertoire** you build, with deviation detection and a quiz.
  Each opening shows your results, accuracy and average evaluation after move 12, which tells an
  opening that goes wrong from one you lose later (games against the Chess.com coach only count in
  the number of games).
  **Download PGN** / **Copy PGN** export each color's tree as one PGN with side lines as
  variations, for a Lichess study or a chess program (and a readable backup of the repertoire,
  which re-syncing can't rebuild)
- **Drill**: spaced-repetition cards from your deviations, blunders, missed punishments and missed
  mates, showing the game's note once you've answered and, after a right answer, the line that
  follows (each reply marked when it was forced), so a lucky guess still shows why it works. An
  analyzed game's **Summary** also links to a retry of your `?` and `??` moves in that game only,
  which saves nothing and leaves your cards alone. Drill also shows your 30-day recall per type:
  how often you got a card right when it came back on a later day, once a type has 10 such answers
- **Blunders**: cross-game stats (by opening, piece, tactic, phase, clock), won positions you didn't
  win, your score by when you castled (by move 10, later or never, in games of 20+ moves, with coach
  games apart), and a trend of your accuracy or blunders per game; opens on the last week (all time
  is one click away)
- **Learn**: opening, endgame and classic-position lessons with study, quiz and play-it-out modes
  (endgames and positions can be played out as either color)
- **Puzzles**: mate-in-N and defence puzzles (you play your moves, the opponent's replies play
  themselves; a wrong move shows the reply that refutes it, then is taken back), with a points total (+10 per mate move on a
  puzzle's first solve, −5 per wrong move, never below 0) shown while solving, on the puzzle list
  (click it for a chart of the total at the end of each day you played) and on Today. The list
  filters by progress (including those whose solution you revealed and haven't solved since), side,
  goal, mate length and difficulty (bands of Lichess rating; the others are unrated). Previous/Next and
  auto-advance stay within those filters (unsolved puzzles by default)
- **Board vision**: drills for reading the board — find a named square, move a lone piece to a
  square, or play your side of one of your games (from the start or mid-game) from each move's
  notation. Or the other way round: the board shows a square, a piece's move or each move of one
  of your games, and you type the square's name (coordinates hidden). Or tell whether a named square
  is light or dark, on buttons or keys (in a time trial each mistake takes a point away). Or practise
  your weak squares: like finding or naming a square, but asking mostly the ones you've missed lately
  (also linked from the heatmaps). Or click every square a piece attacks, with other pieces in its
  way. Or find every check and capture you have in a position from your own games. Time trial (30 s, 1 min or 3 min, after a 3-2-1 countdown) or streak (one miss ends it); every run played to its end is saved,
  with best, recent average and a score chart per mode and type on `/vision/stats`, plus a heatmap
  of the squares you miss most (all but playing a game's moves, what a piece attacks, and checks and captures), one board per side you viewed it from
  (resettable there or in Settings → Data)
- **Symbols**: practise reading annotation symbols on positions from your own analyzed games —
  rate a played move (`!`, `□`, fine, `?!`, `?`, `??`), mark a position (`=`, `⩲`, `±`, `+−`…), or
  warm up by just saying who's better: White, Black or neither (slight edges are left out),
  with the engine's answer, the evals and its best move shown after each one, plus the material count
  for a position, or how far the next-best move falls short for a `!` or `□`. Untimed sets of 10 or 20, or a streak; finished runs are saved, with stats on `/symbols/stats`, including what you pick
  instead of each right answer (e.g. how often you mark a blunder `??` as dubious `?!`, counted
  from runs finished since it was added), resettable there or in Settings → Data. A game's
  **Symbols quiz** link runs a set on that game's positions only (capped to what it has, no
  streaks, not saved to stats)
- **Screen stays on** while you're on a drill, a puzzle, Board vision, Symbols or a game against
  Stockfish, so a phone doesn't lock while you think (needs HTTPS or
  localhost, and a browser with the Screen Wake Lock API)
- **Today**: what's due, what's unanalyzed, how last week went, and when you last trained board
  vision and symbols, with your best in the mode you play most of each
- **Settings**: theme, board colors, piece set, coordinates, notation, sounds, auto-play speed,
  analysis strength, hiding engine hints (eval bar, best-move arrow), lesson and puzzle board
  orientation, drill size, auto-advancing puzzles, the sidebar's order (drag to reorder; the first
  section is where Blitzr opens) and which sections it shows (hidden ones move under "More").
  They're saved in the database, so every device shares them (an open tab picks up another
  device's change on reload, or the next time something is saved in it). The sidebar's arrow collapses it
  to icons, remembered per browser. On a phone the sidebar becomes a bottom tab bar: the first four sections shown are its tabs, the rest
  sit under "More". It's hidden on a game's page and in Learn, Drill, Puzzles, Vision and Symbols,
  where a button at the top opens the sections instead. Also backups, resetting puzzle progress, vision stats and symbol stats. English and Spanish UI.

## Screenshots

![A game page with analysis](docs/screenshots/game.png)

![The Today page](docs/screenshots/today.png)

![The games list](docs/screenshots/games.png)

## Getting started

Needs Node 22 (22.18 or later; `.nvmrc`).

```bash
npm install -g pnpm
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The first run walks you through setup: your
Chess.com and/or Lichess username (checked against the site, with your avatar and ratings), how boards
look, and a first sync of your last six months of games, with progress per site and month (a failed
month can be retried, and the rest keep going). Leaving midway resumes where you left off. Later syncs
only fetch incomplete months, and run on their own when you open Blitzr an hour after the last one.

Other settings come from the environment: copy `.env.example` to `.env.local`, which documents
them (`NEXT_PUBLIC_LOCALE=es` for Spanish, `BLITZR_DATA_DIR`, `BLITZR_AUTO_SYNC_MINUTES`,
`BLITZR_PGN_INBOX`, `BLITZR_BACKUPS_KEEP`, `BLITZR_TIME_ZONE`).

**Upgrading from env usernames:** `CHESSCOM_USERNAME` / `LICHESS_USERNAME` are no longer read, so an
install that used them opens the first-run steps once. Enter the same usernames: the account that
synced your games keeps them, with the whole history (another one replaces them, after a backup, as
in Settings). Then delete the two variables.

**Settings → Accounts** adds the other site, changes or removes one, and syncs older games (a new
account syncs its last six months). A changed username that's the same account renamed keeps
your games; another account replaces that site's synced games (after a backup, with the counts shown
first). Pasted games stay until you remove them in Settings → Data.

### Backups

The database is `data/blitzr.db` (or under `BLITZR_DATA_DIR`). Your repertoire, drill schedules and
progress can't be rebuilt by re-syncing, so back up before updating: `pnpm backup` (writes
`data/backups/local-<time>.db`) or Settings → Data → **Download backup**. A schema change also saves
`data/backups/pre-migration-<time>.db` first, and an account change or pasted-game removal
`pre-account-change-<time>.db`. Only the newest 10 of each kind (counted separately) are kept: writing a new one deletes the oldest of its
kind. Set `BLITZR_BACKUPS_KEEP` to change the count (`0` keeps them all). Other files in the folder
are never touched, so rename a backup (e.g. `keep-….db`) to keep it for good. That includes
`blitzr-<time>.db`, the name `pnpm backup` used to give local and hosted copies alike: delete those
yourself once you don't need them. To restore a local backup, stop Blitzr, delete
`data/blitzr.db-wal` and `data/blitzr.db-shm` if present, and replace `data/blitzr.db`.

#### Hosted (Turso)

With `TURSO_DATABASE_URL` set, both copy the libSQL database instead (`VACUUM INTO` doesn't work
over the network, so it's read table by table in one read transaction, a consistent snapshot).
Turso's free plan only keeps 24 hours of point-in-time restore, so keep a daily history on your
own machine:

1. Make a **read-only** token for the database: `turso db tokens create <db> --read-only`. The
   read-write token lives only in Vercel, so a leak from the laptop can't change the hosted data.
2. Put it in `.env.backup` at the repo root (gitignored), **not** `.env.local`, which would point
   `pnpm dev` at the hosted database:

   ```bash
   TURSO_DATABASE_URL=libsql://<db>-<org>.turso.io
   TURSO_AUTH_TOKEN=<read-only token>
   BLITZR_BACKUPS_KEEP=30
   ```

3. `pnpm backup:hosted` (`node --env-file=.env.backup scripts/backup-db.mjs`) writes
   `data/backups/hosted-<time>.db`, pruned apart from local backups. Run it daily with a launchd
   agent, `~/Library/LaunchAgents/com.blitzr.backup.plist` (use your own paths; `which node` gives
   the first; it calls node directly, since launchd's `PATH` has no pnpm), then
   `launchctl load ~/Library/LaunchAgents/com.blitzr.backup.plist`:

   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
   <plist version="1.0">
   <dict>
     <key>Label</key><string>com.blitzr.backup</string>
     <key>WorkingDirectory</key><string>/path/to/blitzr</string>
     <key>ProgramArguments</key>
     <array>
       <string>/path/to/node</string>
       <string>--env-file=.env.backup</string>
       <string>scripts/backup-db.mjs</string>
     </array>
     <key>StartCalendarInterval</key>
     <dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>0</integer></dict>
     <key>StandardOutPath</key><string>/path/to/blitzr/data/backup.log</string>
     <key>StandardErrorPath</key><string>/path/to/blitzr/data/backup.log</string>
   </dict>
   </plist>
   ```

   A Mac asleep at that time runs it on waking. Not a GitHub Action: a public repo's artifacts
   can be downloaded by anyone.

To restore, make a new database, point Vercel's `TURSO_DATABASE_URL` (and a new read-write token)
at it, and redeploy:

- Within 24 hours: `turso db create <new> --from-db <db> --timestamp 2026-12-20T09:00:00Z`.
- From a backup file: `sqlite3 data/backups/hosted-<time>.db 'PRAGMA journal_mode=WAL'` (Turso
  imports only WAL-mode files), then
  `turso db create <new> --from-file data/backups/hosted-<time>.db`.

Settings → Data → **Reset puzzle progress** marks every puzzle unsolved, sets your points to 0
(clearing the points chart) and clears the queue of puzzles whose solution you viewed. Only a backup brings that progress back.

## Running as a background service (pm2)

`pnpm start` and `pnpm dev` bind to `127.0.0.1` only: Server Actions edit your data with no auth.

```bash
npm install -g pm2
pnpm build
pm2 start "pnpm start -p 9877" --name blitzr
pm2 save
pm2 startup   # follow the printed command to register with launchd
```

Open [http://localhost:9877](http://localhost:9877). `pnpm build` downloads the app's Google Fonts,
so it needs internet.

To update:

```bash
pnpm backup && git pull --ff-only && pnpm install && pnpm build && pm2 restart blitzr
```

`pnpm build` rewrites `.next/`, which a running `pnpm dev` or pm2 server reads from: restart it after
a build. If the build fails, go back to the version you had (then `git switch main` before the next
update):

```bash
git switch --detach ORIG_HEAD && pnpm install && pnpm build && pm2 restart blitzr
```

## Hosting (Vercel + Turso)

Optional: without these environment variables nothing changes, and Blitzr stays local. Hosted, it
runs on Vercel's free Hobby plan (personal, non-commercial use) with a Turso (libSQL) database,
both free and both blocking rather than billing past a limit.

- **Database**: create a Turso database in the region `vercel.json` pins functions to (`dub1`,
  Dublin, so `aws-eu-west-1`). To bring your local data, snapshot it and import it:
  `sqlite3 data/blitzr.db ".backup snap.db"`, `sqlite3 snap.db 'PRAGMA journal_mode=WAL'`, then
  `turso db create <db> --from-file snap.db`. Stop the local server first and don't use it after:
  two databases in use drift apart.
- **Vercel project** from the GitHub repo: framework Next.js, Node 22.x. Environment variables,
  **Production only**:
  - `TURSO_DATABASE_URL`, and `TURSO_AUTH_TOKEN` (a read-write token, kept only here);
  - `BLITZR_ALLOWED_HOSTS`: your domain (e.g. `blitzr.example.com`);
  - `BLITZR_AUTH_PASSWORD_HASH` and `BLITZR_SESSION_SECRET` (see Security under Good to know);
  - `NEXT_PUBLIC_LOCALE` and `BLITZR_AUTO_SYNC_MINUTES`, if you set them locally;
  - `BLITZR_TIME_ZONE`: your IANA time zone (e.g. `Europe/Madrid`). Vercel runs in UTC, so without
    it every day (drill due dates, the streak, date filters, dates shown) starts at UTC midnight.
    It's read at build time: redeploy after changing it. Locally, unset, the machine's zone is used.
- **Domain**: add it to the project, then a CNAME to the target Vercel shows at your DNS provider.
- **On a phone**: open the site, then **Share → Add to Home Screen** (iPhone) or the browser menu's
  **Install app** / **Add to Home screen** (Android). It opens without the browser's bars, which
  leaves more room for the board. It still needs a connection, and may ask you to log in once more.
- **Deploys** come from Vercel's Git integration. `vercel.json`'s `git.deploymentEnabled` lets only
  the production branch deploy, so pull requests and Dependabot branches never build. The build
  never reads the database: the app's pages are `force-dynamic`.
- **Security**: a login (password and a 30-day session cookie) replaces "loopback only". Hosts not
  in `BLITZR_ALLOWED_HOSTS`, like the deployment's own `*.vercel.app` URLs, are refused, and a
  missing auth variable refuses everything. After each production deploy, the `post-deploy`
  workflow checks the live site as a logged-out visitor: pages redirect to the login, Server
  Actions get 401, a spoofed `Host: localhost` never reaches the app, and the Stockfish engine
  (public without a login, like the login page's assets) is served as `application/wasm`.
- **Backups**: Turso keeps only 24 hours, so keep your own history (see
  [Hosted (Turso)](#hosted-turso) under Backups). Never put the Turso variables in
  `.env.local`: `pnpm dev` would then run against the hosted database.
- **What stays local**: the PGN inbox (there's no folder hosted: pick the export file in **Add game
  by PGN** instead) and the Polgár mates (copyrighted, so never uploaded: hosted has the real-game
  and Lichess puzzles only).
- **Free-plan budget**: Vercel's limit to watch is Active CPU (4 hours a month). All-time
  `/blunders` is the heaviest page; its usage shows on the project's Usage tab.
- **Slow pages**: database queries and page steps over 100 ms are logged as `[slow] …` in the
  project's runtime logs (the SQL, never your data).
- **Stored per-game facts**: each analysis's accuracy, drill moves and evaluation after move 12, and the
  pieces each game reached, are kept in two tables (`analysis_summaries`, `game_material`), so lists
  don't download every analysis or replay every game. They fill themselves on first use, and refill whenever what
  they're computed from changes; the first visit after adding them takes a few seconds longer.
  They're stored in chunks, so a first fill cut short by Vercel's timeout resumes where it stopped.

## Scripts

```bash
pnpm test            # Vitest (pnpm test:watch to watch)
pnpm lint            # ESLint
pnpm format          # Prettier (pnpm format:check to check)
pnpm backup          # copy the database into data/backups/
pnpm backup:hosted   # the same from Turso, with .env.backup's read-only token
```

### Before merging

CI runs these on every PR, after `pnpm audit --prod`, then smoke-tests the built app against a
seeded database. A second job runs install, the tests and the scripts' imports on Node 22.18.0, the
oldest supported version. A third reruns the database tests, the smoke test and `pnpm backup`
against a local libSQL server, as Turso runs hosted.

```bash
pnpm format:check
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
```

### Puzzle and lesson scripts

Not needed to run Blitzr (the Lichess puzzles ship in `lib/`). Re-running them keeps puzzle ids, and
so solved progress.

| Script                             | Does                                                                     | Needs                                          |
| ---------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------- |
| `import-lichess-mates.mjs`         | writes `lib/lichessMates.json`                                           | the Lichess puzzle CSV on stdin (or as a path) |
| `import-lichess-defenses.mjs`      | writes `lib/lichessDefenses.json`                                        | the same CSV, plus a native Stockfish          |
| `check-defenses.mjs [movetime-ms]` | re-checks the defence puzzles                                            | a native Stockfish                             |
| `import-polgar-mates.mjs`          | writes `data/polgar-mates.json` (local only)                             | `polgar.pgn` in the repo root, or `--from-git` |
| `check-lessons.mjs [slug…]`        | checks endgame/position lines (≤ 7 pieces) against the Lichess tablebase | network                                        |

```bash
brew install stockfish zstd   # macOS; any native stockfish on PATH works
curl -s https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc |
  node scripts/import-lichess-mates.mjs
```

## Good to know

- **Variants aren't supported.** Sync skips them, **Add game by PGN** refuses them, and any already
  stored are deleted.
- **Games the Chess.com API leaves out**: add "Play Bots" games by PGN. For "Play vs Coach" games,
  set `BLITZR_PGN_INBOX` to your downloads folder and download them from the Coach tab of your
  chess.com games archive; each sync imports any `chess_com_games_*.pgn` there and deletes it, or
  renames it to `*.imported` if some of its games were already stored. The first page (50 games)
  is enough if you export at least every 50 coach games. Hosted, there's no folder: pick the
  downloaded file in **Add game by PGN** instead, which imports it the same way.
- **Add game by PGN**: pick your side, or **Not me** to study a game without it counting in any
  stat or drill. Pasted games can be deleted from their game page. It also imports a PGN file with
  any number of games (your side detected from your username), skipping ones already stored.
- **Blunders** are moves that cost as much winning chance as a 200+ centipawn loss from equal
  (**Serious** 200–399, **Severe** 400+), so a move that stays completely winning isn't one. Evals
  are in pawns from White's side (`+1.4` favors White; `M3` is a forced mate).
- **Drill** uses SM-2 scheduling. A non-engine move counts if a quick Stockfish check rates it good
  (or, on a missed-mate card, if it still mates). Re-analyzing a game at another strength can
  replace its blunder cards.
- **Copy PGN** on a game page adds `[%eval]` and `[%clk]` comments, as Lichess exports them, and
  the annotation symbols as NAGs, when the game has an analysis or clock times, so it opens in
  Lichess or any GUI already annotated.
- **`!` and `□`** need the engine's second-best move, which analysis records since they were added:
  re-analyze an older game to see them.
- **Practice games** (played against the bot) are kept only if you press "Save game" when one ends,
  and never count in your stats. The game they started from shows their results by "Play from here".
- **Polgár mates** (_5334 Problems_) are copyrighted, so they live in the gitignored
  `data/polgar-mates.json`: `node scripts/import-polgar-mates.mjs --from-git` restores it from git
  history; without the flag it imports your own `polgar.pgn`. Restart to load it. A hosted site
  has no Polgár set.
- **Keyboard** (ignored while typing in a field):
  - Game page and lesson study: ←/→ step, Home/`0`/↑ and End/↓ jump to the start and end, Space
    plays, `F` flips, Esc leaves explore mode (or closes the move-quality panel).
  - Game note: Esc cancels, ⌘/Ctrl+Enter saves.
  - Drill: `H` hints, Space/Enter goes to the next card, `U` undoes an answer.
  - Lesson quizzes: `H` shows the move, `R` restarts.
  - Puzzles: ←/→ step through the moves played. Playing a position out: ←/→ and Home/End.
  - Symbols: `1`–`N` pick an answer, Enter/→ goes to the next question.
  - Board vision, "Light or dark?": `L`/`D` answer (`C`/`O` in Spanish).
- **Security**: Blitzr answers only requests to `localhost`, `127.0.0.1` or `[::1]` (against DNS
  rebinding), runs only its own scripts (CSP), and can't be framed. To serve it under another
  hostname ([hosting](#hosting-vercel--turso)), list it in `BLITZR_ALLOWED_HOSTS` (comma-separated); requests to it
  then need a login, and without both auth variables every one is refused:
  - `BLITZR_AUTH_PASSWORD_HASH`: the SHA-256 of a long random password, from
    `printf %s 'your-password' | shasum -a 256`.
  - `BLITZR_SESSION_SECRET`: at least 32 characters, e.g. `openssl rand -base64 32`. Changing it
    logs every session out; a session otherwise lasts 30 days.
- **Database**: `data/blitzr.db` by default. With `TURSO_DATABASE_URL` (and `TURSO_AUTH_TOKEN`)
  set, Blitzr uses that libSQL/Turso database instead ([hosting](#hosting-vercel--turso)). There, schema changes
  make no `pre-migration-*` copy (Turso keeps 24 hours of point-in-time restore); back it up
  from your machine instead (Backups, [Hosted (Turso)](#hosted-turso)).

## Contributing

Issues and small fixes are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

- Puzzles from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
- Lessons adapted, in original wording, from Wikibooks'
  [Chess Opening Theory](https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4) and
  [Chess/The Endgame](https://en.wikibooks.org/wiki/Chess/The_Endgame) (CC BY-SA).
- Chess piece icons (`components/PieceGlyph.tsx`) from
  [Wikimedia Commons' SVG chess pieces](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces)
  by [Cburnett](https://commons.wikimedia.org/wiki/User:Cburnett) (BSD). Other piece sets, move
  sounds and site icons are loaded from Lichess and Chess.com, not redistributed.
