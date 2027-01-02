// CI's smoke-test rows, inserted after the app created the schema: `account`, then `data`. Into
// data/blitzr.db, or through @libsql/client when TURSO_DATABASE_URL is set (the libsql job).
// Numbers stay SQL literals: the libSQL client would bind a JS number as REAL.

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const SCHOLARS_MOVES = JSON.stringify(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
const SCHOLARS_PGN = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'

const e = (cp, mate, from, to, san) => ({
  cp,
  mate,
  bestMove: from ? { from, to, san, bestLine: [] } : null,
})

// Lichess, since it fetches no avatar (and every seeded game is a Lichess one, so no page under
// test calls api.chess.com). With no onboarding step stored, the layout shows the app.
const account = [
  [
    `INSERT INTO accounts (site, username, player_id, sync_from, added_at)
      VALUES ('lichess', 'smoke', NULL, NULL, '1970-01-01T00:00:00.000Z')`,
  ],
]

// 20 own moves each, the fewest /blunders' castling block counts.
const longGame = (castle) =>
  JSON.stringify([
    ...['e4', 'e5', 'Nf3', 'Nc6', 'Be2', 'Be7', ...(castle ? ['O-O', 'Nf6'] : ['d3', 'd6'])],
    ...Array(8).fill(['Nc3', 'Nb8', 'Nb1', 'Nc6']).flat(),
  ])

const data = [
  // One game, for a real /games/[id].
  [
    `INSERT INTO games (id, url, pgn, moves_san, initial_fen, time_control, time_class, rules,
      rated, end_time, white_username, white_result, black_username, black_result, my_color,
      my_result, archive_ym, created_at, site)
      VALUES ('smoke', '', ?, ?, ?, '180', 'blitz', 'chess', 0, 1, 'smoke-white', 'win',
      'smoke-black', 'checkmated', 'white', 'win', 'manual', '', 'lichess')`,
    [
      // A clock on every ply, so /blunders' "By time left" renders.
      '1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:03:00]} 2. Bc4 {[%clk 0:02:50]} 2... Nc6 {[%clk 0:02:55]} 3. Qh5 {[%clk 0:00:30]} 3... Nf6 {[%clk 0:02:50]} 4. Qxf7# {[%clk 0:00:25]} 1-0',
      SCHOLARS_MOVES,
      START_FEN,
    ],
  ],
  // A synced Lichess game: its id has a ":", which reaches the page percent-encoded. Older than
  // "smoke", so Today's last game stays that one.
  [
    `INSERT INTO games (id, url, pgn, moves_san, initial_fen, time_control, time_class, rules,
      rated, end_time, white_username, white_result, black_username, black_result, my_color,
      my_result, archive_ym, created_at, site)
      VALUES ('lichess:smoke123', 'https://lichess.org/smoke123', ?, ?, ?, '180+0', 'blitz',
      'chess', 0, 0, 'smoke-lichess', 'win', 'smoke-black', 'checkmated', 'white', 'win',
      'lichess:1970-01', '', 'lichess')`,
    [SCHOLARS_PGN, SCHOLARS_MOVES, START_FEN],
  ],
  // An analysis with an own blunder (2.Bc4, Nf3 was best) and the opponent's (3...Nf6, punished
  // by Qxf7#), so the blunder, punish and drill paths all render.
  [
    `INSERT INTO game_analysis (game_id, evals, analyzed_at, movetime_ms)
      VALUES ('smoke', ?, '1970-01-01T00:00:01.000Z', 150)`,
    [
      JSON.stringify([
        e(30, null, 'e2', 'e4', 'e4'),
        e(30, null, 'e7', 'e5', 'e5'),
        e(30, null, 'g1', 'f3', 'Nf3'),
        e(-300, null, 'g8', 'f6', 'Nf6'),
        e(-300, null, 'g1', 'f3', 'Nf3'),
        e(-300, null, 'g7', 'g6', 'g6'),
        e(null, 1, 'h5', 'f7', 'Qxf7#'),
        e(null, 1),
      ]),
    ],
  ],
  // The deck sync keeps it as the blunder's card.
  [
    `INSERT INTO drill_cards (game_id, source_type, ply, due_at, interval_days, ease_factor,
      repetitions, last_reviewed_at, created_at)
      VALUES ('smoke', 'blunder', 3, '1970-01-02T00:00:00.000Z', 1, 1.9, 0,
      '1970-01-01T00:00:01.000Z', '1970-01-01T00:00:01.000Z')`,
  ],
  // Just enough reviews for the blunder cards' recall: 9 of 12.
  [
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 12)
      INSERT INTO drill_reviews (day, previous_day, source_type, correct)
      SELECT ?, '1970-01-01', 'blunder', i > 3 FROM n`,
    [new Date().toISOString().slice(0, 10)],
  ],
  // A practice game played from it: listed only on its source and under ?practice=1.
  [
    `INSERT INTO games (id, url, pgn, moves_san, initial_fen, time_control, time_class, rules,
      rated, end_time, white_username, white_result, black_username, black_result, my_color,
      my_result, archive_ym, created_at, source_game_id, source_ply, site)
      VALUES ('smoke-practice', '', '', ?, ?, '', 'practice', 'chess', 0, 2, 'smoke-white', 'win',
      'Stockfish 1600', 'checkmated', 'white', 'win', 'practice', '', 'smoke', 4, 'lichess')`,
    [
      JSON.stringify(['Qh5', 'Nf6', 'Qxf7#']),
      'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3',
    ],
  ],
  // A thrown win: the same moves as Black, winning after 1...e5 and mated in the end. It's rated,
  // so its play page picks the bot level nearest Black's 1790.
  [
    `INSERT INTO games (id, url, pgn, moves_san, initial_fen, time_control, time_class, rules,
      rated, end_time, white_username, white_rating, white_result, black_username, black_rating,
      black_result, my_color, my_result, archive_ym, created_at, site)
      VALUES ('smoke-thrown', '', ?, ?, ?, '180', 'blitz', 'chess', 1, 0, 'smoke-thrower', 1700,
      'win', 'smoke', 1790, 'checkmated', 'black', 'loss', 'manual', '', 'lichess')`,
    [SCHOLARS_PGN, SCHOLARS_MOVES, START_FEN],
  ],
  [
    `INSERT INTO game_analysis (game_id, evals, analyzed_at, movetime_ms)
      VALUES ('smoke-thrown', ?, '1970-01-01T00:00:01.000Z', 150)`,
    [
      JSON.stringify([
        e(30, null, 'e2', 'e4', 'e4'),
        e(30, null, 'e7', 'e5', 'e5'),
        e(-1000, null, 'g1', 'f3', 'Nf3'),
        e(-1000, null, 'b8', 'c6', 'Nc6'),
        e(-1000, null, 'g1', 'f3', 'Nf3'),
        e(-1000, null, 'g7', 'g6', 'g6'),
        e(null, 1, 'h5', 'f7', 'Qxf7#'),
        e(null, 1),
      ]),
    ],
  ],
  // Twelve moves as Black, analyzed, for /openings' "After move 12".
  [
    `INSERT INTO games (id, url, pgn, moves_san, initial_fen, time_control, time_class, rules,
      rated, end_time, white_username, white_result, black_username, black_result, my_color,
      my_result, archive_ym, created_at, site)
      VALUES ('smoke-opening', '', '', ?, ?, '180', 'blitz', 'chess', 0, 0, 'smoke-opening',
      'agreed', 'smoke', 'agreed', 'black', 'draw', 'manual', '', 'lichess')`,
    [
      JSON.stringify(
        'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3 h6 Nbd2 Re8 Nf1 Be6 Ng3 Qd7'.split(
          ' ',
        ),
      ),
      START_FEN,
    ],
  ],
  [
    `INSERT INTO game_analysis (game_id, evals, analyzed_at, movetime_ms)
      VALUES ('smoke-opening', ?, '1970-01-01T00:00:01.000Z', 150)`,
    [JSON.stringify(Array.from({ length: 25 }, () => e(-130, null)))],
  ],
  // Ten games castled early and ten never, the fewest that get a score each.
  ...[true, false].map((castle) => [
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 10)
      INSERT INTO games (id, url, pgn, moves_san, initial_fen, time_control, time_class, rules,
      rated, end_time, white_username, white_result, black_username, black_result, my_color,
      my_result, archive_ym, created_at, site)
      SELECT ? || i, '', '', ?, ?, '180', 'blitz', 'chess', 0, 0, 'castler', 'win',
      'castling-opponent', 'resigned', 'white', 'win', 'manual', '', 'lichess' FROM n`,
    [castle ? 'castled-' : 'uncastled-', longGame(castle), START_FEN],
  ]),
  // The games list's search and "With a note" filter find it by this.
  [`UPDATE games SET note = 'Threw it, smoke-noted' WHERE id = 'smoke-thrown'`],
  // A white repertoire line the smoke game follows, for the quiz and its per-line game counts.
  [
    `INSERT INTO repertoire_moves (id, color, parent_id, ply, move_san, fen, created_at)
      VALUES ('smoke-r1', 'white', NULL, 1, 'e4', ?, '1970-01-01T00:00:00.000Z')`,
    ['rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'],
  ],
  [
    `INSERT INTO repertoire_moves (id, color, parent_id, ply, move_san, fen, created_at)
      VALUES ('smoke-r2', 'white', 'smoke-r1', 2, 'e5', ?, '1970-01-01T00:00:00.000Z')`,
    ['rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'],
  ],
  // A game from a king-and-rook-vs-king position, so that lesson's "your games" line and Today's
  // endgame suggestion have a game; its quiz is done, so the lesson is still pending.
  [
    `INSERT INTO games (id, url, pgn, moves_san, initial_fen, time_control, time_class, rules,
      rated, end_time, white_username, white_result, black_username, black_result, my_color,
      my_result, archive_ym, created_at, site)
      VALUES ('smoke-endgame', '', '', ?, ?, '180', 'blitz', 'chess', 0, 0, 'smoke-white', 'win',
      'smoke-endgame-opponent', 'resigned', 'white', 'win', 'manual', '', 'lichess')`,
    [JSON.stringify(['Ra5+']), '8/8/8/4k3/8/8/8/R3K3 w - - 0 1'],
  ],
  [
    `INSERT INTO lesson_progress (slug, quiz_completed_at)
      VALUES ('king-and-rook-vs-king', '1970-01-01T00:00:00.000Z')`,
  ],
  // A finished 1-minute time trial, for /vision/stats' table and chart.
  [
    `INSERT INTO vision_runs (mode, side, time_mode, score, mistakes, duration_ms, created_at)
      VALUES ('squares', 'white', 'time', 12, 1, 60000, '1970-01-01T00:00:00.000Z')`,
  ],
  // One of its misses, for the heatmap seen from White.
  [`INSERT INTO vision_misses (run_id, square, color) SELECT id, 'e4', 'white' FROM vision_runs`],
  // A typed streak in game mode, whose miss is a square too.
  [
    `INSERT INTO vision_runs (mode, answer, side, time_mode, score, mistakes, duration_ms,
      created_at) VALUES ('game', 'type', 'black', 'streak', 5, 1, 20000,
      '1970-01-01T00:00:00.000Z')`,
  ],
  [
    `INSERT INTO vision_misses (run_id, square, color)
      SELECT id, 'f6', 'black' FROM vision_runs WHERE mode = 'game'`,
  ],
  // A light-or-dark streak, a mode with only one answer.
  [
    `INSERT INTO vision_runs (mode, side, time_mode, score, mistakes, duration_ms, created_at)
      VALUES ('color', 'white', 'streak', 8, 1, 20000, '1970-01-01T00:00:00.000Z')`,
  ],
  // An attacks time trial, a mode with no missed squares.
  [
    `INSERT INTO vision_runs (mode, side, time_mode, score, mistakes, duration_ms, created_at)
      VALUES ('attacks', 'white', 'time', 7, 2, 30000, '1970-01-01T00:00:00.000Z')`,
  ],
  [
    `INSERT INTO vision_runs (mode, side, time_mode, score, mistakes, duration_ms, created_at)
      VALUES ('forcing', 'both', 'streak', 5, 1, 40000, '1970-01-01T00:00:00.000Z')`,
  ],
  // A finished 10-question set, for /symbols/stats' table and chart.
  [
    `INSERT INTO symbol_runs (mode, format, set_size, score, answered, correct, created_at)
      VALUES ('rate', 'set', 10, 14, 10, 7, '1970-01-01T00:00:00.000Z')`,
  ],
  // A who's-better streak ended by its only answer, whose sides have words but no glyph.
  [
    `INSERT INTO symbol_runs (mode, format, set_size, score, answered, correct, created_at)
      VALUES ('side', 'streak', NULL, 0, 1, 0, '1970-01-01T00:00:00.000Z')`,
  ],
  [
    `INSERT INTO symbol_answers (run_id, mode, asked, given)
      SELECT id, 'side', 'white', 'equal' FROM symbol_runs WHERE mode = 'side'`,
  ],
  // A solved puzzle with its points, and a revealed one. Both sit well past the unfiltered list's
  // first page, so only a working status filter shows them.
  [
    `INSERT INTO puzzle_progress (puzzle_id, solved_at)
      VALUES (10296, '1970-01-01T00:00:00.000Z')`,
  ],
  [
    `INSERT INTO puzzle_points (puzzle_id, delta, created_at)
      VALUES (10296, 10, '1970-01-01T00:00:00.000Z')`,
  ],
  [
    `INSERT INTO puzzle_reveals (puzzle_id, revealed_at)
      VALUES (10295, '1970-01-01T00:00:00.000Z')`,
  ],
  [
    `INSERT INTO app_state (key, value) VALUES
      ('setting.boardColor', 'brown'), ('setting.sidebar', 'games.today')`,
  ],
  // The app fills these on write (foldForSearch()); the seeds are ASCII, so lower() agrees.
  [
    `UPDATE games SET white_folded = lower(white_username), black_folded = lower(black_username),
      note_folded = lower(note)`,
  ],
]

const statements = { account, data }[process.argv[2]]
if (!statements) throw new Error('usage: seed.mjs account|data')

const url = process.env.TURSO_DATABASE_URL
if (url) {
  const { createClient } = await import('@libsql/client/web')
  const client = createClient({ url })
  await client.batch(
    statements.map(([sql, args = []]) => ({ sql, args })),
    'write',
  )
} else {
  const { default: Database } = await import('better-sqlite3')
  const db = new Database('data/blitzr.db')
  db.transaction(() => {
    for (const [sql, args = []] of statements) db.prepare(sql).run(...args)
  })()
}
