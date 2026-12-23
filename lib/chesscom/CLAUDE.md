# Chess.com client

- API base `https://api.chess.com/pub`: always send a descriptive `User-Agent`.
- Avatars are fetched live, never stored, failing soft to a letter badge. `instrumentation.ts`
  warms the user's own at server start: rendering Today blocks the event loop past the 2 s timeout.
  `/drill` streams its opponents' (`getDrillDeck()`'s `avatars` promise), so cards never wait for them.
- "Play vs Coach" games link to an unrelated game (link hidden) and are filed as time class
  `coach` (the API says `daily`, the PGN export has none; `ensureSchema()` retags old ones).
- "Play Bots" games never appear in the API (add by PGN).
- "Play vs Bot" PGNs hold a bare bot name that can collide with a real user (`fetchBotAvatar()`).
