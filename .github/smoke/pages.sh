#!/usr/bin/env bash
# CI's page smoke test against a started server ($1, e.g. http://127.0.0.1:9878): seeds through
# seed.mjs (SQLite, or libSQL when TURSO_DATABASE_URL is set) and checks every page renders.
set -euo pipefail
base=$1
seed() { node "$(dirname "$0")/seed.mjs" "$1"; }

# Onboarding, which creates the schema: without an account every page is that.
curl -fsS -o /dev/null --retry 30 --retry-connrefused --retry-delay 1 "$base/games"
seed account
routes='/ /today /games /openings /learn /settings /repertoire /repertoire?mode=quiz /drill /blunders /puzzles /puzzles/1 /vision /vision/stats /symbols /symbols/stats'
# Run against the empty database here, and again once the seeded data is in.
get_routes() {
  for route in $routes; do
    curl -fsS --max-time 30 -o /dev/null "$base$route" || { echo "::error::$route failed"; exit 1; }
  done
}
get_routes
seed data
get_routes
# notFound() still answers 200 (loading.tsx streams), so check each page's content too.
check() {
  body=$(curl -fsS --max-time 30 "$base$1") || { echo "::error::$1 failed"; exit 1; }
  grep -qF -- "$2" <<< "$body" || { echo "::error::$1 lacks \"$2\""; exit 1; }
}
check_absent() {
  body=$(curl -fsS --max-time 30 "$base$1") || { echo "::error::$1 failed"; exit 1; }
  ! grep -qF -- "$2" <<< "$body" || { echo "::error::$1 shows \"$2\""; exit 1; }
}
check /games/smoke smoke-black
check '/games/smoke/play?ply=2&elo=1600' 'Bot strength'
check /games/lichess:smoke123 'View on Lichess'
check '/games/lichess:smoke123/play?ply=2&elo=1600' 'Bot strength'
# Practice games count nowhere but their own lists.
check /games/smoke 'Practice games from this one'
check '/games?practice=1' 'Stockfish 1600'
check_absent /games 'Stockfish 1600'
# Accuracy and error sorts take their own path (sortIdsByAccuracy), as does the acc filter.
check '/games?sort=accuracy&dir=asc' smoke-black
check '/games?sort=errors' smoke-black
check '/games?result=win&color=white&q=smoke' smoke-black
check '/games?accOp=gte&accValue=0' smoke-black
check '/games?q=SMOKE-NOTED' smoke-thrower
check '/games?note=1' smoke-thrower
check_absent '/games?note=1' smoke-black
for tab in accounts appearance playback analysis training sidebar data; do
  check "/settings?tab=$tab" "tab-$tab\" type=\"button\" role=\"tab\" aria-selected=\"true\""
done
check /games/smoke-practice 'practice vs the bot'
# Only analysis data puts these there: the worst blunder, the drill card (in the page's RSC
# payload), and Today's last-game accuracy.
# The seeded games are from 1970, outside /blunders' default last week.
check '/blunders?range=all' smoke-black
check '/blunders?range=all' 'By time left'
check '/blunders?range=all' 'href="/games/smoke-thrown/play?ply=2"'
check '/blunders?range=all' 'By move 10'
check_absent /blunders 'By time left'
# No ?elo=, as the thrown-win link goes: the level comes from the game's rating.
check '/games/smoke-thrown/play?ply=2' 'value="1800" selected=""'
check '/repertoire?mode=quiz' 'Line 1 of 1, from memory'
check /drill smoke-black
check /drill '\"correct\":9,\"total\":12'
check '/drill?game=smoke' 'Retry your mistakes'
check '/drill?game=smoke-practice' 'Only your own games can be retried'
check /today '% accuracy'
check /openings '+1.3'
check /learn/sicilian-defense 'Sicilian Defense'
check /learn/king-and-rook-vs-king 'King and Rook vs. King'
check /learn/king-and-rook-vs-king smoke-endgame-opponent
check /learn/lucena-position 'Lucena Position'
check '/learn?category=endgames' 'Quiz ✓'
check '/learn?category=endgames&status=pending' 'href="/learn/king-and-rook-vs-king"'
check /today '1 of your games reached these pieces'
check /vision/stats 'Find the square · Time trial · 1 min'
# The heatmap's label; only a side with a miss gets a board.
check /vision/stats "Find the square, From White's side: misses per square"
check /vision/stats "Name the game's moves · Streak"
check /vision/stats "Name the game's moves, From Black's side: misses per square"
check /vision/stats 'Light or dark? · Streak'
check /vision/stats 'What does it attack? · Time trial · 30 s'
check /vision/stats 'Checks and captures · Streak'
check /vision/stats 'href="/vision?mode=weak&amp;answer=type&amp;side=black"'
check '/vision?mode=weak' 'Not enough recent misses'
check /symbols/stats 'Rate the move · Set · 10'
check /symbols/stats 'Who’s better? · Streak'
check /symbols/stats 'White is better'
# 2.Bc4 threw the win: White's blunder, glyphed in the move list (the legend uses <dt>s).
check /games/smoke-thrown '<span aria-hidden="true">??</span>'
# A puzzle from each bundled Lichess set (the real-game one is in the loop above), and a filter.
check /puzzles/10001 'Lichess puzzle bjqrC'
check /puzzles/20002 'Lichess puzzle e1pHA'
check '/puzzles?kind=defend' 'href="/puzzles/20002?kind=defend"'
check '/puzzles?status=solved' 'href="/puzzles/10296?status=solved"'
check '/puzzles?status=revealed' 'href="/puzzles/10295?status=revealed"'
# The solved one is the lowest-rated medium puzzle: first in this list if it still counted as unsolved.
check '/puzzles?difficulty=medium' 'href="/puzzles/10298?difficulty=medium"'
check_absent '/puzzles?difficulty=medium' 'href="/puzzles/10296?difficulty=medium"'
# The badge is a button only with points stored.
check /puzzles '10 points</button>'
# Stored settings: the accent color on <html>, and the first sidebar section as home.
check /games '--color-accent:#b58863'
home=$(curl -fsS -o /dev/null -w '%{http_code} %{redirect_url}' "$base/")
[[ "$home" =~ ^307\ http://[^/]+/games$ ]] || { echo "::error::/ answered $home"; exit 1; }
