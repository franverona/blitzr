import { notFound } from 'next/navigation'
import { decodeGameIdParam, GAME_NOTE_MAX_LENGTH } from '@/lib/validate'
import Link from 'next/link'
import { getGame, getGameAnalysis, getPracticeGames } from '@/app/actions'
import { BoardView } from '@/components/Board'
import { BoardProvider } from '@/components/BoardContext'
import { BoardNavControls } from '@/components/BoardNavControls'
import { LiveAnalysisProvider } from '@/components/LiveAnalysis'
import { DeleteGameButton } from '@/components/DeleteGameButton'
import { FavoriteButton } from '@/components/FavoriteButton'
import { AnnotationLegend } from '@/components/AnnotationLegend'
import { GameActionsMenu } from '@/components/GameActionsMenu'
import { GameInfoButton } from '@/components/GameInfoButton'
import { GameNote } from '@/components/GameNote'
import {
  GameAnalysisProvider,
  GameStoryPanel,
  MoveQualityLink,
  SymbolsQuizLink,
} from '@/components/GameAnalysisPanel'
import { LiveAnalysisPanel } from '@/components/LiveAnalysisPanel'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { PlayerStrip } from '@/components/PlayerStrip'
import { initialClockSeconds, plyClocks, timeTroublePlies } from '@/lib/clock'
import { PositionActions } from '@/components/PositionActions'
import { ResultBadge } from '@/components/ResultBadge'
import { fetchGameAvatar } from '@/lib/gameAvatars'
import { COACH_EVENT, coachRating, parsePgnHeaders } from '@/lib/chesscom/normalize'
import { formatDateTime } from '@/lib/dates'
import { getStrings } from '@/lib/i18n/strings'
import { isStandardChess } from '@/lib/positions'
import type { Game, MyColor, MyResult } from '@/lib/types'
import { Card } from '@/components/Card'
import { LINK_CLASS, PRACTICE_CARD_ID } from '@/components/styles'
import { Tooltip } from '@/components/Tooltip'
import {
  practiceBotElo,
  practiceRecords,
  practiceTotal,
  type PracticeRecord,
} from '@/lib/practiceGame'
import { plyLabel } from '@/lib/san'

function pgnResult(color: MyColor, result: MyResult): string {
  if (result === 'draw') return '1/2-1/2'
  const whiteWon = result === 'win' ? color === 'white' : color !== 'white'
  return whiteWon ? '1-0' : '0-1'
}

