import { cookies } from 'next/headers'
import Link from 'next/link'
import { getDrillDeck, getRetrySession } from '@/app/actions'
import { DrillSession } from '@/components/DrillSession'
import { ErrorText } from '@/components/ErrorText'
import { LINK_CLASS } from '@/components/styles'
import { getStrings } from '@/lib/i18n/strings'
import type { DrillSourceType } from '@/lib/types'

export default async function DrillPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; opening?: string; game?: string | string[] }>
}) {
  const { type, opening, game } = await searchParams
  const initialAutoAdvance = (await cookies()).get('blitzr-drill-auto-advance')?.value === '1'
  if (game !== undefined) {
    return <RetryGame game={game} initialAutoAdvance={initialAutoAdvance} />
  }
  const sourceType: DrillSourceType | undefined =
    type === 'deviation' || type === 'blunder' || type === 'punish' || type === 'mate'
      ? type
      : undefined
  const { prompts, avatars, totalCards, dueCount } = await getDrillDeck({
    sourceType,
    opening,
  })

  const deckKey = `${sourceType ?? 'all'}:${opening ?? 'all'}`

  return (
    <div className="flex flex-col gap-4">
      <DrillSession
        key={deckKey}
        deckKey={deckKey}
        prompts={prompts}
        avatars={avatars}
        totalCards={totalCards}
        dueCount={dueCount}
        filtered={Boolean(sourceType || opening)}
        initialAutoAdvance={initialAutoAdvance}
        sourceType={sourceType}
        opening={opening}
      />
    </div>
  )
}

async function RetryGame({
  game,
  initialAutoAdvance,
}: {
  game: string | string[]
  initialAutoAdvance: boolean
}) {
  const session = await getRetrySession(game)
  if (!session.ok) {
    const t = getStrings().drillRetry
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-xl font-semibold">{t.title}</h1>
        <ErrorText>{session.error}</ErrorText>
        <p className="flex flex-wrap gap-x-3 text-sm">
          {session.gameId && (
            <Link href={`/games/${encodeURIComponent(session.gameId)}`} className={LINK_CLASS}>
              {t.backToGame}
            </Link>
          )}
          <Link href="/drill" className={LINK_CLASS}>
            {t.allDrills}
          </Link>
        </p>
      </div>
    )
  }
  const { gameId, analyzedAt, prompts, avatars } = session
  const deckKey = `game:${gameId}:${analyzedAt}`
  return (
    <DrillSession
      key={deckKey}
      deckKey={deckKey}
      prompts={prompts}
      avatars={avatars}
      totalCards={prompts.length}
      dueCount={prompts.length}
      filtered={false}
      initialAutoAdvance={initialAutoAdvance}
      retryGameId={gameId}
    />
  )
}
