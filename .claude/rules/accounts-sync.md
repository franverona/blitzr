---
paths:
  - lib/config.ts
  - lib/accounts.ts
  - lib/onboarding.ts
  - lib/sync.ts
  - lib/pgnInbox.ts
  - lib/manualGame.ts
  - components/Onboarding.tsx
  - components/OnboardingAccounts.tsx
  - components/AccountSettings.tsx
  - components/AccountChangeDialog.tsx
  - components/Sync*.tsx
  - components/AddPgnButton.tsx
  - components/RemoveManualGamesButton.tsx
  - __tests__/accounts.test.ts
  - __tests__/onboarding.test.ts
  - __tests__/sync.test.ts
  - __tests__/pgnInbox.test.ts
  - __tests__/manualGame.test.ts
---

# Accounts, onboarding, sync and imported games

Per-site API quirks live in `lib/chesscom/CLAUDE.md` and `lib/lichess/CLAUDE.md`.

## Accounts

`siteAccount(site)` / `siteUsername(site)` (`lib/config.ts`, async, `cache()`d per request) read
the `accounts` table, the only source: `CHESSCOM_USERNAME` / `LICHESS_USERNAME` are no longer read.
An account's `sync_from` (`YYYY-MM`) keeps `listPendingArchives()` off earlier months; a stored
Chess.com account missing `player_id` gets it on its next sync. `lookupAccount()` checks a name's
format (`isValidUsername()`) and that the account exists, returning the site's own casing (#569).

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
- **The sync lock:** Accounts' buttons are disabled while a sync or "Analyze all" runs, and
  `syncArchive()` re-reads the account uncached (`readSiteAccount()`) before saving, so a month
  fetched for the old account can't land after the wipe; a month before the account's `sync_from`
  (listed in another tab before a replace) is skipped.

## Onboarding

`components/Onboarding.tsx` replaces the app shell, on any route and with no sidebar or auto-sync,
while no site has a username (from Welcome) or `app_state.onboarding_step` is set and not `done`
(resuming there; `onboardingView()`). `app/(app)/layout.tsx` mounts the providers around both, so a
sync started there keeps running in `SyncProvider` once the app takes over.

Steps: welcome, accounts (`checkOnboardingAccount()` as typed, with avatar and ratings;
`saveOnboardingAccounts()` saves all or none and is refused once any site has a username,
re-checked in its transaction, as later changes belong to Settings → Accounts). A site whose games
were synced before accounts were stored (the upgrade path) gets Settings' rename-or-replace, shown
under the field (`existing`, with the same `unknown` choice) and checked against `seen`. The save
stores `preferences` only if no step is stored, so a finished onboarding stays `done`. Then
preferences (`AppearanceControls`, shared with Settings), first sync (`SyncProgress`), what's next.
`setOnboardingStep()` only moves forward. Server Actions run one at a time, so finishing can wait
for a sync month in flight.

## Sync

- Client-driven, month by month, serially (`listArchivesToSync()`, then `syncArchiveMonth()`). A
  failed month doesn't stop the rest: `SyncProvider` keeps each month's status (`months`) for
  `SyncProgress`, which offers a Retry, and the next sync picks it up anyway. `sync_state` marks
  months `complete`/`partial`; the current month (and the previous, for a day) is always
  re-fetched. A month refreshes the open page only if it
  added games; Today's `SyncBadge` reads the provider's `lastSyncedAt` instead. Auto-sync on open is `SyncProvider` (`BLITZR_AUTO_SYNC_MINUTES`, `0` turns it off).
  Never run a sync inside `startTransition(async …)`: React holds page navigations until it settles.
- A sync first runs `importPgnInbox()`: Chess.com's API leaves out "Play vs Coach" games (only
  reachable logged in, which we don't automate), so the site's archive downloads
  (`chess_com_games_*.pgn`) in `BLITZR_PGN_INBOX` are imported as pasted games, deduped by
  `findDuplicateGame()` (they have no `Link`, so it compares `EndDate`/`EndTime`), and each file is
  deleted once imported, or renamed to `*.imported` if any game was skipped as a duplicate.
  Hosted there's no folder: "Add game by PGN" imports the same file (`importPgnBatch()`), split in
  the browser (`splitPgnGames()`) and sent `PGN_BATCH_MAX_GAMES` games per call, each at most
  `PGN_MAX_LENGTH`, to stay under a Server Action's 1 MB body; both paths share `saveNewGames()`.
  Polgár mates (`data/polgar-mates.json`) are local only too: hosted has no set.
- **Variants:** `syncArchive()` drops any game that isn't `isStandardChess()` (Chess960 included),
  "Add game by PGN" refuses one, and `ensureSchema()` deletes any left from before. Daily games are
  kept.

## Manual games

`parseManualGame()` ("Add game by PGN") gives a random UUID and `archiveYm: 'manual'`, so sync
never overwrites them; `findDuplicateGame()` checks duplicates by the site's game id or by
players and moves. Only manual and practice games can be deleted; FKs cascade to analysis and drill cards.