export default async function GamePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ply?: string; view?: string }>
}) {
  // Next hands params over percent-encoded, which turns Lichess's `lichess:<id>` into `%3A`.
  const id = decodeGameIdParam((await params).id)
  if (id === null) notFound()
  const query = await searchParams
  // `?ply=` deep-links a position (e.g. from Today's worst blunder); BoardProvider clamps it.
  // `?view=summary` opens the sidebar on the game summary.
  const plyParam = Number(query.ply)
  const initialPly = Number.isInteger(plyParam) && plyParam >= 0 ? plyParam : 1
  const game = await getGame(id)
  if (!game) notFound()

  const event = parsePgnHeaders(game.pgn).Event
  // "Play vs Coach" games get a Link that points to an unrelated game.
  const isCoachGame = event === COACH_EVENT
  const analysis = (await getGameAnalysis(id)) ?? null
  const [whiteAvatar, blackAvatar, practiceGames] = await Promise.all([
    fetchGameAvatar(game, 'white'),
    fetchGameAvatar(game, 'black'),
    game.practiceOf ? [] : getPracticeGames(game.id),
  ])
  const practice = practiceRecords(practiceGames)
  const canPractice = isStandardChess(game) && !game.practiceOf
  const coachElo = coachRating(game)
  const strip = (color: MyColor) => ({
    username: color === 'white' ? game.whiteUsername : game.blackUsername,
    avatarUrl: color === 'white' ? whiteAvatar : blackAvatar,
    rating: color !== game.myColor ? coachElo : null,
    result: game.isMine && color === game.myColor ? game.myResult : undefined,
  })
  const stripProps = {
    players: { white: strip('white'), black: strip('black') },
    clocks: game.movesSan ? plyClocks(game.pgn, game.movesSan.length) : null,
    initialClock: initialClockSeconds(game.timeControl),
    initialFen: game.initialFen,
  }
  const timeTrouble =
    stripProps.clocks && stripProps.initialClock
      ? timeTroublePlies(stripProps.clocks, stripProps.initialClock)
      : undefined
  const canAnalyze = !!game.movesSan && isStandardChess(game)
  // Only manual and practice games can be deleted.
  const deleteTarget = game.practiceOf
    ? {
        gameId: game.id,
        redirectTo: `/games/${game.practiceOf.gameId}?ply=${game.practiceOf.ply}`,
        confirmText: getStrings().gamePage.deletePracticeConfirm,
      }
    : game.archiveYm === 'manual'
      ? { gameId: game.id }
      : undefined

  // Practice games take no note, like the star.
  const note = game.practiceOf ? null : (
    <GameNote key={game.id} gameId={game.id} note={game.note} maxLength={GAME_NOTE_MAX_LENGTH} />
  )

  const body = (
    <div className="flex flex-col gap-4">
      {!game.movesSan && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <GameHeader
            game={game}
            isCoachGame={isCoachGame}
            whiteAvatar={whiteAvatar}
            blackAvatar={blackAvatar}
          />
          {deleteTarget && <DeleteGameButton {...deleteTarget} />}
        </div>
      )}
      {!game.movesSan && note}

      {game.movesSan ? (
        // lg+: 7.5rem ≈ chrome above/below the board (padding, strips, coordinates).
        <BoardView
          boardMaxWidthClassName="max-w-160 lg:max-w-[min(52rem,calc(100dvh-7.5rem))] xl:max-w-[min(56rem,calc(100dvh-7.5rem))] 2xl:max-w-[min(60rem,calc(100dvh-7.5rem))]"
          sidebarMaxWidthClassName="lg:max-w-xs xl:max-w-sm"
          boardTop={<PlayerStrip position="top" {...stripProps} />}
          boardBottom={
            <>
              <PlayerStrip position="bottom" {...stripProps} />
              <GameInfoButton
                title={`${game.whiteUsername} ${getStrings().common.vs} ${game.blackUsername}`}
                hasNote={!!game.note}
              >
                <GameHeader game={game} isCoachGame={isCoachGame} compact showFavorite={false} />
                {note}
                {(canAnalyze || deleteTarget) && (
                  <GameActionsMenu canAnalyze={canAnalyze} deleteTarget={deleteTarget} inline />
                )}
                {(!!analysis || !!timeTrouble?.length) && <AnnotationLegend />}
              </GameInfoButton>
              {!game.practiceOf && (
                <span className="contents md:hidden">
                  <FavoriteButton gameId={game.id} favorite={game.favorite ?? false} />
                </span>
              )}
            </>
          }
          sidebarHeader={
            <div className="flex shrink-0 flex-col gap-2">
              <div className="flex items-start gap-2">
                <GameHeader game={game} isCoachGame={isCoachGame} compact />
                {(canAnalyze || deleteTarget) && (
                  <GameActionsMenu canAnalyze={canAnalyze} deleteTarget={deleteTarget} />
                )}
              </div>
              {note}
            </div>
          }
          autoExplore
          compactOnPhones
          timeTrouble={timeTrouble}
          sidebarTop={<LiveAnalysisPanel />}
          // Told as "you", so not for someone else's game; only standard chess can be analyzed.
          sidebarAltTab={
            game.isMine && isStandardChess(game)
              ? {
                  label: getStrings().gameStory.tab,
                  initiallyOpen: query.view === 'summary',
                  content: (
                    <GameStoryPanel
                      ecoName={game.ecoName}
                      myResult={game.myResult}
                      finalResults={{ white: game.whiteResult, black: game.blackResult }}
                      retryGameId={game.practiceOf ? undefined : game.id}
                    />
                  ),
                }
              : undefined
          }
          navControls={<BoardNavControls />}
          sidebarExtra={
            <PositionActions
              pgn={game.pgn}
              clocks={stripProps.clocks}
              timeTrouble={timeTrouble}
              playHref={canPractice ? `/games/${game.id}/play` : undefined}
              practice={
                practice.length > 0
                  ? { records: practice, total: practiceTotal(practice) }
                  : undefined
              }
            />
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-amber-600 dark:text-amber-400">
            {getStrings().gamePage.unparsedMoves}
          </p>
          <pre className="overflow-x-auto rounded-md bg-zinc-100 p-3 text-xs whitespace-pre-wrap dark:bg-zinc-900">
            {game.pgn}
          </pre>
        </div>
      )}
      {practiceGames.length > 0 && (
        <div id={PRACTICE_CARD_ID} tabIndex={-1}>
          <PracticeGamesCard source={game} games={practiceGames} records={practice} />
        </div>
      )}
    </div>
  )

  if (!game.movesSan) return body

  return (
    <BoardProvider
      key={game.id}
      initialFen={game.initialFen}
      movesSan={game.movesSan}
      boardOrientation={game.myColor}
      myColor={game.myColor}
      result={pgnResult(game.myColor, game.myResult)}
      finalResults={{ white: game.whiteResult, black: game.blackResult }}
      evals={analysis?.evals}
      initialPly={initialPly}
    >
      <GameAnalysisProvider
        key={game.id}
        gameId={game.id}
        initialFen={game.initialFen}
        movesSan={game.movesSan}
        myColor={game.myColor}
        initialAnalysis={analysis}
      >
        <LiveAnalysisProvider>{body}</LiveAnalysisProvider>
      </GameAnalysisProvider>
    </BoardProvider>
  )
}

