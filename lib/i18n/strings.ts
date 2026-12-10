import type { GameEndReason } from '../gameEnd'
import type { Standing } from '../gameStory'
import type { GamePhase } from '../material'
import type { LossReason } from '../today'
import { getLocale, Locale } from './locale'

// `es` is typed against `typeof en`, so a missing translation is a compile
// error. Parameterized text is a function value.

const winsDrawsLossesEn = (wins: number, draws: number, losses: number) =>
  `${wins} win${wins === 1 ? '' : 's'}, ${draws} draw${draws === 1 ? '' : 's'}, ` +
  `${losses} loss${losses === 1 ? '' : 'es'}`

const winsDrawsLossesEs = (wins: number, draws: number, losses: number) =>
  `${wins} victoria${wins === 1 ? '' : 's'}, ${draws} tablas, ` +
  `${losses} derrota${losses === 1 ? '' : 's'}`

// 'always' so Spanish groups 4-digit numbers too (1.000, not 1000).
const groupedEn = new Intl.NumberFormat('en', { useGrouping: 'always' })
const groupedEs = new Intl.NumberFormat('es', { useGrouping: 'always' })

const en = {
  common: {
    close: 'Close',
    show: 'Show',
    pagination: {
      label: 'Pages',
      previous: 'Previous page',
      next: 'Next page',
      page: (n: number) => `Page ${n}`,
    },
    vs: 'vs',
    vsOpponent: (opponent: string, date: string) => `vs ${opponent} · ${date}`,
    betterWas: 'Better was',
    color: { white: 'White', black: 'Black' },
    result: { win: 'Win', draw: 'Draw', loss: 'Loss' },
    site: { chesscom: 'Chess.com', lichess: 'Lichess' },
    timeClass: {
      ultraBullet: 'UltraBullet',
      bullet: 'Bullet',
      blitz: 'Blitz',
      rapid: 'Rapid',
      daily: 'Daily',
      classical: 'Classical',
      correspondence: 'Correspondence',
      practice: 'Practice',
      coach: 'Coach',
      unknown: 'Unknown',
    },
    pawns: (n: number) => `${n.toFixed(1)} pawns`,
  },
  nav: {
    today: 'Today',
    games: 'Games',
    openings: 'Openings',
    learn: 'Learn',
    repertoire: 'Repertoire',
    drill: 'Drill',
    blunders: 'Blunders',
    puzzles: 'Puzzles',
    vision: 'Board vision',
    collapse: 'Collapse',
    expand: 'Expand',
  },
  today: {
    title: 'Today',
    noGames: 'No games yet — sync your Chess.com or Lichess history to fill this page.',
    goToGames: 'Go to Games',
    drillTitle: 'Drill',
    sessionCards: (n: number): string =>
      n === 1 ? "card in today's session" : "cards in today's session",
    dueTotal: (n: number) => `${n} due`,
    dueKinds: {
      deviation: (n: number) => `${n} repertoire`,
      blunder: (n: number) => `${n} blunder${n === 1 ? '' : 's'}`,
      punish: (n: number) => `${n} missed punishment${n === 1 ? '' : 's'}`,
      mate: (n: number) => `${n} missed mate${n === 1 ? '' : 's'}`,
    },
    streak: (days: number) => `${days}-day streak`,
    noStreak: 'Drill today to start a streak',
    keepStreak: 'Drill today to keep it',
    streakWeek: 'Days drilled this week (today on the right)',
    drilledDay: (day: string, drilled: boolean) => `${day}: ${drilled ? 'drilled' : 'not drilled'}`,
    startDrill: 'Start drilling',
    accuracyTitle: 'Last 7 days',
    ratingGapLabel: 'Score by rating gap',
    ratingGaps: { stronger: 'Stronger', similar: 'Similar', weaker: 'Weaker' },
    ratingGapDetail:
      'Your rated games, against opponents rated over 100 above you, within 100, and over 100 below (games in brackets).',
    afterLossLabel: 'Right after a loss',
    afterLossDetail: (after: number, afterGames: number, other: number, otherGames: number) =>
      `${after}% (${afterGames}) against ${other}% otherwise (${otherGames})`,
    afterLossHelp:
      'Your score in games that ended within an hour of a loss, against all your other games (daily games aside). Much lower after a loss: a sign to take a break.',
    accuracyVsAverage: (games: number, overall: number) =>
      `Accuracy over ${games} game${games === 1 ? '' : 's'}, against ${overall}% on average`,
    noRecentGames: 'No analyzed games in the last 7 days.',
    seeBlunders: 'See blunders',
    record: (w: number, l: number, d: number) => `${w} won · ${l} lost · ${d} drawn`,
    focusTitle: 'Focus',
    weakSpotLabel: 'Most blunders this week',
    weakSpotDetail: (n: number) => `${n} blunder${n === 1 ? '' : 's'}`,
    drillOpening: 'Drill it',
    worstBlunderLabel: 'Worst blunder this week',
    reviewIt: 'Review',
    lossesHeading: (n: number) => `${n} loss${n === 1 ? '' : 'es'} this week`,
    lossReasons: {
      timeout: 'on time',
      resigned: 'resigned',
      checkmate: 'checkmated',
      abandoned: 'abandoned',
      other: 'other',
    } satisfies Record<LossReason, string>,
    timeTroubleLosses: (n: number, ahead: number) =>
      `${n} of them in time trouble${ahead > 0 ? `, ${ahead} while ahead` : ''}`,
    timeTroubleTooltip:
      'Lost on time, or with under a tenth of your starting clock left after your last move (only games with a clock on every move count that way). While ahead: analyzed games whose last position was better for you, so the clock lost them, not the position.',
    lessonLabel: 'Suggested lesson',
    lessonDetail: (n: number) => `You reached it in ${n} game${n === 1 ? '' : 's'} this week`,
    studyLesson: 'Study',
    endgameLessonLabel: 'Suggested endgame',
    endgameLessonDetail: (n: number) => `${n} of your games reached these pieces, pawns aside`,
    noWeakSpot: 'No blunders in analyzed games this week.',
    repertoireLabel: 'Repertoire',
    repertoireDeviations: (deviated: number, considered: number) =>
      `Left it in ${deviated} of your last ${considered} games`,
    noRepertoire: 'No repertoire to check your games against yet.',
    buildRepertoire: 'Build one',
    lastGameTitle: 'Last game',
    lastGameVs: (opponent: string) => `vs ${opponent}`,
    notAnalyzed: 'Not analyzed yet.',
    lastGameAccuracy: (accuracy: number) => `${accuracy}% accuracy`,
    firstBlunder: (move: number) => `First blunder on move ${move}`,
    noBlunders: 'No blunders',
    noLastGame: 'No games yet.',
    lastSynced: (ago: string) => `Last synced ${ago}`,
    puzzleTitle: 'Next puzzle',
    puzzleLabel: (id: number, kind: string) => `#${id} · ${kind}`,
    allPuzzlesSolved: 'Every puzzle is solved.',
    puzzleRetry: 'You revealed this one: try it again.',
  },
  settings: {
    trigger: 'Settings',
    title: 'Settings',
    darkTheme: 'Dark theme',
    boardColors: 'Board colors',
    presets: {
      green: 'Green',
      brown: 'Brown',
      blue: 'Blue',
      purple: 'Purple',
      teal: 'Teal',
      slate: 'Slate',
      grey: 'Grey',
    } as Record<string, string>,
    analysisStrength: 'Analysis strength',
    analysisStrengthHint: 'Engine think time per move — deeper is slower but more accurate',
    analysisStrengths: { fast: 'Fast', normal: 'Normal', deep: 'Deep' },
    hideEngineHints: 'Hide eval bar and best-move arrow',
    hideEngineHintsHint: 'Review a game without engine spoilers',
    showCoordinates: 'Show board coordinates',
    moveNotation: 'Move notation',
    moveNotations: { figurine: 'Piece icons', letters: 'Letters' },
    moveSounds: 'Move sounds',
    moveSoundsCredit: 'Sounds © Chess.com, loaded from their site',
    pieceSet: 'Pieces',
    pieceSetDefault: 'Classic',
    pieceSetCredit: 'Piece sets from Lichess, loaded from its site',
    trainingOrientation: 'Lesson & puzzle board orientation',
    trainingOrientations: { auto: 'Side to play', white: 'Always White', black: 'Always Black' },
    playSpeed: 'Auto-play speed',
    playSpeeds: { slow: 'Slow', normal: 'Normal', fast: 'Fast' },
    playSpeedTitle: (ms: number) => `One move every ${ms / 1000}s`,
    preview: 'Preview',
    sectionsLabel: 'Settings sections',
    drillSessionSize: 'Cards per drill session',
    drillSessionSizeHint: 'The most overdue cards come first',
    autoAdvancePuzzles: 'Go to the next puzzle once solved',
    backup: 'Download backup',
    backupPreparing: 'Preparing…',
    backupHint:
      'A copy of the whole database. Your repertoire, drill schedules and puzzle progress can’t be rebuilt by re-syncing.',
    backupRestoreHint:
      'To restore, stop Blitzr and replace data/blitzr.db with the downloaded file.',
    backupFailed: 'Couldn’t create the backup.',
    resetPuzzles: 'Reset puzzle progress',
    resetPuzzlesHint:
      'Marks every puzzle unsolved, sets your points to 0 and empties the retry queue of puzzles whose solution you viewed.',
    resetPuzzlesSolved: (n: number) => `${n} puzzle${n === 1 ? '' : 's'} solved`,
    resetPuzzlesConfirm: 'This can’t be undone, unless you restore a backup.',
    resetPuzzlesConfirmButton: 'Reset',
    resetPuzzlesCancel: 'Cancel',
    resetPuzzlesDone: 'Puzzle progress reset.',
    resetPuzzlesFailed: 'Couldn’t reset puzzle progress.',
    sections: {
      appearance: 'Appearance',
      playback: 'Sound & playback',
      analysis: 'Analysis',
      training: 'Training',
      data: 'Data',
    },
  },
  gameRow: {
    notMine: 'Not you',
    opponentRating: 'Opponent rating',
    // Short and neutral (the result badge says who won); generic reasons show nothing.
    endReasons: {
      checkmate: 'checkmate',
      resigned: 'resignation',
      timeout: 'time',
      abandoned: 'abandoned',
      agreed: 'agreement',
      repetition: 'repetition',
      timevsinsufficient: 'no material',
    } as Partial<Record<GameEndReason, string>>,
    addFavorite: 'Add to favorites',
    removeFavorite: 'Remove from favorites',
    days: (n: number) => `${n} day${n === 1 ? '' : 's'}`,
  },
  blunderBadge: {
    labels: { serious: 'Serious', severe: 'Severe' },
    titles: {
      serious:
        'A blunder costing as much as 2–4 pawns would from an equal position — the smaller of the two severities',
      severe:
        'A blunder costing as much as 4+ pawns would from an equal position — the more severe of the two severities',
    },
  },
  drillFilters: {
    all: 'All',
    deviations: 'Deviations',
    deviationsTitle: 'Cards for games where you left your own prepared repertoire moves',
    blunders: 'Blunders',
    blundersTitle:
      'Cards for your own moves that threw away real winning chances, found by Stockfish',
    punishes: 'Missed punishments',
    punishesTitle:
      "Cards for moves where your opponent blundered and your reply didn't take advantage",
    mates: 'Missed mates',
    matesTitle:
      'Cards for moves where you had a forced mate in 3 or fewer and played something else',
    clearOpening: 'Show all openings',
    typeLabel: 'Card type',
  },
  gameList: {
    empty: 'No games synced yet. Click "Sync games" to fetch your Chess.com or Lichess history.',
    noMatches: 'No games match these filters.',
    noPractice: 'No practice games yet. Use "Play from here" on any game to play one.',
    selectAll: 'Select every game on this page',
    selectGame: 'Select this game',
    deleteSelected: (n: number) => `Delete ${n} selected`,
    deleteSelectedConfirm: (n: number) =>
      `Delete ${n} practice game${n === 1 ? '' : 's'} and ${n === 1 ? 'its' : 'their'} analysis?`,
    deleted: (n: number) => `Deleted ${n} practice game${n === 1 ? '' : 's'}.`,
    headers: {
      favorite: 'Favorite',
      date: 'Date',
      color: 'Color',
      site: 'Site',
      opponent: 'Opponent',
      result: 'Result',
      rating: 'You',
      accuracy: 'Accuracy',
      errors: 'Errors',
      timeClass: 'Time class',
    },
    headerTitles: {
      rating: 'Your color, and your rating in rated games. Sorts by rating.',
      errors: 'Mistakes / blunders',
    },
  },
  openingsTable: {
    empty: 'No games synced yet. Sync games from the Games page to see your opening stats.',
    headers: {
      opening: 'Opening',
      eco: 'ECO',
      games: 'Games',
      wdl: 'W / D / L',
      asWhite: 'As White',
      asBlack: 'As Black',
      accuracy: 'Accuracy',
    },
    accuracyTooltip:
      "Your average accuracy in the analyzed games of this opening (how many in brackets). Unlike the results, it doesn't depend on how strong your opponents were.",
  },
  blunderStats: {
    emptyNoAnalyzed:
      'No analyzed games yet — open a game and click "Analyze with Stockfish" to start building this up.',
    emptyNoBlunders: (n: number) =>
      `No blunders found across your ${n} analyzed ${n === 1 ? 'game' : 'games'} — clean sheet so far.`,
    byOpening: 'By opening',
    byPiece: 'By piece',
    byReason: 'By tactic',
    byPhase: 'By game phase',
    byPhaseTooltip:
      'Endgame: at most 6 queens, rooks, bishops and knights left on the board. Before that, the first 10 moves count as the opening.',
    byClock: 'By time left',
    byClockTooltip:
      'Your blunders in games with a clock on every move, by how much of your starting time you had left before the move.',
    byThinkTime: 'By time spent',
    byThinkTimeTooltip:
      'Your blunders in games with a clock on every move, by how long you spent on the move. Quick ones call for slowing down; long ones, for calculating better.',
    byColorAndTimeClass: 'By color and time class',
    byColorAndTimeClassTooltip:
      'Your blunders per analyzed game, so a color or time class you play more often doesn’t look worse just for that, and your score over all its games (a win 1, a draw ½). Games in brackets.',
    perGame: (rate: number, games: number) => `${rate.toFixed(1)} blunders per game (${games})`,
    score: (pct: number, games: number) => `${pct}% score (${games})`,
    worstBlunders: 'Worst blunders',
    worstHeaders: { game: 'Game', move: 'Move', eval: 'Evaluation', details: 'What happened' },
    punishTitle: 'Punishing their blunders',
    punishTooltip:
      "Your opponents' blunders that you got a move to answer, and how often your reply was good or better — the same bar as a missed-punishment drill card",
    punishSummary: (punished: number, chances: number, pct: number) =>
      `You punished ${punished} of your opponents' ${chances} ${chances === 1 ? 'blunder' : 'blunders'} (${pct}%).`,
    avgSwing: 'Avg swing',
    avgSwingTooltip: 'How many pawns worse the position got, on average, across these blunders',
  },
  thrownWins: {
    title: 'Won positions not won',
    tooltip: (pct: number) =>
      `Games you drew or lost after your winning chances reached ${pct}% (the eval bar), linked to your best position`,
    summary: (thrown: number, analyzed: number) =>
      thrown === 0
        ? `None of your ${analyzed} analyzed ${analyzed === 1 ? 'game' : 'games'} — every winning position was won.`
        : `${thrown} of your ${analyzed} analyzed ${analyzed === 1 ? 'game' : 'games'} reached a winning position and still slipped away.`,
    headers: { game: 'Game', peak: 'Best position', slip: 'Slipped with', result: 'Result' },
    peak: (evaluation: string, move: string | null) =>
      move ? `${evaluation} after ${move}` : `${evaluation} from the start`,
    playOut: 'Play it out against the bot',
    result: { draw: 'Drawn', loss: 'Lost' },
  },
  evalHelp: {
    summary: 'How to read this',
    entries: [
      {
        term: '22… a6',
        body: "— move 22, played by Black. A plain number (22.) is White's move; the ellipsis (22…) marks Black's reply to it.",
      },
      {
        term: '+1.4 / -0.8',
        body: '— how far ahead you (positive) or your opponent (negative) are, whichever color you played, in a "pawns of advantage" unit. It blends material and position into one number, so +1.4 doesn\'t mean a literal extra pawn — just an edge worth about that much.',
      },
      {
        term: 'M7 / -M3',
        body: '— a forced checkmate in that many moves, found no matter how the other side responds: M7 is yours to deliver, -M3 is against you. Once mate is found, the pawn number stops applying entirely.',
      },
      {
        term: 'Blunder',
        body: 'A move that cost whoever played it as many winning chances as losing 2 pawns from an equal position. It is measured in winning chances, not pawns: dropping from +9 to +6.5 is still completely winning, so it does not count, but the same 2.5 pawns from an equal position does.',
      },
      {
        term: 'Serious / Severe',
        body: 'Two severities within what already counts as a blunder above: costing less than 4 pawns would from an equal position is labeled Serious, more is labeled Severe. Both still count as "a blunder" everywhere else in the app (drilling, the totals above) — this is just a finer read on how bad it was.',
      },
      {
        term: 'Swing',
        body: 'How many pawns worse a move made the position for whoever played it. "Avg swing" averages that across a group of blunders — a way to see whether a category tends to be near-misses or outright disasters.',
      },
      {
        term: 'Better was …',
        body: "What Stockfish would have played instead, from the position right before the blunder. The same suggestion is drawn as a yellow arrow on the board at whichever position you're currently viewing.",
      },
      {
        term: 'Hanging piece',
        body: "A piece that's attacked and has no defender of its own — it can be captured for free.",
      },
      {
        term: 'Fork',
        body: 'One piece attacking two or more enemy pieces at once, so the defender can only save one of them.',
      },
      {
        term: 'Pin',
        body: "A piece that can't move without exposing a more valuable piece behind it (usually the king) to attack.",
      },
      {
        term: 'Skewer',
        body: 'The reverse of a pin — a valuable piece (often the king) is attacked and forced to move, exposing a less valuable piece behind it to be captured next.',
      },
    ],
  },
  board: {
    navLabels: {
      start: 'Start',
      previous: 'Previous move',
      next: 'Next move',
      end: 'End',
      play: 'Play',
      pause: 'Pause',
    },
    startingPositionButton: 'Starting position',
    material: 'Material:',
    exploring: 'Exploring',
    backToGame: 'Back to game',
    movesTab: 'Moves',
    sidebarTabs: 'Game panels',
    endReasons: {
      checkmate: 'Checkmate',
      winner: 'Winner',
      draw: 'Draw',
      resigned: 'Resigned',
      timeout: 'Lost on time',
      abandoned: 'Abandoned',
      lost: 'Lost',
      agreed: 'Draw agreed',
      repetition: 'Draw by repetition',
      timevsinsufficient: 'Draw: time out vs. insufficient material',
    } satisfies Record<GameEndReason, string>,
  },
  positionActions: {
    copyFen: 'Copy FEN',
    copyPgn: 'Copy PGN',
    copyPgnAnnotated: 'Includes engine evals and clock times, as Lichess exports them',
    copyLinePgn: 'Copy line PGN',
    copied: 'Copied!',
    openInLichess: 'Lichess ↗',
    playFromHere: 'Play from here',
  },
  moveExplanation: {
    startingPosition: 'Starting position.',
  },
  flipBoard: {
    ariaLabel: 'Flip board',
  },
  planBoard: {
    label: 'Plan',
    navLabels: {
      start: 'Start of plan',
      previous: 'Previous plan move',
      next: 'Next plan move',
      end: 'End of plan',
    },
  },
  analysisPanel: {
    analyzing: 'Analyzing',
    reanalyzing: 'Re-analyzing',
    analyzeWithStockfish: 'Analyze with Stockfish',
    reanalyze: 'Re-analyze',
    savedAtStrength: (strength: string) => `Saved analysis: ${strength}`,
    analysisFailed: 'Analysis failed.',
    saveFailed: "Couldn't save the analysis.",
    moveQualityLink: 'Move quality',
    accuracy: 'Accuracy',
    you: 'You',
    opponent: 'Opponent',
    yourMoves: 'Your moves to review — click one to see it on the board',
    phases: { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' },
    evalGraph: 'Evaluation over the game',
    evalGraphLabel:
      "The eval bar over the whole game, first move to last: White's share in white, Black's in black. Click to jump to a move.",
    moveQuality: {
      best: 'Best',
      excellent: 'Excellent',
      good: 'Good',
      inaccuracy: 'Inaccuracy',
      mistake: 'Mistake',
      blunder: 'Blunder',
    },
    moveQualityTitles: {
      mistake:
        'Mistakes: moves costing as much as 0.6–2 pawns would from an equal position, just short of a blunder',
      blunder: 'Blunders: moves costing as much as 2+ pawns would from an equal position',
    },
  },
  gameStory: {
    tab: 'Summary',
    analyzeFirst: 'Analyze this game with Stockfish to get a summary of how it went.',
    standing: {
      crushing: 'clearly winning for you',
      winning: 'winning for you',
      better: 'better for you',
      edge: 'slightly better for you',
      equal: 'balanced',
      slightlyWorse: 'slightly worse for you',
      worse: 'worse for you',
      losing: 'losing for you',
      lost: 'clearly lost for you',
    } satisfies Record<Standing, string>,
    opening: (name: string | null, move: string, standing: string) =>
      `${name ? `The game started as the ${name}. ` : ''}By move ${move}, when the opening was over, the position was ${standing}.`,
    shortGame: 'The game ended before the opening was even over.',
    quiet:
      'Neither side made a mistake big enough to change who was better — a steady game from start to finish.',
    turningPointsIntro: (count: number) =>
      count === 1
        ? 'One move changed the course of the game:'
        : `${count} moves changed the course of the game:`,
    mine: { mistake: 'You made a mistake.', blunder: 'You blundered.' },
    theirs: {
      mistake: 'Your opponent made a mistake.',
      blunder: 'Your opponent blundered.',
    },
    mineSlip: 'You let part of your advantage slip.',
    theirsSlip: 'Your opponent let part of their advantage slip.',
    shift: (before: string, after: string) => `The position went from ${before} to ${after}.`,
    missedChance: 'It gave back the chance your opponent had just handed you.',
    better: (san: string) => `Better was ${san}.`,
    slippedWinTitle: 'Your best moment',
    slippedWin: 'You were winning here, but the win got away.',
    phases: {
      opening: 'in the opening',
      middlegame: 'in the middlegame',
      endgame: 'in the endgame',
    } satisfies Record<GamePhase, string>,
    phaseOne: (phase: string, accuracy: number) => `Your accuracy ${phase} was ${accuracy}.`,
    phaseRange: (best: string, bestAcc: number, worst: string, worstAcc: number) =>
      `You played best ${best} (${bestAcc} accuracy) and struggled most ${worst} (${worstAcc}).`,
    endingLabel: 'How it ended',
    ending: {
      win: {
        checkmate: 'You won by checkmate.',
        resigned: 'Your opponent resigned.',
        timeout: 'Your opponent ran out of time.',
        abandoned: 'Your opponent abandoned the game.',
        other: 'You won.',
      },
      loss: {
        checkmate: 'You were checkmated.',
        resigned: 'You resigned.',
        timeout: 'You lost on time.',
        abandoned: 'You abandoned the game.',
        other: 'You lost.',
      },
      draw: {
        agreed: 'The game was drawn by agreement.',
        repetition: 'The game was drawn by repetition.',
        timevsinsufficient:
          "The game was drawn: a flag fell, but the other side didn't have enough material to mate.",
        other: 'The game ended in a draw.',
      },
    },
    finalStanding: (standing: string) => `The final position was ${standing}.`,
  },
  bulkAnalyze: {
    unanalyzed: (n: number) => `${n} game${n === 1 ? '' : 's'} not analyzed yet`,
    button: 'Analyze all',
    cancel: 'Cancel',
    nothingToAnalyze: 'Nothing to analyze — every game already has one.',
    allAnalyzed: 'All games analyzed',
    analysisFailed: 'Analysis failed.',
    analyzingProgress: (gameIndex: number, gamesTotal: number) =>
      `Analyzing game ${gameIndex} of ${gamesTotal}`,
    positionsProgress: (done: number, total: number) => `(${done}/${total} positions)`,
    analyzed: (analyzed: number, total: number) =>
      analyzed === total
        ? `Analyzed ${analyzed} game${analyzed === 1 ? '' : 's'}.`
        : `Analyzed ${analyzed} of ${total} games — stopped early.`,
    someFailed: (analyzed: number, failed: number, total: number) =>
      `Analyzed ${analyzed} of ${total} games — ${failed} couldn't be saved.`,
  },
  manualGame: {
    noResult:
      'PGN has no final result — add a [Result "1-0"], [Result "0-1"] or [Result "1/2-1/2"] header.',
    missingPlayers: 'PGN is missing White/Black player headers.',
    badMovetext: 'Could not parse this PGN — check the move text is valid.',
    noMoves: 'PGN has no moves — paste the full game, not just its headers.',
    duplicate: 'This game is already in Blitzr.',
    variant: 'Only standard chess games are supported, not variants.',
    notInGame: (username: string) =>
      `Neither player is ${username} — pick the side you played, or "Not me" to keep it out of your stats.`,
  },
  setup: {
    message:
      'To get started, copy .env.example to .env.local and set CHESSCOM_USERNAME, LICHESS_USERNAME or both to your usernames there, then restart Blitzr.',
  },
  sync: {
    button: 'Sync games',
    syncing: 'Syncing…',
    progress: (done: number, total: number) => `Syncing ${done}/${total} months…`,
    failed: 'Sync failed.',
    rateLimited: 'Chess.com is rate-limiting requests — try again in a few minutes.',
    userNotFound: (username: string) => `Chess.com has no player named "${username}".`,
    noUsername:
      'This is a Chess.com game and CHESSCOM_USERNAME is not set — set it in .env.local, or pick the side you played.',
    noAnyUsername:
      'Neither CHESSCOM_USERNAME nor LICHESS_USERNAME is set — set one in .env.local, or pick the side you played.',
    lichessRateLimited: 'Lichess is rate-limiting requests — try again in a few minutes.',
    lichessUserNotFound: (username: string) => `Lichess has no player named "${username}".`,
    noLichessUsername:
      'This is a Lichess game and LICHESS_USERNAME is not set — set it in .env.local, or pick the side you played.',
    synced: (archives: number, games: number) =>
      `Synced ${archives} archive${archives === 1 ? '' : 's'}, ${games} game${games === 1 ? '' : 's'} added.`,
    analyzeNew: 'Analyze them',
    imported: (added: number, skipped: number) =>
      `Imported ${added} game${added === 1 ? '' : 's'} from Chess.com exports, ${skipped} already in Blitzr.`,
    showImported: 'Show them',
    importedTitle: 'Games imported from Chess.com exports',
    inboxUnreadable: "Can't read the BLITZR_PGN_INBOX folder — check the path in .env.local.",
    inboxBadFile: (file: string, reason: string) =>
      `Couldn't import ${file}, so it was kept: ${reason}`,
  },
  addPgn: {
    button: 'Add game by PGN',
    title: 'Add game by PGN',
    placeholder: 'Paste PGN here…',
    submit: 'Add game',
    adding: 'Adding…',
    genericError: 'Could not add this game.',
    sideLabel: 'You played',
    sides: {
      auto: 'Detect from my username',
      white: 'White',
      black: 'Black',
      notMine: 'Not me (keep out of my stats)',
    },
  },
  drill: {
    hint: 'Hint',
    correct: 'Correct!',
    correctWithHelp: 'Correct, with help — it comes back tomorrow.',
    notQuite: (moves: string) => `Not quite — the move was ${moves}.`,
    alsoGood: (moves: string) => `Good move too — the engine preferred ${moves}.`,
    checkingMove: 'Checking your move…',
    or: 'or',
    next: 'Next',
    findPreparedMove: 'Find your prepared move',
    findBestMove: 'Find the best move',
    findPunish: 'Your opponent just blundered — punish it',
    findMate: 'You have a forced mate — find the first move',
    kinds: {
      deviation: 'Repertoire deviation',
      blunder: 'Blunder',
      punish: 'Missed punishment',
      mate: 'Missed mate',
    },
    cardOf: (index: number, total: number) => `Card ${index} of ${total}`,
    retryNote: 'missed earlier, one more try (not graded)',
    hintText: (pieces: string) => `Hint: it's a ${pieces} move.`,
    theirMistake: (reason: string) => `Their last move: ${reason}`,
    yourNote: 'Your note on this game',
    keySpace: 'Space',
    keyEnter: 'Enter',
    undo: 'Undo',
    undoFailed: "Couldn't undo that answer.",
    autoAdvance: 'Go to the next card after a correct answer',
    saveFailed: (n: number) =>
      n === 1
        ? "Couldn't save an answer, so its card keeps its old schedule."
        : `Couldn't save ${n} answers, so their cards keep their old schedule.`,
    retrySave: 'Try again',
    sessionComplete: 'Session complete',
    tally: (correct: number, incorrect: number, total: number) =>
      `${correct} correct, ${incorrect} incorrect out of ${total}.`,
    shuffleAndRestart: 'Shuffle and restart',
    moreDue: (n: number) => `${n} more due — load more`,
    nothingToDrillYet:
      'Nothing to drill yet — build a repertoire and analyze some games to start building a deck.',
    noCardsDue: (filtered: boolean, total: number) =>
      `No ${filtered ? 'matching cards' : 'cards'} due right now (${total} in your deck) — nice work. Check back later.`,
  },
  lessonPractice: {
    study: 'Study',
    quiz: 'Quiz',
    playedGames: (games: number, wins: number, draws: number, losses: number) =>
      `You've played this in ${games} of your games (${winsDrawsLossesEn(wins, draws, losses)})`,
    neverPlayed: "You haven't played this exact line in any synced games yet",
    seeOpeningStats: 'see your opening stats',
    progressSaveFailed: "Couldn't save your progress on this lesson.",
    reachedGames: (games: number, wins: number, draws: number, losses: number) =>
      `Your games with these pieces, pawns aside: ${games} (${winsDrawsLossesEn(wins, draws, losses)})`,
    reachedGame: (opponent: string, result: string) => `vs ${opponent} (${result})`,
    neverReached: 'None of your synced games has reached these pieces yet, pawns aside',
    addToRepertoire: 'Add to my repertoire',
    addedToRepertoire: (n: number, color: 'white' | 'black') =>
      n === 0
        ? `This line is already in your ${color} repertoire.`
        : `Added ${n} move${n === 1 ? '' : 's'} to your ${color} repertoire.`,
  },
  lessonQuiz: {
    lineComplete: 'Line complete!',
    playingAs: (color: string, move: number, total: number) =>
      `Playing as ${color} — move ${move} of ${total}`,
    opponentsMove: "Opponent's move…",
    restart: '⟲ Restart',
    showMove: '💡 Show move',
    perfect: 'Played it perfectly — no mistakes or hints.',
    summary: (mistakes: number, hints: number) =>
      `${mistakes} mistake${mistakes === 1 ? '' : 's'}, ${hints} hint${hints === 1 ? '' : 's'} used.`,
    notQuiteTryAgain: 'Not quite — try again.',
    keyboardHint: 'H → Show move · R → Restart',
  },
  endgamePlayout: {
    play: 'Play it out',
    yourMove: (color: string, move: number) => `Playing as ${color} — move ${move}`,
    engineThinking: 'Stockfish is defending…',
    won: (moves: number) => `Done in ${moves} move${moves === 1 ? '' : 's'}!`,
    held: (moves: number) => `Draw held — ${moves} move${moves === 1 ? '' : 's'}!`,
    drawn: 'Drawn — the win slipped away. Restart and try again.',
    lost: 'Checkmated — restart and try again.',
    goalMate: 'Checkmate the engine while it defends.',
    goalPromotion: 'Promote your pawn while the engine tries to stop it.',
    goalDraw: 'Hold the draw while the engine plays to win.',
    engineFailed: "The engine couldn't start, so it can't reply. Reload the page to try again.",
  },
  playBot: {
    title: 'Play vs Stockfish',
    subtitle: (move: string) => `From your game, after ${move}`,
    fromStart: 'From your game, at the start',
    backToGame: '← Back to the game',
    strength: 'Bot strength',
    strengthLocked: 'Resign or restart to change it.',
    fullStrength: 'Full strength',
    eloLabel: (elo: number, approximate: boolean) => `${approximate ? '~' : ''}${elo}`,
    approximateHelp: "Levels under 1320 use Stockfish's Skill Level, so their rating is a guess.",
    thinking: 'Stockfish is thinking…',
    won: (moves: number) => `You won in ${moves} move${moves === 1 ? '' : 's'}!`,
    drawn: 'Draw.',
    lost: 'You lost.',
    resign: 'Resign',
    takeBack: 'Take back',
    saved: 'Game saved.',
    analyzeIt: 'Analyze it →',
    saveFailed: "Couldn't save this game.",
    you: 'You',
    restart: 'Restart',
  },
  aboutOpening: {
    about: (name: string) => `About ${name}`,
    source: (host: string) => `Source: ${host}`,
  },
  knightIcon: {
    playingAs: (color: string) => `Playing as ${color}`,
  },
  repertoire: {
    title: 'Repertoire',
    modesLabel: 'Repertoire mode',
    deleteLine: 'Delete this line',
    alternativesHere: 'Alternatives here:',
    failedToSave: 'Failed to save move.',
    failedToDelete: 'Failed to delete.',
    build: 'Build',
    quiz: 'Quiz',
    nextLine: 'Next line',
    quizLine: (n: number, total: number) => `Line ${n} of ${total}, from memory`,
    noLinesToQuiz: 'No lines with a move of yours to quiz yet. Build some first.',
    helpAriaLabel: 'How to use this screen',
    helpTitle: 'How to use this screen',
    helpP1: `A repertoire is the set of opening moves you've decided to play and practice, one tree per color. Building it here means picking the move(s) you want to play (or expect from the opponent) at each position you'll actually reach — so your games and drills check you against your own plan, not chess theory in general.`,
    helpP2: `Drag, or click a piece then a destination, to record your prep. Playing a move that's already in the tree just navigates into it; a new move adds a branch. Multiple branches from the same position are fine — that's how you prepare for more than one opponent try.`,
    noMovesYet:
      'No moves recorded yet — drag a piece on the board to start building this repertoire.',
    gapsTitle: 'Where your games leave your prep',
    gapsTooltip:
      'The lines your games most often played past the end of this tree (or an opponent move it has no answer for). Click one to jump to where the next move would go.',
    gapGames: (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`,
  },
  gamesPage: {
    title: 'Games',
    searchPlaceholder: 'Search by opponent name…',
    // The range only when it isn't every game.
    gameCount: (total: number, from: number, to: number) =>
      `${total} ${total === 1 ? 'game' : 'games'}${from > 1 || to < total ? ` · ${from}–${to}` : ''}`,
    allResults: 'All results',
    allColors: 'All colors',
    allTimeClasses: 'All time classes',
    allRated: 'Rated & unrated',
    rated: 'Rated only',
    unrated: 'Unrated only',
    practiceOnly: 'Practice games',
    favoritesOnly: 'Favorites only',
    anyAccuracy: 'Any accuracy',
    filters: 'Filters',
    filtersActive: (n: number) => `Filters, ${n} active`,
    clearFilters: 'Clear filters',
    ratedFilter: 'Rated',
    setupAnalyze:
      'Next, click "Analyze all" to find your blunders. Stockfish runs in this browser tab and keeps going while you browse other pages.',
  },
  blundersPage: {
    title: 'Blunders',
    summary: (blunders: number, analyzed: number, total: number) =>
      `${blunders} ${blunders === 1 ? 'blunder' : 'blunders'} across ${analyzed} of ${total} synced games analyzed by Stockfish.`,
    jumpTo: 'Jump to',
    breakdown: 'Breakdown',
  },
  dateRangeFilter: {
    from: 'From',
    to: 'To',
    clear: 'Clear',
    loading: 'Updating stats…',
    presets: {
      allTime: 'All time',
      today: 'Today',
      last3Days: 'Last 3 days',
      lastWeek: 'Last week',
      last2Weeks: 'Last 2 weeks',
    },
  },
  accuracyTrend: {
    title: 'Accuracy over time',
    caption: (window: number) =>
      `Each dot is one analyzed game; the line is your rolling average over the last ${window} games.`,
    empty: 'No analyzed games in this range yet.',
    tooltipAverage: (n: number) => `${n}-game average`,
    showDots: 'Show individual games',
  },
  drillPage: {
    title: 'Drill',
  },
  puzzles: {
    toMove: (color: 'white' | 'black'): string =>
      color === 'white' ? 'White to move' : 'Black to move',
    mateIn: (n: number) => `Mate in ${n}`,
    defendMateIn: (n: number) => `Stop mate in ${n}`,
    defendPrompt: 'Your opponent threatens mate. Find the move that stops it.',
    allowsMate: 'That allows mate — try again.',
    savesLabel: 'Moves that stop the mate',
    inTheGameLabel: 'What happened in the game',
    incorrect: 'Not quite — try again.',
    solved: 'Solved!',
    saveFailed: "Couldn't save your progress, so this puzzle will show as unsolved after a reload.",
    retrySave: 'Try again',
    revealedTitle: 'Solution',
    reveal: 'Reveal solution',
    solvedBadge: 'Solved',
    points: (n: number) => (n === 1 ? '1 point' : `${groupedEn.format(n)} points`),
    pointsHelp: (perMove: number, fail: number) =>
      `First solve: +${perMove} per move of the mate. Wrong move: −${fail}. Never below 0.`,
    rating: (rating: number) => `rated ${rating}`,
    viewOnLichess: 'View on Lichess',
    choosePromotion: 'Promote to:',
  },
  puzzlesPage: {
    title: 'Puzzles',
    intro:
      'Forced-mate puzzles — play out the winning line yourself, or find the move that stops one. No hints, no engine.',
    solvedCount: (solved: number, total: number) => `${solved} of ${total} solved`,
    empty: 'No puzzles loaded yet.',
    noneMatch: 'No puzzles match these filters.',
    previous: 'Previous puzzle',
    next: 'Next puzzle',
    nextUnsolved: 'Next unsolved ▶',
    backToList: '← All puzzles',
    filters: {
      allStatus: 'All',
      solvedOnly: 'Solved',
      unsolvedOnly: 'Unsolved',
      allColors: 'Any color',
      allMateIn: 'Any length',
      allKinds: 'Mate or defend',
      mateKind: 'Give mate',
      defendKind: 'Stop mate',
      statusGroup: 'Progress',
      colorGroup: 'Side to move',
      kindGroup: 'Goal',
    },
  },
  learnPage: {
    title: 'Learn',
    intro:
      'Short, plain-language introductions to common openings, endgames and classic positions — not a repertoire, just the ideas behind one natural line, move by move.',
    defenses: 'Defenses',
    endgames: 'Endgames',
    positions: 'Positions',
    categoryFilter: 'Lesson type',
    colorFilter: 'Your side',
    goalFilter: 'Goal',
    allGoals: 'Win or draw',
    goalWin: 'To win',
    goalDraw: 'To draw',
    noMatches: 'No lessons match these filters.',
    statusFilter: 'Progress',
    status: { all: 'Any progress', pending: 'Pending', done: 'Done' },
    quizDone: 'Quiz ✓',
    notStarted: 'Not started',
    inProgress: 'In progress',
    wonAt: (level: string) => `Won · ${level}`,
    heldAt: (level: string) => `Held · ${level}`,
  },
  openingsPage: {
    title: 'Openings',
    intro: 'Grouped by ECO family. Click a row to see the specific named lines within it.',
  },
  gamePage: {
    clock: 'Clock',
    actions: 'Game actions',
    noEco: 'no ECO',
    ecoTooltip:
      'ECO code — a standard reference number for this opening, used to group games by opening regardless of the exact move order',
    learnMoreAboutOpening: 'Learn more about this opening',
    viewOnChessCom: 'View on Chess.com',
    viewOnLichess: 'View on Lichess',
    unparsedMoves: `This game's moves couldn't be parsed (likely a non-standard variant) — showing the raw PGN instead.`,
    notMine: 'not your game — kept out of your stats',
    practiceNote: 'practice vs the bot — kept out of your stats',
    practiceSource: 'original game',
    playAgain: 'Play again',
    practiceGames: 'Practice games from this one',
    practiceFrom: (move: string) => `from ${move}`,
    practiceFromStart: 'from the start',
    practiceRecord: (won: number, drawn: number, lost: number) =>
      `${won} won, ${drawn} drawn, ${lost} lost`,
    practiceBestWin: (elo: number) => `beat Stockfish ${elo}`,
    deletePracticeConfirm: 'Delete this practice game and its analysis?',
    deleteGame: 'Delete game',
    deleteGameConfirm: 'Delete this pasted game, its analysis and its drill cards?',
    note: 'Note',
    addNote: 'Add a note',
    editNote: 'Edit note',
    notePlaceholder: 'Why did this game go the way it did?',
    saveNote: 'Save',
    cancelNote: 'Cancel',
    noteTooLong: (max: number) => `The note is too long: ${max} characters at most.`,
    noteSaveFailed: "The note couldn't be saved.",
  },
  liveAnalysis: {
    panelTitle: 'Engine lines',
    thinking: 'Thinking…',
    yourLine: 'Your line:',
    playLine: 'Play this line on the board',
    lineQueued: 'Queued — step through it with ◀/▶',
    resetLine: 'Clear this line — back to where you started exploring',
    gameOver: 'Game over: no moves left to search.',
  },
  routeStatus: {
    errorTitle: 'Something went wrong',
    errorBody:
      'This page failed to load. It may be temporary: Chess.com or Lichess down, or the database busy.',
    retry: 'Retry',
    notFoundTitle: 'Not found',
    notFoundBody: "This page doesn't exist, or the game was deleted.",
    backToGames: 'Back to games',
    loading: 'Loading…',
  },
  vision: {
    title: 'Board vision',
    intro: 'Learn the squares and read moves at a glance.',
    statsLink: 'Stats',
    modeLabel: 'Mode',
    sideLabel: 'Side',
    timeModeLabel: 'Type',
    modes: {
      squares: 'Find the square',
      piece: 'Move the piece',
      game: 'Play the game',
      middlegame: 'From the middlegame',
    },
    modeHelp: {
      squares: 'Click the named square on an empty board.',
      piece: 'Move the piece to the named square.',
      game: 'Play your side of one of your games, move by move, from its notation.',
      middlegame: 'Like Play the game, starting in the middle of a game.',
    },
    sides: { white: 'White', black: 'Black', both: 'Both' },
    timeModes: { time: 'Time trial', streak: 'Streak' },
    timeModeHelp: {
      time: 'As many as you can in 30 seconds.',
      streak: 'No clock — one miss ends the run.',
    },
    start: 'Start',
    stop: 'Stop',
    playAgain: 'Play again',
    findSquare: 'Find the square',
    moveThePiece: 'Move the piece',
    viewFrom: (color: 'white' | 'black'): string =>
      color === 'white' ? "From White's side" : "From Black's side",
    playTheMove: 'Play the move',
    moveTo: (piece: string, square: string) => `${piece} to ${square}`,
    enPassant: 'e.p.',
    opponentMoving: 'Opponent is moving…',
    loadingGame: 'Loading a game…',
    newGame: 'New game',
    fromYourGames: 'From one of your games',
    generatedGame: 'A generated game (no synced games)',
    score: 'Score',
    mistakes: 'Mistakes',
    correctWas: (answer: string) => `It was ${answer}`,
    timeUp: "Time's up",
    streakOver: 'Streak over',
    stopped: 'Stopped',
    best: (n: number) => `Best: ${n}`,
    newBest: 'New best!',
    showCoordinates: 'Show coordinates',
    saveFailed: "Couldn't save this run.",
    retrySave: 'Retry',
    stats: {
      title: 'Board vision stats',
      intro: 'Every finished run, by mode and type.',
      back: 'Back to board vision',
      mode: 'Mode',
      type: 'Type',
      runs: 'Runs',
      best: 'Best',
      average: 'Avg. (last 10)',
      last: 'Last',
      empty: 'No runs yet — finish one on Board vision to see it here.',
      chartLabel: (mode: string, type: string) => `${mode} — ${type}: score per run`,
    },
  },
  metadata: {
    title: 'Blitzr',
    description:
      'Train on your own blunders, not generic puzzles — a local chess trainer built from your real Chess.com and Lichess games.',
  },
}

type Strings = typeof en

const es: Strings = {
  common: {
    close: 'Cerrar',
    show: 'Mostrar',
    pagination: {
      label: 'Páginas',
      previous: 'Página anterior',
      next: 'Página siguiente',
      page: (n: number) => `Página ${n}`,
    },
    vs: 'vs',
    vsOpponent: (opponent: string, date: string) => `contra ${opponent} · ${date}`,
    betterWas: 'Mejor era',
    color: { white: 'Blancas', black: 'Negras' },
    result: { win: 'Victoria', draw: 'Tablas', loss: 'Derrota' },
    site: { chesscom: 'Chess.com', lichess: 'Lichess' },
    timeClass: {
      ultraBullet: 'UltraBullet',
      bullet: 'Bala',
      blitz: 'Blitz',
      rapid: 'Rápidas',
      daily: 'Diaria',
      classical: 'Clásica',
      correspondence: 'Por correspondencia',
      practice: 'Práctica',
      coach: 'Entrenador',
      unknown: 'Desconocido',
    },
    pawns: (n: number) => `${n.toFixed(1)} peones`,
  },
  nav: {
    today: 'Hoy',
    games: 'Partidas',
    openings: 'Aperturas',
    learn: 'Aprender',
    repertoire: 'Repertorio',
    drill: 'Entrenar',
    blunders: 'Errores',
    puzzles: 'Problemas',
    vision: 'Visión',
    collapse: 'Contraer',
    expand: 'Expandir',
  },
  today: {
    title: 'Hoy',
    noGames:
      'Aún no hay partidas — sincroniza tu historial de Chess.com o Lichess para llenar esta página.',
    goToGames: 'Ir a Partidas',
    drillTitle: 'Entrenar',
    sessionCards: (n: number): string =>
      n === 1 ? 'tarjeta en la sesión de hoy' : 'tarjetas en la sesión de hoy',
    dueTotal: (n: number) => `${n} ${n === 1 ? 'pendiente' : 'pendientes'}`,
    dueKinds: {
      deviation: (n: number) => `${n} de repertorio`,
      blunder: (n: number) => `${n} ${n === 1 ? 'error' : 'errores'}`,
      punish: (n: number) => `${n} sin castigar`,
      mate: (n: number) => `${n} ${n === 1 ? 'mate perdido' : 'mates perdidos'}`,
    },
    streak: (days: number) => `Racha de ${days} ${days === 1 ? 'día' : 'días'}`,
    noStreak: 'Entrena hoy para empezar una racha',
    keepStreak: 'Entrena hoy para mantenerla',
    streakWeek: 'Días entrenados esta semana (hoy a la derecha)',
    drilledDay: (day: string, drilled: boolean) =>
      `${day}: ${drilled ? 'entrenaste' : 'no entrenaste'}`,
    startDrill: 'Empezar a entrenar',
    accuracyTitle: 'Últimos 7 días',
    ratingGapLabel: 'Resultado según el rival',
    ratingGaps: { stronger: 'Más fuertes', similar: 'Parecidos', weaker: 'Más débiles' },
    ratingGapDetail:
      'Tus partidas puntuables, contra rivales con más de 100 puntos por encima de ti, a menos de 100 y más de 100 por debajo (partidas entre paréntesis).',
    afterLossLabel: 'Justo después de perder',
    afterLossDetail: (after: number, afterGames: number, other: number, otherGames: number) =>
      `${after}% (${afterGames}) frente a ${other}% el resto (${otherGames})`,
    afterLossHelp:
      'Tu resultado en las partidas que acabaron hasta una hora después de una derrota, frente a todas las demás (sin contar las de días por jugada). Mucho más bajo tras perder: señal de tomarte un descanso.',
    accuracyVsAverage: (games: number, overall: number) =>
      `Precisión en ${games} ${games === 1 ? 'partida' : 'partidas'}, frente a un ${overall}% de media`,
    noRecentGames: 'No hay partidas analizadas en los últimos 7 días.',
    seeBlunders: 'Ver errores',
    record: (w: number, l: number, d: number) => `${w} ganadas · ${l} perdidas · ${d} tablas`,
    focusTitle: 'En qué centrarte',
    weakSpotLabel: 'Más errores esta semana',
    weakSpotDetail: (n: number) => `${n} ${n === 1 ? 'error' : 'errores'}`,
    drillOpening: 'Entrénala',
    worstBlunderLabel: 'Peor error de la semana',
    reviewIt: 'Revisar',
    lossesHeading: (n: number) => `${n} ${n === 1 ? 'derrota' : 'derrotas'} esta semana`,
    lossReasons: {
      timeout: 'por tiempo',
      resigned: 'por abandono',
      checkmate: 'por jaque mate',
      abandoned: 'por desconexión',
      other: 'otras',
    } satisfies Record<LossReason, string>,
    timeTroubleLosses: (n: number, ahead: number) =>
      `${n} de ellas con apuros de tiempo${ahead > 0 ? `, ${ahead} yendo por delante` : ''}`,
    timeTroubleTooltip:
      'Perdidas por tiempo, o con menos de una décima parte de tu tiempo inicial tras tu última jugada (así solo cuentan las partidas con reloj en cada jugada). Yendo por delante: partidas analizadas cuya última posición era mejor para ti, así que las perdió el reloj, no la posición.',
    lessonLabel: 'Lección sugerida',
    lessonDetail: (n: number) =>
      `Llegaste a ella en ${n} ${n === 1 ? 'partida' : 'partidas'} esta semana`,
    studyLesson: 'Estudiar',
    endgameLessonLabel: 'Final sugerido',
    endgameLessonDetail: (n: number) =>
      `${n} de tus partidas ${n === 1 ? 'llegó' : 'llegaron'} a estas piezas, sin contar peones`,
    noWeakSpot: 'Ningún error en las partidas analizadas esta semana.',
    repertoireLabel: 'Repertorio',
    repertoireDeviations: (deviated: number, considered: number) =>
      `Te saliste en ${deviated} de tus últimas ${considered} partidas`,
    noRepertoire: 'Aún no tienes un repertorio con el que comparar tus partidas.',
    buildRepertoire: 'Crea uno',
    lastGameTitle: 'Última partida',
    lastGameVs: (opponent: string) => `contra ${opponent}`,
    notAnalyzed: 'Aún sin analizar.',
    lastGameAccuracy: (accuracy: number) => `${accuracy}% de precisión`,
    firstBlunder: (move: number) => `Primer error en la jugada ${move}`,
    noBlunders: 'Sin errores',
    noLastGame: 'Aún no hay partidas.',
    lastSynced: (ago: string) => `Última sincronización ${ago}`,
    puzzleTitle: 'Siguiente problema',
    puzzleLabel: (id: number, kind: string) => `#${id} · ${kind}`,
    allPuzzlesSolved: 'Todos los problemas están resueltos.',
    puzzleRetry: 'Viste la solución de este: inténtalo de nuevo.',
  },
  settings: {
    trigger: 'Ajustes',
    title: 'Ajustes',
    darkTheme: 'Tema oscuro',
    boardColors: 'Colores del tablero',
    presets: {
      green: 'Verde',
      brown: 'Marrón',
      blue: 'Azul',
      purple: 'Morado',
      teal: 'Turquesa',
      slate: 'Pizarra',
      grey: 'Gris',
    },
    analysisStrength: 'Fuerza del análisis',
    analysisStrengthHint:
      'Tiempo de cálculo del motor por jugada — más profundo es más lento pero más preciso',
    analysisStrengths: { fast: 'Rápido', normal: 'Normal', deep: 'Profundo' },
    hideEngineHints: 'Ocultar barra de evaluación y flecha de mejor jugada',
    hideEngineHintsHint: 'Revisa una partida sin spoilers del motor',
    showCoordinates: 'Mostrar coordenadas del tablero',
    moveNotation: 'Notación de jugadas',
    moveNotations: { figurine: 'Iconos', letters: 'Letras' },
    moveSounds: 'Sonido de jugadas',
    moveSoundsCredit: 'Sonidos © Chess.com, cargados desde su web',
    pieceSet: 'Piezas',
    pieceSetDefault: 'Clásicas',
    pieceSetCredit: 'Juegos de piezas de Lichess, cargados desde su web',
    trainingOrientation: 'Orientación del tablero en lecciones y problemas',
    trainingOrientations: {
      auto: 'Bando que juega',
      white: 'Siempre blancas',
      black: 'Siempre negras',
    },
    playSpeed: 'Velocidad de reproducción',
    playSpeeds: { slow: 'Lenta', normal: 'Normal', fast: 'Rápida' },
    playSpeedTitle: (ms: number) => `Una jugada cada ${String(ms / 1000).replace('.', ',')} s`,
    preview: 'Vista previa',
    sectionsLabel: 'Secciones de ajustes',
    drillSessionSize: 'Tarjetas por sesión de entrenamiento',
    drillSessionSizeHint: 'Primero las tarjetas más atrasadas',
    autoAdvancePuzzles: 'Pasar al siguiente problema al resolverlo',
    backup: 'Descargar copia de seguridad',
    backupPreparing: 'Preparando…',
    backupHint:
      'Una copia de toda la base de datos. Tu repertorio, el calendario de repasos y el progreso en puzzles no se recuperan volviendo a sincronizar.',
    backupRestoreHint:
      'Para restaurarla, detén Blitzr y reemplaza data/blitzr.db por el archivo descargado.',
    backupFailed: 'No se pudo crear la copia de seguridad.',
    resetPuzzles: 'Reiniciar el progreso en problemas',
    resetPuzzlesHint:
      'Marca todos los problemas como no resueltos, pone tus puntos a 0 y vacía la cola de los que viste la solución.',
    resetPuzzlesSolved: (n: number) =>
      `${n} problema${n === 1 ? '' : 's'} resuelto${n === 1 ? '' : 's'}`,
    resetPuzzlesConfirm: 'No se puede deshacer, salvo restaurando una copia de seguridad.',
    resetPuzzlesConfirmButton: 'Reiniciar',
    resetPuzzlesCancel: 'Cancelar',
    resetPuzzlesDone: 'Progreso en problemas reiniciado.',
    resetPuzzlesFailed: 'No se pudo reiniciar el progreso en problemas.',
    sections: {
      appearance: 'Apariencia',
      playback: 'Sonido y reproducción',
      analysis: 'Análisis',
      training: 'Entrenamiento',
      data: 'Datos',
    },
  },
  gameRow: {
    notMine: 'No eres tú',
    opponentRating: 'Puntuación del rival',
    endReasons: {
      checkmate: 'jaque mate',
      resigned: 'abandono',
      timeout: 'tiempo',
      abandoned: 'abandonada',
      agreed: 'acuerdo',
      repetition: 'repetición',
      timevsinsufficient: 'sin material',
    } as Partial<Record<GameEndReason, string>>,
    addFavorite: 'Añadir a favoritas',
    removeFavorite: 'Quitar de favoritas',
    days: (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`,
  },
  blunderBadge: {
    labels: { serious: 'Grave', severe: 'Muy grave' },
    titles: {
      serious:
        'Un error grave que cuesta lo que costarían 2–4 peones desde una posición igualada — la menos grave de las dos categorías',
      severe:
        'Un error grave que cuesta lo que costarían 4+ peones desde una posición igualada — la más grave de las dos categorías',
    },
  },
  drillFilters: {
    all: 'Todas',
    deviations: 'Desviaciones',
    deviationsTitle: 'Tarjetas de partidas donde te saliste de tus propias jugadas preparadas',
    blunders: 'Errores',
    blundersTitle:
      'Tarjetas de tus propias jugadas que tiraron opciones reales de ganar, según Stockfish',
    punishes: 'Sin castigar',
    punishesTitle:
      'Tarjetas de jugadas en las que tu rival cometió un error y tu respuesta no lo aprovechó',
    mates: 'Mates perdidos',
    matesTitle:
      'Tarjetas de jugadas en las que tenías un mate forzado en 3 o menos y jugaste otra cosa',
    clearOpening: 'Mostrar todas las aperturas',
    typeLabel: 'Tipo de tarjeta',
  },
  gameList: {
    empty:
      'Aún no hay partidas sincronizadas. Haz clic en "Sincronizar partidas" para traer tu historial de Chess.com o Lichess.',
    noMatches: 'Ninguna partida coincide con estos filtros.',
    noPractice: 'Aún no hay partidas de práctica. Usa "Jugar desde aquí" en cualquier partida.',
    selectAll: 'Seleccionar todas las partidas de esta página',
    selectGame: 'Seleccionar esta partida',
    deleteSelected: (n: number) => `Eliminar ${n} seleccionada${n === 1 ? '' : 's'}`,
    deleteSelectedConfirm: (n: number) =>
      `¿Eliminar ${n} partida${n === 1 ? '' : 's'} de práctica y su análisis?`,
    deleted: (n: number) =>
      `${n} partida${n === 1 ? '' : 's'} de práctica eliminada${n === 1 ? '' : 's'}.`,
    headers: {
      favorite: 'Favorita',
      date: 'Fecha',
      color: 'Color',
      site: 'Sitio',
      opponent: 'Rival',
      result: 'Resultado',
      rating: 'Tú',
      accuracy: 'Precisión',
      errors: 'Errores',
      timeClass: 'Ritmo',
    },
    headerTitles: {
      rating: 'Tu color, y tu puntuación en las partidas puntuables. Ordena por puntuación.',
      errors: 'Errores / errores graves',
    },
  },
  openingsTable: {
    empty:
      'Aún no hay partidas sincronizadas. Sincroniza partidas desde la página de Partidas para ver tus estadísticas de aperturas.',
    headers: {
      opening: 'Apertura',
      eco: 'ECO',
      games: 'Partidas',
      wdl: 'V / T / D',
      asWhite: 'Con blancas',
      asBlack: 'Con negras',
      accuracy: 'Precisión',
    },
    accuracyTooltip:
      'Tu precisión media en las partidas analizadas de esta apertura (cuántas, entre paréntesis). A diferencia de los resultados, no depende de lo fuertes que fueran tus rivales.',
  },
  blunderStats: {
    emptyNoAnalyzed:
      'Aún no hay partidas analizadas — abre una partida y haz clic en "Analizar con Stockfish" para empezar a acumular datos.',
    emptyNoBlunders: (n: number) =>
      `No se encontraron errores en tus ${n} ${n === 1 ? 'partida analizada' : 'partidas analizadas'} — limpio por ahora.`,
    byOpening: 'Por apertura',
    byPiece: 'Por pieza',
    byReason: 'Por táctica',
    byPhase: 'Por fase de la partida',
    byPhaseTooltip:
      'Final: como mucho 6 damas, torres, alfiles y caballos en el tablero. Antes, las primeras 10 jugadas cuentan como apertura.',
    byClock: 'Por tiempo restante',
    byClockTooltip:
      'Tus errores graves en partidas con reloj en cada jugada, según cuánto de tu tiempo inicial te quedaba antes de la jugada.',
    byThinkTime: 'Por tiempo pensado',
    byThinkTimeTooltip:
      'Tus errores graves en partidas con reloj en cada jugada, según cuánto pensaste la jugada. Los rápidos piden ir más despacio; los largos, calcular mejor.',
    byColorAndTimeClass: 'Por color y ritmo',
    byColorAndTimeClassTooltip:
      'Tus errores graves por partida analizada, para que un color o ritmo que juegas más no parezca peor solo por eso, y tus puntos sobre todas sus partidas (victoria 1, tablas ½). Partidas entre paréntesis.',
    perGame: (rate: number, games: number) =>
      `${rate.toFixed(1)} errores graves por partida (${games})`,
    score: (pct: number, games: number) => `${pct}% de puntos (${games})`,
    worstBlunders: 'Peores errores',
    worstHeaders: { game: 'Partida', move: 'Jugada', eval: 'Evaluación', details: 'Qué pasó' },
    punishTitle: 'Castigar sus errores',
    punishTooltip:
      'Los errores graves de tus rivales a los que pudiste responder, y cuántas veces tu respuesta fue buena o mejor — el mismo criterio que una tarjeta de error sin castigar',
    punishSummary: (punished: number, chances: number, pct: number) =>
      `Castigaste ${punished} de ${chances} ${chances === 1 ? 'error grave' : 'errores graves'} de tus rivales (${pct}%).`,
    avgSwing: 'Diferencia media',
    avgSwingTooltip: 'Cuántos peones peoró la posición, en promedio, a lo largo de estos errores',
  },
  thrownWins: {
    title: 'Posiciones ganadas sin ganar',
    tooltip: (pct: number) =>
      `Partidas que empataste o perdiste después de que tus opciones de ganar llegaran al ${pct}% (la barra de evaluación), enlazadas a tu mejor posición`,
    summary: (thrown: number, analyzed: number) =>
      thrown === 0
        ? `Ninguna de tus ${analyzed} ${analyzed === 1 ? 'partida analizada' : 'partidas analizadas'} — ganaste cada posición ganadora.`
        : `${thrown} de tus ${analyzed} ${analyzed === 1 ? 'partida analizada' : 'partidas analizadas'} llegaron a una posición ganadora y aun así se escaparon.`,
    headers: {
      game: 'Partida',
      peak: 'Mejor posición',
      slip: 'Se escapó con',
      result: 'Resultado',
    },
    peak: (evaluation: string, move: string | null) =>
      move ? `${evaluation} tras ${move}` : `${evaluation} desde el inicio`,
    playOut: 'Juégala contra el bot',
    result: { draw: 'Tablas', loss: 'Derrota' },
  },
  evalHelp: {
    summary: 'Cómo interpretar esto',
    entries: [
      {
        term: '22… a6',
        body: '— jugada 22, jugada por las negras. Un número simple (22.) es la jugada de las blancas; los puntos suspensivos (22…) marcan la respuesta de las negras.',
      },
      {
        term: '+1.4 / -0.8',
        body: 'cuánta ventaja tienes tú (positivo) o tu rival (negativo), jugaras con el color que jugaras, en una unidad de "peones de ventaja". Combina material y posición en un solo número, así que +1.4 no significa un peón extra literal — solo una ventaja de ese orden.',
      },
      {
        term: 'M7 / -M3',
        body: 'un jaque mate forzado en esa cantidad de jugadas, sin importar cómo responda el rival: M7 lo das tú, -M3 te lo dan a ti. Una vez que se encuentra el mate, el número en peones deja de aplicarse por completo.',
      },
      {
        term: 'Error grave',
        body: 'Una jugada que le costó a quien la jugó tantas opciones de ganar como perder 2 peones desde una posición igualada. Se mide en opciones de ganar, no en peones: pasar de +9 a +6.5 sigue siendo totalmente ganador, así que no cuenta, pero los mismos 2.5 peones desde una posición igualada sí.',
      },
      {
        term: 'Grave / Muy grave',
        body: 'Dos niveles de gravedad dentro de lo que ya cuenta como error grave arriba: costar menos que 4 peones desde una posición igualada se etiqueta Grave, más se etiqueta Muy grave. Ambos cuentan igual como "un error grave" en el resto de la app (entrenamiento, los totales de arriba) — esto es solo una lectura más fina de qué tan malo fue.',
      },
      {
        term: 'Diferencia',
        body: 'Cuántos peones empeoró una jugada la posición para quien la jugó. La "diferencia media" promedia eso a lo largo de un grupo de errores — una forma de ver si una categoría tiende a ser casi-aciertos o desastres directos.',
      },
      {
        term: 'Mejor era …',
        body: 'Lo que Stockfish habría jugado en su lugar, desde la posición justo antes del error. La misma sugerencia se dibuja como una flecha amarilla en el tablero, en la posición que estés viendo en ese momento.',
      },
      {
        term: 'Pieza colgada',
        body: 'Una pieza atacada que no tiene ninguna defensa propia — se puede capturar gratis.',
      },
      {
        term: 'Horquilla',
        body: 'Una pieza que ataca a dos o más piezas enemigas a la vez, de forma que el rival solo puede salvar una.',
      },
      {
        term: 'Clavada',
        body: 'Una pieza que no puede moverse sin exponer a un ataque una pieza más valiosa (normalmente el rey) que tiene detrás.',
      },
      {
        term: 'Enfilada',
        body: 'Lo contrario de una clavada — una pieza valiosa (a menudo el rey) es atacada y obligada a moverse, dejando expuesta a captura una pieza menos valiosa que tenía detrás.',
      },
    ],
  },
  board: {
    navLabels: {
      start: 'Inicio',
      previous: 'Jugada anterior',
      next: 'Jugada siguiente',
      end: 'Final',
      play: 'Reproducir',
      pause: 'Pausar',
    },
    startingPositionButton: 'Posición inicial',
    material: 'Material:',
    exploring: 'Explorando',
    backToGame: 'Volver a la partida',
    movesTab: 'Jugadas',
    sidebarTabs: 'Paneles de la partida',
    endReasons: {
      checkmate: 'Jaque mate',
      winner: 'Ganador',
      draw: 'Tablas',
      resigned: 'Se rindió',
      timeout: 'Perdió por tiempo',
      abandoned: 'Abandonó',
      lost: 'Perdió',
      agreed: 'Tablas de mutuo acuerdo',
      repetition: 'Tablas por repetición',
      timevsinsufficient: 'Tablas: tiempo agotado sin material suficiente',
    },
  },
  positionActions: {
    copyFen: 'Copiar FEN',
    copyPgn: 'Copiar PGN',
    copyPgnAnnotated: 'Incluye las evaluaciones del motor y los relojes, como los exporta Lichess',
    copyLinePgn: 'Copiar PGN de la línea',
    copied: '¡Copiado!',
    openInLichess: 'Lichess ↗',
    playFromHere: 'Jugar desde aquí',
  },
  moveExplanation: {
    startingPosition: 'Posición inicial.',
  },
  flipBoard: {
    ariaLabel: 'Girar tablero',
  },
  planBoard: {
    label: 'Plan',
    navLabels: {
      start: 'Inicio del plan',
      previous: 'Jugada anterior del plan',
      next: 'Jugada siguiente del plan',
      end: 'Final del plan',
    },
  },
  analysisPanel: {
    analyzing: 'Analizando',
    reanalyzing: 'Reanalizando',
    analyzeWithStockfish: 'Analizar con Stockfish',
    reanalyze: 'Reanalizar',
    savedAtStrength: (strength: string) => `Análisis guardado: ${strength}`,
    analysisFailed: 'Error al analizar.',
    saveFailed: 'No se pudo guardar el análisis.',
    moveQualityLink: 'Calidad de jugadas',
    accuracy: 'Precisión',
    you: 'Tú',
    opponent: 'Rival',
    yourMoves: 'Tus jugadas a revisar — pulsa una para verla en el tablero',
    phases: { opening: 'Apertura', middlegame: 'Medio juego', endgame: 'Final' },
    evalGraph: 'Evaluación a lo largo de la partida',
    evalGraphLabel:
      'La barra de evaluación durante toda la partida, de la primera jugada a la última: la parte de las blancas en blanco, la de las negras en negro. Pulsa para ir a una jugada.',
    moveQuality: {
      best: 'Mejor',
      excellent: 'Excelente',
      good: 'Buena',
      inaccuracy: 'Imprecisión',
      mistake: 'Error',
      blunder: 'Error grave',
    },
    moveQualityTitles: {
      mistake:
        'Errores: jugadas que cuestan lo que costarían 0.6–2 peones desde una posición igualada, sin llegar a error grave',
      blunder:
        'Errores graves: jugadas que cuestan lo que costarían 2+ peones desde una posición igualada',
    },
  },
  gameStory: {
    tab: 'Resumen',
    analyzeFirst: 'Analiza esta partida con Stockfish para ver un resumen de cómo fue.',
    standing: {
      crushing: 'claramente ganadora para ti',
      winning: 'ganadora para ti',
      better: 'mejor para ti',
      edge: 'algo mejor para ti',
      equal: 'igualada',
      slightlyWorse: 'algo peor para ti',
      worse: 'peor para ti',
      losing: 'perdedora para ti',
      lost: 'claramente perdida para ti',
    },
    opening: (name: string | null, move: string, standing: string) =>
      `${name ? `La partida empezó como ${name}. ` : ''}Hacia la jugada ${move}, terminada la apertura, la posición era ${standing}.`,
    shortGame: 'La partida terminó antes de acabar la apertura.',
    quiet:
      'Ningún bando cometió un error tan grande como para cambiar quién estaba mejor: una partida estable de principio a fin.',
    turningPointsIntro: (count: number) =>
      count === 1
        ? 'Una jugada cambió el rumbo de la partida:'
        : `${count} jugadas cambiaron el rumbo de la partida:`,
    mine: { mistake: 'Cometiste un error.', blunder: 'Cometiste un error grave.' },
    theirs: {
      mistake: 'Tu rival cometió un error.',
      blunder: 'Tu rival cometió un error grave.',
    },
    mineSlip: 'Dejaste escapar parte de tu ventaja.',
    theirsSlip: 'Tu rival dejó escapar parte de su ventaja.',
    shift: (before: string, after: string) => `La posición pasó de ${before} a ${after}.`,
    missedChance: 'Devolvió la oportunidad que tu rival te acababa de regalar.',
    better: (san: string) => `Era mejor ${san}.`,
    slippedWinTitle: 'Tu mejor momento',
    slippedWin: 'Aquí ibas ganando, pero la victoria se escapó.',
    phases: {
      opening: 'en la apertura',
      middlegame: 'en el medio juego',
      endgame: 'en el final',
    },
    phaseOne: (phase: string, accuracy: number) => `Tu precisión ${phase} fue de ${accuracy}.`,
    phaseRange: (best: string, bestAcc: number, worst: string, worstAcc: number) =>
      `Jugaste mejor ${best} (precisión ${bestAcc}) y te costó más ${worst} (${worstAcc}).`,
    endingLabel: 'Cómo terminó',
    ending: {
      win: {
        checkmate: 'Ganaste por jaque mate.',
        resigned: 'Tu rival abandonó.',
        timeout: 'Tu rival se quedó sin tiempo.',
        abandoned: 'Tu rival dejó la partida.',
        other: 'Ganaste.',
      },
      loss: {
        checkmate: 'Te dieron jaque mate.',
        resigned: 'Abandonaste.',
        timeout: 'Perdiste por tiempo.',
        abandoned: 'Dejaste la partida.',
        other: 'Perdiste.',
      },
      draw: {
        agreed: 'La partida acabó en tablas de mutuo acuerdo.',
        repetition: 'La partida acabó en tablas por repetición.',
        timevsinsufficient:
          'La partida acabó en tablas: se agotó un reloj, pero el otro bando no tenía material para dar mate.',
        other: 'La partida acabó en tablas.',
      },
    },
    finalStanding: (standing: string) => `La posición final era ${standing}.`,
  },
  bulkAnalyze: {
    unanalyzed: (n: number) => `${n} ${n === 1 ? 'partida sin analizar' : 'partidas sin analizar'}`,
    button: 'Analizar todas',
    cancel: 'Cancelar',
    nothingToAnalyze: 'Nada que analizar — todas las partidas ya tienen análisis.',
    allAnalyzed: 'Todas las partidas analizadas',
    analysisFailed: 'Error al analizar.',
    analyzingProgress: (gameIndex: number, gamesTotal: number) =>
      `Analizando partida ${gameIndex} de ${gamesTotal}`,
    positionsProgress: (done: number, total: number) => `(${done}/${total} posiciones)`,
    analyzed: (analyzed: number, total: number) =>
      analyzed === total
        ? `${analyzed} ${analyzed === 1 ? 'partida analizada' : 'partidas analizadas'}.`
        : `${analyzed} de ${total} partidas analizadas — detenido antes de tiempo.`,
    someFailed: (analyzed: number, failed: number, total: number) =>
      `${analyzed} de ${total} partidas analizadas — ${failed} no se ${failed === 1 ? 'pudo' : 'pudieron'} guardar.`,
  },
  manualGame: {
    noResult:
      'El PGN no tiene resultado final — añade una cabecera [Result "1-0"], [Result "0-1"] o [Result "1/2-1/2"].',
    missingPlayers: 'Al PGN le faltan las cabeceras de jugadores White/Black.',
    badMovetext: 'No se pudo interpretar este PGN — revisa que las jugadas sean válidas.',
    noMoves: 'El PGN no tiene jugadas — pega la partida completa, no solo sus cabeceras.',
    duplicate: 'Esta partida ya está en Blitzr.',
    variant: 'Solo se admiten partidas de ajedrez estándar, no variantes.',
    notInGame: (username: string) =>
      `Ninguno de los jugadores es ${username} — elige con qué color jugaste, o "No soy yo" para dejarla fuera de tus estadísticas.`,
  },
  setup: {
    message:
      'Para empezar, copia .env.example a .env.local y pon tus usuarios en CHESSCOM_USERNAME, LICHESS_USERNAME o ambos, luego reinicia Blitzr.',
  },
  sync: {
    button: 'Sincronizar partidas',
    syncing: 'Sincronizando…',
    progress: (done: number, total: number) => `Sincronizando ${done}/${total} meses…`,
    failed: 'Error al sincronizar.',
    rateLimited: 'Chess.com está limitando las peticiones — inténtalo de nuevo en unos minutos.',
    userNotFound: (username: string) => `Chess.com no tiene ningún jugador llamado "${username}".`,
    noUsername:
      'Es una partida de Chess.com y CHESSCOM_USERNAME no está configurado — configúralo en .env.local, o elige con qué color jugaste.',
    noAnyUsername:
      'Ni CHESSCOM_USERNAME ni LICHESS_USERNAME están configurados — configura uno en .env.local, o elige con qué color jugaste.',
    lichessRateLimited:
      'Lichess está limitando las peticiones — inténtalo de nuevo en unos minutos.',
    lichessUserNotFound: (username: string) =>
      `Lichess no tiene ningún jugador llamado "${username}".`,
    noLichessUsername:
      'Es una partida de Lichess y LICHESS_USERNAME no está configurado — configúralo en .env.local, o elige con qué color jugaste.',
    synced: (archives: number, games: number) =>
      `${archives} ${archives === 1 ? 'archivo sincronizado' : 'archivos sincronizados'}, ${games} ${games === 1 ? 'partida añadida' : 'partidas añadidas'}.`,
    analyzeNew: 'Analizarlas',
    imported: (added: number, skipped: number) =>
      `${added} ${added === 1 ? 'partida importada' : 'partidas importadas'} de exportaciones de Chess.com, ${skipped} ya en Blitzr.`,
    showImported: 'Verlas',
    importedTitle: 'Partidas importadas de exportaciones de Chess.com',
    inboxUnreadable: 'No se puede leer la carpeta BLITZR_PGN_INBOX — revisa la ruta en .env.local.',
    inboxBadFile: (file: string, reason: string) =>
      `No se pudo importar ${file}, así que se ha conservado: ${reason}`,
  },
  addPgn: {
    button: 'Añadir partida por PGN',
    title: 'Añadir partida por PGN',
    placeholder: 'Pega el PGN aquí…',
    submit: 'Añadir partida',
    adding: 'Añadiendo…',
    genericError: 'No se pudo añadir esta partida.',
    sideLabel: 'Jugaste con',
    sides: {
      auto: 'Detectar por mi usuario',
      white: 'Blancas',
      black: 'Negras',
      notMine: 'No soy yo (fuera de mis estadísticas)',
    },
  },
  drill: {
    hint: 'Pista',
    correct: '¡Correcto!',
    correctWithHelp: 'Correcto, con ayuda — vuelve mañana.',
    notQuite: (moves: string) => `No exactamente — la jugada era ${moves}.`,
    alsoGood: (moves: string) => `También es buena — el motor prefería ${moves}.`,
    checkingMove: 'Comprobando tu jugada…',
    or: 'o',
    next: 'Siguiente',
    findPreparedMove: 'Encuentra tu jugada preparada',
    findBestMove: 'Encuentra la mejor jugada',
    findPunish: 'Tu rival acaba de cometer un error — castígalo',
    findMate: 'Tienes un mate forzado — encuentra la primera jugada',
    kinds: {
      deviation: 'Desviación del repertorio',
      blunder: 'Error',
      punish: 'Error sin castigar',
      mate: 'Mate perdido',
    },
    cardOf: (index: number, total: number) => `Tarjeta ${index} de ${total}`,
    retryNote: 'fallada antes, un intento más (no puntúa)',
    hintText: (pieces: string) => `Pista: es una jugada de ${pieces}.`,
    theirMistake: (reason: string) => `Su última jugada: ${reason}`,
    yourNote: 'Tu nota sobre esta partida',
    keySpace: 'Espacio',
    keyEnter: 'Intro',
    undo: 'Deshacer',
    undoFailed: 'No se pudo deshacer la respuesta.',
    autoAdvance: 'Pasar a la siguiente tarjeta tras acertar',
    saveFailed: (n: number) =>
      n === 1
        ? 'No se pudo guardar una respuesta, así que su tarjeta mantiene su programación anterior.'
        : `No se pudieron guardar ${n} respuestas, así que sus tarjetas mantienen su programación anterior.`,
    retrySave: 'Reintentar',
    sessionComplete: 'Sesión completa',
    tally: (correct: number, incorrect: number, total: number) =>
      `${correct} correctas, ${incorrect} incorrectas de ${total}.`,
    shuffleAndRestart: 'Mezclar y reiniciar',
    moreDue: (n: number) => `${n} más pendientes — cargar más`,
    nothingToDrillYet:
      'Aún no hay nada que entrenar — arma un repertorio y analiza algunas partidas para empezar a construir un mazo.',
    noCardsDue: (filtered: boolean, total: number) =>
      `No hay ${filtered ? 'tarjetas que coincidan' : 'tarjetas'} pendientes ahora mismo (${total} en tu mazo) — buen trabajo. Vuelve más tarde.`,
  },
  lessonPractice: {
    study: 'Estudiar',
    quiz: 'Cuestionario',
    playedGames: (games: number, wins: number, draws: number, losses: number) =>
      `Has jugado esto en ${games} de tus partidas (${winsDrawsLossesEs(wins, draws, losses)})`,
    neverPlayed: 'Aún no has jugado esta línea exacta en ninguna partida sincronizada',
    seeOpeningStats: 'ver tus estadísticas de apertura',
    progressSaveFailed: 'No se pudo guardar tu progreso en esta lección.',
    reachedGames: (games: number, wins: number, draws: number, losses: number) =>
      `Tus partidas con estas piezas, sin contar peones: ${games} (${winsDrawsLossesEs(wins, draws, losses)})`,
    reachedGame: (opponent: string, result: string) => `vs ${opponent} (${result})`,
    neverReached:
      'Ninguna de tus partidas sincronizadas ha llegado aún a estas piezas, sin contar peones',
    addToRepertoire: 'Añadir a mi repertorio',
    addedToRepertoire: (n: number, color: 'white' | 'black') =>
      n === 0
        ? `Esta línea ya está en tu repertorio con ${color === 'white' ? 'blancas' : 'negras'}.`
        : `${n === 1 ? 'Añadida 1 jugada' : `Añadidas ${n} jugadas`} a tu repertorio con ${color === 'white' ? 'blancas' : 'negras'}.`,
  },
  lessonQuiz: {
    lineComplete: '¡Línea completa!',
    playingAs: (color: string, move: number, total: number) =>
      `Jugando con ${color} — jugada ${move} de ${total}`,
    opponentsMove: 'Jugada del rival…',
    restart: '⟲ Reiniciar',
    showMove: '💡 Mostrar jugada',
    perfect: 'Jugado a la perfección — sin errores ni pistas.',
    summary: (mistakes: number, hints: number) =>
      `${mistakes} ${mistakes === 1 ? 'error' : 'errores'}, ${hints} ${hints === 1 ? 'pista usada' : 'pistas usadas'}.`,
    notQuiteTryAgain: 'No exactamente — inténtalo de nuevo.',
    keyboardHint: 'H → Mostrar jugada · R → Reiniciar',
  },
  endgamePlayout: {
    play: 'Jugarlo',
    yourMove: (color: string, move: number) => `Juegas con ${color} — jugada ${move}`,
    engineThinking: 'Stockfish defiende…',
    won: (moves: number) => `¡Hecho en ${moves} ${moves === 1 ? 'jugada' : 'jugadas'}!`,
    held: (moves: number) => `¡Tablas aguantadas — ${moves} ${moves === 1 ? 'jugada' : 'jugadas'}!`,
    drawn: 'Tablas — se escapó la victoria. Reinicia y vuelve a intentarlo.',
    lost: 'Jaque mate — reinicia y vuelve a intentarlo.',
    goalMate: 'Da jaque mate al motor mientras defiende.',
    goalPromotion: 'Corona tu peón mientras el motor intenta impedirlo.',
    goalDraw: 'Aguanta las tablas mientras el motor juega para ganar.',
    engineFailed:
      'El motor no pudo arrancar, así que no puede responder. Recarga la página para reintentarlo.',
  },
  playBot: {
    title: 'Juega contra Stockfish',
    subtitle: (move: string) => `Desde tu partida, tras ${move}`,
    fromStart: 'Desde tu partida, al inicio',
    backToGame: '← Volver a la partida',
    strength: 'Fuerza del bot',
    strengthLocked: 'Ríndete o reinicia para cambiarla.',
    fullStrength: 'Máxima fuerza',
    eloLabel: (elo: number, approximate: boolean) => `${approximate ? '~' : ''}${elo}`,
    approximateHelp:
      'Los niveles por debajo de 1320 usan el Skill Level de Stockfish, así que su Elo es aproximado.',
    thinking: 'Stockfish está pensando…',
    won: (moves: number) => `¡Ganaste en ${moves} ${moves === 1 ? 'jugada' : 'jugadas'}!`,
    drawn: 'Tablas.',
    lost: 'Has perdido.',
    resign: 'Rendirse',
    takeBack: 'Deshacer',
    saved: 'Partida guardada.',
    analyzeIt: 'Analizarla →',
    saveFailed: 'No se pudo guardar la partida.',
    you: 'Tú',
    restart: 'Reiniciar',
  },
  aboutOpening: {
    about: (name: string) => `Sobre ${name}`,
    source: (host: string) => `Fuente: ${host}`,
  },
  knightIcon: {
    playingAs: (color: string) => `Jugando con ${color}`,
  },
  repertoire: {
    title: 'Repertorio',
    modesLabel: 'Modo del repertorio',
    deleteLine: 'Eliminar esta línea',
    alternativesHere: 'Alternativas aquí:',
    failedToSave: 'No se pudo guardar la jugada.',
    build: 'Construir',
    quiz: 'Cuestionario',
    nextLine: 'Otra línea',
    quizLine: (n: number, total: number) => `Línea ${n} de ${total}, de memoria`,
    noLinesToQuiz: 'Aún no hay líneas con jugadas tuyas para repasar. Crea alguna primero.',
    failedToDelete: 'No se pudo eliminar.',
    helpAriaLabel: 'Cómo usar esta pantalla',
    helpTitle: 'Cómo usar esta pantalla',
    helpP1:
      'Un repertorio es el conjunto de jugadas de apertura que decidiste jugar y practicar, un árbol por color. Construirlo aquí significa elegir la(s) jugada(s) que quieres jugar (o esperas del rival) en cada posición que realmente vayas a alcanzar — así tus partidas y entrenamientos te evalúan contra tu propio plan, no contra la teoría del ajedrez en general.',
    helpP2:
      'Arrastra, o haz clic en una pieza y luego en un destino, para registrar tu preparación. Jugar una jugada que ya está en el árbol simplemente navega hacia ella; una jugada nueva agrega una rama. Tener varias ramas desde la misma posición está bien — así te preparas para más de una posible respuesta del rival.',
    noMovesYet:
      'Aún no hay jugadas registradas — arrastra una pieza en el tablero para empezar a construir este repertorio.',
    gapsTitle: 'Dónde tus partidas salen de tu preparación',
    gapsTooltip:
      'Las líneas en las que tus partidas más a menudo siguieron más allá del final de este árbol (o una jugada del rival a la que no tiene respuesta). Haz clic en una para ir a donde iría la siguiente jugada.',
    gapGames: (n: number) => `${n} ${n === 1 ? 'partida' : 'partidas'}`,
  },
  gamesPage: {
    title: 'Partidas',
    searchPlaceholder: 'Buscar por nombre del rival…',
    gameCount: (total: number, from: number, to: number) =>
      `${total} ${total === 1 ? 'partida' : 'partidas'}${from > 1 || to < total ? ` · ${from}–${to}` : ''}`,
    allResults: 'Todos los resultados',
    allColors: 'Todos los colores',
    allTimeClasses: 'Todos los ritmos',
    allRated: 'Clasificadas y no clasificadas',
    rated: 'Solo clasificadas',
    unrated: 'Solo no clasificadas',
    practiceOnly: 'Partidas de práctica',
    favoritesOnly: 'Solo favoritas',
    anyAccuracy: 'Cualquier precisión',
    filters: 'Filtros',
    filtersActive: (n: number) => `Filtros, ${n} ${n === 1 ? 'activo' : 'activos'}`,
    clearFilters: 'Quitar filtros',
    ratedFilter: 'Clasificación',
    setupAnalyze:
      'Ahora haz clic en "Analizar todas" para encontrar tus errores. Stockfish se ejecuta en esta pestaña del navegador y sigue mientras navegas por otras páginas.',
  },
  blundersPage: {
    title: 'Errores',
    summary: (blunders: number, analyzed: number, total: number) =>
      `${blunders} ${blunders === 1 ? 'error' : 'errores'} en ${analyzed} de ${total} partidas sincronizadas analizadas por Stockfish.`,
    jumpTo: 'Ir a',
    breakdown: 'Desglose',
  },
  dateRangeFilter: {
    from: 'Desde',
    to: 'Hasta',
    clear: 'Borrar',
    loading: 'Actualizando estadísticas…',
    presets: {
      allTime: 'Todo',
      today: 'Hoy',
      last3Days: 'Últimos 3 días',
      lastWeek: 'Última semana',
      last2Weeks: 'Últimas 2 semanas',
    },
  },
  accuracyTrend: {
    title: 'Precisión a lo largo del tiempo',
    caption: (window: number) =>
      `Cada punto es una partida analizada; la línea es tu media móvil de las últimas ${window} partidas.`,
    empty: 'Aún no hay partidas analizadas en este rango.',
    tooltipAverage: (n: number) => `Media de ${n} partidas`,
    showDots: 'Mostrar partidas individuales',
  },
  drillPage: {
    title: 'Entrenar',
  },
  puzzles: {
    toMove: (color: 'white' | 'black') =>
      color === 'white' ? 'Juegan las blancas' : 'Juegan las negras',
    mateIn: (n: number) => `Mate en ${n}`,
    defendMateIn: (n: number) => `Evita el mate en ${n}`,
    defendPrompt: 'Tu rival amenaza mate. Encuentra la jugada que lo evita.',
    allowsMate: 'Eso permite el mate — inténtalo de nuevo.',
    savesLabel: 'Jugadas que evitan el mate',
    inTheGameLabel: 'Lo que pasó en la partida',
    incorrect: 'No exactamente — inténtalo de nuevo.',
    solved: '¡Resuelto!',
    saveFailed:
      'No se pudo guardar tu progreso, así que este problema aparecerá sin resolver al recargar.',
    retrySave: 'Reintentar',
    revealedTitle: 'Solución',
    reveal: 'Ver solución',
    solvedBadge: 'Resuelto',
    points: (n: number) => (n === 1 ? '1 punto' : `${groupedEs.format(n)} puntos`),
    pointsHelp: (perMove: number, fail: number) =>
      `Primera resolución: +${perMove} por cada jugada del mate. Jugada incorrecta: −${fail}. Nunca baja de 0.`,
    rating: (rating: number) => `dificultad ${rating}`,
    viewOnLichess: 'Ver en Lichess',
    choosePromotion: 'Coronar a:',
  },
  puzzlesPage: {
    title: 'Problemas',
    intro:
      'Problemas de mate forzado — juega tú mismo la línea ganadora completa, o encuentra la jugada que lo evita. Sin pistas ni motor.',
    solvedCount: (solved: number, total: number) => `${solved} de ${total} resueltos`,
    empty: 'Aún no hay problemas cargados.',
    noneMatch: 'Ningún problema coincide con estos filtros.',
    previous: 'Problema anterior',
    next: 'Problema siguiente',
    nextUnsolved: 'Siguiente sin resolver ▶',
    backToList: '← Todos los problemas',
    filters: {
      allStatus: 'Todos',
      solvedOnly: 'Resueltos',
      unsolvedOnly: 'Sin resolver',
      allColors: 'Cualquier color',
      allMateIn: 'Cualquier longitud',
      allKinds: 'Dar o evitar mate',
      mateKind: 'Dar mate',
      defendKind: 'Evitar mate',
      statusGroup: 'Progreso',
      colorGroup: 'Bando que mueve',
      kindGroup: 'Objetivo',
    },
  },
  learnPage: {
    title: 'Aprender',
    intro:
      'Introducciones breves y en lenguaje sencillo a aperturas y finales comunes y a posiciones clásicas — no es un repertorio, solo las ideas detrás de una línea natural, jugada por jugada.',
    defenses: 'Defensas',
    endgames: 'Finales',
    positions: 'Posiciones',
    categoryFilter: 'Tipo de lección',
    colorFilter: 'Tu bando',
    goalFilter: 'Objetivo',
    allGoals: 'Ganar o tablas',
    goalWin: 'Para ganar',
    goalDraw: 'Para hacer tablas',
    noMatches: 'Ninguna lección coincide con estos filtros.',
    statusFilter: 'Progreso',
    status: { all: 'Cualquier progreso', pending: 'Pendientes', done: 'Hechas' },
    quizDone: 'Cuestionario ✓',
    notStarted: 'Sin empezar',
    inProgress: 'En curso',
    wonAt: (level: string) => `Ganada · ${level}`,
    heldAt: (level: string) => `Aguantada · ${level}`,
  },
  openingsPage: {
    title: 'Aperturas',
    intro:
      'Agrupadas por familia ECO. Haz clic en una fila para ver las líneas específicas dentro de ella.',
  },
  gamePage: {
    clock: 'Reloj',
    actions: 'Acciones de la partida',
    noEco: 'sin ECO',
    ecoTooltip:
      'Código ECO — un número de referencia estándar para esta apertura, usado para agrupar partidas por apertura sin importar el orden exacto de jugadas',
    learnMoreAboutOpening: 'Aprender más sobre esta apertura',
    viewOnChessCom: 'Ver en Chess.com',
    viewOnLichess: 'Ver en Lichess',
    unparsedMoves:
      'No se pudieron interpretar las jugadas de esta partida (probablemente una variante no estándar) — mostrando el PGN sin procesar en su lugar.',
    notMine: 'no es tu partida — fuera de tus estadísticas',
    practiceNote: 'práctica contra el bot — fuera de tus estadísticas',
    practiceSource: 'partida original',
    playAgain: 'Jugar de nuevo',
    practiceGames: 'Partidas de práctica desde esta',
    practiceFrom: (move: string) => `desde ${move}`,
    practiceFromStart: 'desde el inicio',
    practiceRecord: (won: number, drawn: number, lost: number) =>
      `${won} ${won === 1 ? 'ganada' : 'ganadas'}, ${drawn} en tablas, ${lost} ${lost === 1 ? 'perdida' : 'perdidas'}`,
    practiceBestWin: (elo: number) => `ganaste a Stockfish ${elo}`,
    deletePracticeConfirm: '¿Eliminar esta partida de práctica y su análisis?',
    deleteGame: 'Eliminar partida',
    deleteGameConfirm:
      '¿Eliminar esta partida pegada, su análisis y sus tarjetas de entrenamiento?',
    note: 'Nota',
    addNote: 'Añadir una nota',
    editNote: 'Editar nota',
    notePlaceholder: '¿Por qué fue así esta partida?',
    saveNote: 'Guardar',
    cancelNote: 'Cancelar',
    noteTooLong: (max: number) => `La nota es demasiado larga: ${max} caracteres como máximo.`,
    noteSaveFailed: 'No se pudo guardar la nota.',
  },
  liveAnalysis: {
    panelTitle: 'Líneas del motor',
    thinking: 'Pensando…',
    yourLine: 'Tu línea:',
    playLine: 'Reproducir esta línea en el tablero',
    lineQueued: 'En cola — recórrela con ◀/▶',
    resetLine: 'Borrar esta línea — volver a donde empezaste a explorar',
    gameOver: 'Partida terminada: no quedan jugadas que buscar.',
  },
  routeStatus: {
    errorTitle: 'Algo salió mal',
    errorBody:
      'No se pudo cargar esta página. Puede ser temporal: Chess.com o Lichess caídos, o la base de datos ocupada.',
    retry: 'Reintentar',
    notFoundTitle: 'No encontrado',
    notFoundBody: 'Esta página no existe, o la partida se eliminó.',
    backToGames: 'Volver a las partidas',
    loading: 'Cargando…',
  },
  vision: {
    title: 'Visión del tablero',
    intro: 'Aprende las casillas y lee las jugadas de un vistazo.',
    statsLink: 'Estadísticas',
    modeLabel: 'Modo',
    sideLabel: 'Bando',
    timeModeLabel: 'Tipo',
    modes: {
      squares: 'Encuentra la casilla',
      piece: 'Mueve la pieza',
      game: 'Juega la partida',
      middlegame: 'Desde el medio juego',
    },
    modeHelp: {
      squares: 'Pulsa la casilla indicada en un tablero vacío.',
      piece: 'Mueve la pieza a la casilla indicada.',
      game: 'Juega tu bando de una de tus partidas, jugada a jugada, a partir de su notación.',
      middlegame: 'Como Juega la partida, empezando a mitad de partida.',
    },
    sides: { white: 'Blancas', black: 'Negras', both: 'Ambos' },
    timeModes: { time: 'Contrarreloj', streak: 'Racha' },
    timeModeHelp: {
      time: 'Todas las que puedas en 30 segundos.',
      streak: 'Sin reloj — un fallo termina la ronda.',
    },
    start: 'Empezar',
    stop: 'Parar',
    playAgain: 'Jugar otra vez',
    findSquare: 'Encuentra la casilla',
    moveThePiece: 'Mueve la pieza',
    viewFrom: (color: 'white' | 'black'): string =>
      color === 'white' ? 'Desde las blancas' : 'Desde las negras',
    playTheMove: 'Juega la jugada',
    moveTo: (piece: string, square: string) => `${piece} a ${square}`,
    enPassant: 'a.p.',
    opponentMoving: 'El rival está moviendo…',
    loadingGame: 'Cargando una partida…',
    newGame: 'Nueva partida',
    fromYourGames: 'De una de tus partidas',
    generatedGame: 'Una partida generada (no hay partidas sincronizadas)',
    score: 'Puntuación',
    mistakes: 'Fallos',
    correctWas: (answer: string) => `Era ${answer}`,
    timeUp: 'Se acabó el tiempo',
    streakOver: 'Fin de la racha',
    stopped: 'Parada',
    best: (n: number) => `Mejor: ${n}`,
    newBest: '¡Nuevo récord!',
    showCoordinates: 'Mostrar coordenadas',
    saveFailed: 'No se pudo guardar esta ronda.',
    retrySave: 'Reintentar',
    stats: {
      title: 'Estadísticas de visión del tablero',
      intro: 'Cada ronda terminada, por modo y tipo.',
      back: 'Volver a visión del tablero',
      mode: 'Modo',
      type: 'Tipo',
      runs: 'Rondas',
      best: 'Mejor',
      average: 'Media (últimas 10)',
      last: 'Última',
      empty: 'Aún no hay rondas — termina una en Visión del tablero para verla aquí.',
      chartLabel: (mode: string, type: string) => `${mode} — ${type}: puntuación por partida`,
    },
  },
  metadata: {
    title: 'Blitzr',
    description:
      'Entrena con tus propios errores, no con puzzles genéricos — un entrenador de ajedrez local hecho con tus partidas reales de Chess.com y Lichess.',
  },
}

const STRINGS: Record<Locale, Strings> = { en, es }

export function getStrings(): Strings {
  return STRINGS[getLocale()]
}
