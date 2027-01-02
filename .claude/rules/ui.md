---
paths:
  - components/**
  - app/**/*.tsx
  - app/globals.css
  - lib/settings*.ts
  - lib/sidebar.ts
  - lib/theme.ts
---

# UI: layout, phones, theme, settings, boards

## Layout

- Page content sits in a `max-w-7xl` wrapper. Every board is capped by viewport height at `lg+`
  (`max-w-[min(<width>,calc(100dvh-<N>rem))]`, `N` = that page's chrome) so it fits a 13" laptop —
  adding content above/below a board means re-measuring `N`.
- The game page has no header row: `BoardView`'s `boardTop`/`boardBottom` hold the player strips
  and `sidebarHeader` the meta line. Lesson and puzzle pages likewise put their title and actions
  atop the sidebar. Button rows sharing space with localized labels need `flex-wrap`.
- `app/layout.tsx` holds only `<html>`/`<body>`, fonts and the theme; the app shell (providers,
  sidebar, onboarding) is `app/(app)/layout.tsx`, over every page but `/login`. It's
  `force-dynamic`, so `next build` never renders a page against the database (hosted, Turso).
  Unmatched URLs hit `app/(app)/[...missing]` so their 404 keeps the shell.

## Phones

Below `md` the sidebar is hidden and `MobileTabBar` (fixed at the bottom) takes its place, with a
scroll-away logo row (`MobileHeader`) atop `<main>`; `<main>` is `px-3` below `sm` and pads its
bottom for the bar when there is one (`has-[+nav]`, so the bar's `<nav>` must directly follow it).
`hidesTabBar()` (`lib/sidebar.ts`) drops the bar on game pages and in the training sections, where
`MobileHeader` gets a button opening the same sheet (`MobileNavSheet`) with every section.
Boards stack above their sidebar there, so `BoardView`'s `navControls` slot (`BoardNavControls`)
is fixed at the bottom of the screen in the tab bar's place: a page using it must be one
`hidesTabBar()` covers, and `<main>` pads for it (`has-[[data-board-nav]]`). From `md` to `lg` it's
sticky instead (fixed would cover the sidebar), only within its parent, the sidebar column, so
content under a board goes at the top of that column, not in the board column. `/games` shows `GameCard`s
below `md` instead of the table, and sorts from the filters panel. Other tables too wide for a phone
do the same with `CardList` and `CardFacts`, their `TableShell` taking `hidden md:block`: build each
row's content once for both. `/openings` sorts from a `Select` above its cards.
The trainers (`/drill`, `/symbols`, `/vision`) pin their main buttons the same way with
`PhoneActionBar`, a plain row from `md`, one on screen at a time. A button in it can be pressed with
the page scrolled, so Next and Start bring the board back into view. What matters most sits right
under the board: `max-md:-order-*` lifts a verdict or a run's score above the settings, and a run
hides the page title so every `/symbols` answer fits at 390x664.

The game page sets `BoardView`'s `compactOnPhones`: below `md` it shows `MoveStrip` (one row that
scrolls sideways) in place of the move list, and below it the
current blunder and toggles opening `sidebarTop` (engine lines) and `sidebarAltTab` (summary). The meta line, note and actions move into
`GameInfoButton`'s bottom sheet (ⓘ). A phone-only sheet calls `useCloseAtMd()` (`Dialog.tsx`):
`md:hidden` only hides an open one, still modal, leaving the page inert. It's all CSS (`md:hidden` / `hidden md:contents`), not a JS
media query, which would paint the desktop layout first. Lessons don't set it: their explanation
must stay in view.

Scroll a list to its current item with `scrollWithin()`, never `scrollIntoView()`: that also
scrolls `<main>` and pushes the board off a phone's screen. A box that clips or scrolls sideways needs `relative`:
otherwise an `sr-only` (absolute) span inside escapes it, widens the document, and a phone zooms out. Tap targets are about 40px or taller on
touch: `buttonClass()`, `chipClass()`, `INPUT_CLASS` and the like grow there by themselves, and a small
icon or standalone link takes `TAP_AREA_CLASS`, which only widens where a tap counts. Hide keyboard hints on touch with `pointer-coarse:hidden`. Toasts sit top-center there,
clear of both bars. `viewport-fit=cover` means safe-area insets are ours to pad: `<body>`'s sides,
the bottom bars.

`useKeepAwake()` (drill, puzzle, vision and symbols trainers, and `PlayoutBoard` for games against
Stockfish) holds a screen wake lock while mounted, so the phone doesn't lock mid-think. Browsers
offer it only over HTTPS or on localhost, so not on a plain-HTTP LAN address.

## Shared components

- Use before new class strings: `PageHeader`, `Dialog`, `Badge`, `Card` / `SectionLabel`,
  `TableShell`, `IconButton`, `ErrorText`, `Spinner`, `Select`, `Tabs` (`orientation="vertical"`
  for a side rail, as on `/settings`), `FocusRow`, and the helpers in `components/styles.ts` (no
  `'use client'`, so Server Components can import it).
- **Every `<dialog>` is a `Dialog`** (named by its `<h2>` via `useId()`); the caller owns the `ref`
  and `showModal()`. A centered one is fit-content between 1rem insets, capped by its
  `max-w-*` (default `max-w-sm`). To fill the screen up to that cap, pass `w-auto`, not `w-full`,
  which ignores the insets and overflows.
- **Toasts** (react-hot-toast, rendered with our own classes by `components/Toast.tsx`): pass an
  `id` so a newer one from the same source replaces the last.
- **`Tooltip`** explains a term on hover, focus or tap (a manual popover, so nothing clips it and it
  opens over a dialog). Its trigger is a `<button>`: inside a link, button or label, move the term
  out, or keep `<abbr title>` (`GameRow`, `MoveList`), which phones never show.
- **`BoardNavControls`** binds its keys globally, ignoring form fields and `<dialog>`s.

## Light/dark theme

The `theme` setting (default `dark`), read in `app/layout.tsx` to set `.dark` and `--color-accent`
before first paint. From then on `SettingsProvider` keeps both, and the `theme-color` meta it
renders, on its own state: never set them elsewhere.
Signed out on a hosted site, that layout uses the defaults: `/login` must not reach the database.
Every component needs an explicit light class alongside its `dark:` one. `EvalBar` is deliberately
not themed. Light surfaces (cards, tables, panels) are `bg-white` with `border-zinc-300 shadow-sm`
on the `zinc-100` canvas, paired with `dark:shadow-none`; muted light text is no fainter than
`text-zinc-500`. A light class with no `dark:` partner applies in both themes, so changing one means
adding the old value as its `dark:` class.

## Settings

Stored in the database, one `app_state` row each (`setting.<key>`), so every device shares them: a
device picks up another's change on its next full load or revalidation (`receiveSettings()`,
`lib/settingsSync.ts`, which skips values this tab has since replaced: they may predate its save).
`getSettings()` (`lib/settingsServer.ts`, once per request) reads them server-side, since react-chessboard's square colors are inline-style
props and must be right on first render; `SettingsProvider` holds them client-side and saves
through `saveSetting()`. A new one needs a `Settings` field and a parser (`lib/settings.ts`), and a
setter in the provider, which passes the stored form (`'1'`/`'0'` for a flag). Import only types from
`lib/settings.ts` in client code: it pulls in `lib/drill.ts`.

