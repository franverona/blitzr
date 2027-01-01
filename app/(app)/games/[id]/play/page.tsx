import Link from 'next/link'
import { notFound } from 'next/navigation'
import { decodeGameIdParam } from '@/lib/validate'
import { getGame } from '@/app/actions'
import { BotPlayout } from '@/components/BotPlayout'
import { LINK_CLASS, TAP_AREA_CLASS } from '@/components/styles'
import { isBotElo, nearestBotElo } from '@/lib/botStrength'
import { getStrings } from '@/lib/i18n/strings'
import { isStandardChess } from '@/lib/positions'
import { practiceStart } from '@/lib/practiceGame'
import { plyLabel } from '@/lib/san'

export default async function PlayBotPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ply?: string; elo?: string }>
}) {
  const s = getStrings()
  // Percent-encoded, like the game page's (`lichess:<id>`).
  const id = decodeGameIdParam((await params).id)
  if (id === null) notFound()
  const query = await searchParams
  const game = await getGame(id)
  // A practice game isn't practiced again: its own positions aren't in a game the user played.
  if (!game?.movesSan || !isStandardChess(game) || game.practiceOf) notFound()

  const plyParam = Number(query.ply)
  const ply = Number.isInteger(plyParam) ? Math.min(Math.max(plyParam, 0), game.movesSan.length) : 0
  // Rebuilt from the stored game, never taken from the URL.
  const { fen, myColor } = practiceStart(game, ply)
  const eloParam = Number(query.elo)
  // Without a pick, an opponent about as strong as the user was in that game (a starting point:
  // Lichess ratings run higher than Chess.com's, and neither is Stockfish's scale).
  const elo = isBotElo(eloParam)
    ? eloParam
    : nearestBotElo(myColor === 'white' ? game.whiteRating : game.blackRating)

  return (
    <BotPlayout
      key={`${elo}-${ply}`}
      gameId={game.id}
      ply={ply}
      initialFen={fen}
      myColor={myColor}
      elo={elo}
      // Atop the sidebar, as on the game page, so the board gets the height.
      header={
        <div className="flex flex-col gap-1">
          <Link
            href={`/games/${game.id}?ply=${ply}`}
            className={`w-fit text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}
          >
            {s.playBot.backToGame}
          </Link>
          <h1 className="text-base font-semibold">{s.playBot.title}</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {ply > 0
              ? s.playBot.subtitle(`${plyLabel(ply, game.initialFen)} ${game.movesSan[ply - 1]}`)
              : s.playBot.fromStart}
          </p>
        </div>
      }
    />
  )
}