function OpeningLine({ game }: { game: Game }) {
  const s = getStrings()
  if (!game.ecoName) return null
  return (
    <>
      {' · '}
      {game.ecoUrl ? (
        <a
          href={game.ecoUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={s.gamePage.learnMoreAboutOpening}
          className={LINK_CLASS}
        >
          {game.ecoName}
        </a>
      ) : (
        game.ecoName
      )}{' '}
      (
      {game.ecoCode ? (
        <Tooltip text={s.gamePage.ecoTooltip}>{game.ecoCode}</Tooltip>
      ) : (
        s.gamePage.noEco
      )}
      )
    </>
  )
}

function GameHeader({
  game,
  isCoachGame,
  whiteAvatar = null,
  blackAvatar = null,
  compact = false,
  showFavorite = true,
}: {
  game: Game
  isCoachGame: boolean
  whiteAvatar?: string | null
  blackAvatar?: string | null
  /** Beside the board, whose player strips already show names, avatars and the result. */
  compact?: boolean
  showFavorite?: boolean
}) {
  const s = getStrings()
  const timeClassLabel =
    s.common.timeClass[game.timeClass as keyof typeof s.common.timeClass] ?? game.timeClass
  const coachElo = coachRating(game)
  const rating = (color: MyColor) =>
    coachElo != null &&
    color !== game.myColor && (
      <span className="text-sm font-normal text-zinc-600 dark:text-zinc-500">({coachElo})</span>
    )
  return (
    // flex-1 + basis: a long opening name wraps here instead of overflowing the button row.
    <div
      className={
        compact ? 'flex min-w-0 flex-1 items-start gap-2' : 'flex flex-1 basis-64 flex-col gap-1.5'
      }
    >
      {compact && (
        <h1 className="sr-only">
          {game.whiteUsername} {s.common.vs} {game.blackUsername}
        </h1>
      )}
      {compact && showFavorite && !game.practiceOf && (
        <FavoriteButton gameId={game.id} favorite={game.favorite ?? false} />
      )}
      {!compact && (
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <PlayerAvatar username={game.whiteUsername} avatarUrl={whiteAvatar} />
          {game.whiteUsername}
          {rating('white')}
          <span className="text-sm font-normal text-zinc-600 dark:text-zinc-500">
            {s.common.vs}
          </span>
          <PlayerAvatar username={game.blackUsername} avatarUrl={blackAvatar} />
          {game.blackUsername}
          {rating('black')}
          {game.isMine && <ResultBadge result={game.myResult} />}
          {!game.practiceOf && (
            <FavoriteButton gameId={game.id} favorite={game.favorite ?? false} />
          )}
        </h1>
      )}
      {/* A div, not a <p>: MoveQualityLink renders an <aside>. */}
      <div className="text-xs text-zinc-600 dark:text-zinc-400">
        {formatDateTime(game.endTime)} · {timeClassLabel}
        {!game.isMine && ` · ${s.gamePage.notMine}`}
        {game.practiceOf && (
          <>
            {` · ${s.gamePage.practiceNote} · `}
            <Link
              href={`/games/${game.practiceOf.gameId}?ply=${game.practiceOf.ply}`}
              className={LINK_CLASS}
            >
              {s.gamePage.practiceSource}
            </Link>
            {' · '}
            <Link
              href={playAgainHref({ ...game, practiceOf: game.practiceOf })}
              className={LINK_CLASS}
            >
              {s.gamePage.playAgain}
            </Link>
          </>
        )}
        <OpeningLine game={game} />
        {game.movesSan && <MoveQualityLink />}
        {game.movesSan && !game.practiceOf && isStandardChess(game) && (
          <SymbolsQuizLink gameId={game.id} />
        )}
        {!isCoachGame && game.url && (
          <>
            {' · '}
            <a href={game.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
              {game.site === 'lichess' ? s.gamePage.viewOnLichess : s.gamePage.viewOnChessCom}
            </a>
          </>
        )}
      </div>
    </div>
  )
}

function playAgainHref(game: Game & { practiceOf: NonNullable<Game['practiceOf']> }): string {
  // Again at the same strength.
  const elo = practiceBotElo(game)
  return `/games/${game.practiceOf.gameId}/play?ply=${game.practiceOf.ply}${elo ? `&elo=${elo}` : ''}`
}

function PracticeGamesCard({
  source,
  games,
  records,
}: {
  source: Game
  games: Game[]
  records: PracticeRecord[]
}) {
  const s = getStrings()
  const fromLabel = (ply: number) =>
    ply > 0 && source.movesSan
      ? s.gamePage.practiceFrom(`${plyLabel(ply, source.initialFen)} ${source.movesSan[ply - 1]}`)
      : s.gamePage.practiceFromStart
  return (
    <Card title={s.gamePage.practiceGames}>
      {/* Whether a position is winning for the user, not just for the engine; a lone game is no tally. */}
      {games.length > 1 && (
        <ul className="mb-3 flex flex-col gap-1 text-sm">
          {records.map((r) => (
            <li key={r.ply}>
              <span className="font-medium">{fromLabel(r.ply)}</span>{' '}
              <span className="text-zinc-600 dark:text-zinc-400">
                {s.gamePage.practiceRecord(r.won, r.drawn, r.lost)}
                {r.bestWinElo !== null && <> · {s.gamePage.practiceBestWin(r.bestWinElo)}</>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <ul className="flex flex-col gap-1 text-sm">
        {games.map((g) => {
          const ply = g.practiceOf?.ply ?? 0
          const bot = g.myColor === 'white' ? g.blackUsername : g.whiteUsername
          return (
            <li key={g.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <ResultBadge result={g.myResult} />
              <Link href={`/games/${g.id}`} className={LINK_CLASS}>
                {fromLabel(ply)}
              </Link>
              <span className="text-zinc-600 dark:text-zinc-400">
                {s.common.vs} {bot} · {formatDateTime(g.endTime)}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