With no setting stored, `getSettings()` imports the `blitzr-*` cookies they used to live in, once.

Only the sidebar's collapse toggle is still per browser, as it depends on the screen: the
`blitzr-sidebar-collapsed` cookie (`Sidebar.tsx`), its name duplicated in `app/(app)/layout.tsx`, as
a constant exported from a `'use client'` module reads as `undefined` in a Server Component.

## Sidebar sections

`NAV_KEYS` (`lib/sidebar.ts`) in the order and visibility saved in the `sidebar` setting (Settings →
Sidebar, dragged with dnd-kit); hidden ones sit under "More", which opens on a hidden page. A new
page needs `NAV_KEYS` and `NAV_HREFS` entries and a `NAV_ICONS` one (`NavLinks.tsx`); saved layouts
get it appended at the end. On phones, the first four shown are `MobileTabBar`'s tabs and the rest
(then the hidden ones, Settings, accounts) sit in its "More" sheet (`Dialog`
`placement="bottom"`). Today lives at `/today`: `/` has no page, `app/route.ts` redirects it to
the first section shown (`homeHref()`).

## State seeded from props

A component seeding state from props (`useState(initialX)`) needs `key={id}` wherever it can
receive a different record. Exceptions re-sync from props during render: the games list's filter
form (so its side panel stays open), `GameAnalysisProvider` (a bulk run saving the open game) and
`SettingsProvider` (another device's change).

## Boards

- **react-chessboard** (v5, `options` prop API): a unique `options.id` (`useId()`) when two boards
  share a page; arrows are keyed by start/end square only, so dedupe them. `showNotation` is always
  `false` (`BoardCoordinates` draws them outside, in a gutter narrower below `sm`; a sibling like
  `EvalBar` then needs `mb-5 sm:mb-7`).
- **Move sounds, site favicons and piece sets** are hotlinked from the sites' CDNs (not
  redistributed; most Lichess piece sets aren't MIT-compatible). A piece image that fails falls
  back to react-chessboard's built-in piece (`components/pieceSets.tsx`), checked on mount too,
  since a server-rendered `<img>` can fail before hydration attaches `onError`.
- **Touch** (`components/boardTouch.ts`, `globals.css`): a board with dragging spreads `DRAG_STYLES`
  in its options (the piece lifted clear of the finger, a marked target square), one that never has
  it sets `STATIC_BOARD_STYLE` so swipes on its pieces scroll. `BoardCoordinates` stops Android's
  long-press `contextmenu`, which would cancel the drag, so wrap every board in it.
