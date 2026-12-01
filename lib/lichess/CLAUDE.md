# Lichess client

- API base `https://lichess.org/api`. No monthly archives, so `listPendingArchives()` makes
  `lichess:YYYY-MM` keys. A month with an unfinished (correspondence) game stays `partial`.
- A 429 waits a full minute, as Lichess asks.
- Re-fetching a Lichess game refreshes its PGN, opening and time class (`upsertGames()`); every
  other game is insert-only.
- No profile pictures.
- Game ids are `lichess:<id>`, and Next hands `[id]` params over percent-encoded, so game routes
  decode them (`decodeGameIdParam()`).
