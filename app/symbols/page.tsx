import Link from 'next/link'
import { getSymbolQuizGame, getSymbolStats } from '@/app/actions'
import { ErrorText } from '@/components/ErrorText'
import { LINK_CLASS } from '@/components/styles'
import { SymbolTrainer } from '@/components/SymbolTrainer'
import { formatDate } from '@/lib/dates'
import { getStrings } from '@/lib/i18n/strings'
import { symbolCategoryKey } from '@/lib/symbolStats'

export default async function SymbolsPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string | string[] }>
}) {
  const { game: gameParam } = await searchParams
  if (gameParam !== undefined) {
    const s = getStrings()
    const found = await getSymbolQuizGame(gameParam)
    if (!found.ok) {
      return (
        <div className="flex max-w-xl flex-col gap-3">
          <h1 className="text-xl font-semibold">{s.symbols.gameTitle}</h1>
          <ErrorText>{found.error}</ErrorText>
          <p className="flex flex-wrap gap-x-3 text-sm">
            {found.gameId && (
              <Link href={`/games/${encodeURIComponent(found.gameId)}`} className={LINK_CLASS}>
                {s.symbols.backToGame}
              </Link>
            )}
            <Link href="/symbols" className={LINK_CLASS}>
              {s.symbols.allGames}
            </Link>
          </p>
        </div>
      )
    }
    const { id, whiteUsername, blackUsername, endTime } = found.game
    const label = `${whiteUsername} ${s.common.vs} ${blackUsername} (${formatDate(endTime)})`
    return <SymbolTrainer key={id} initialBests={{}} game={{ id, label }} />
  }

  const stats = await getSymbolStats()
  const bests = Object.fromEntries(
    stats.flatMap((c) =>
      c.best === null ? [] : [[symbolCategoryKey(c.mode, c.format, c.setSize), c.best]],
    ),
  )
  return <SymbolTrainer key="all" initialBests={bests} />
}
