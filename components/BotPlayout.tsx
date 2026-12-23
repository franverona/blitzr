'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { savePracticeGame } from '@/app/actions'
import { botMovetimeMs, botUciOptions, type BotElo } from '@/lib/botStrength'
import { getStrings } from '@/lib/i18n/strings'
import type { MyColor } from '@/lib/types'
import { BotStrengthSelect } from './BotStrengthSelect'
import { ErrorText } from './ErrorText'
import { PlayoutBoard } from './PlayoutBoard'
import { startRouteProgress } from './RouteProgressBar'
import { buttonClass, LINK_CLASS } from './styles'

interface EndedGame {
  movesSan: string[]
  resigned: boolean
}

/** A position from one of the user's games played out against Stockfish at `elo`. Saved only when
 *  the user asks to, once it ends. */
export function BotPlayout({
  gameId,
  ply,
  initialFen,
  myColor,
  elo,
  header,
}: {
  gameId: string
  ply: number
  initialFen: string
  myColor: MyColor
  elo: BotElo
  /** At the top of the sidebar. */
  header: React.ReactNode
}) {
  const s = getStrings()
  const router = useRouter()
  const [endedGame, setEndedGame] = useState<EndedGame | null>(null)

  // Changing it reloads the page, so it's locked mid-game rather than discarding the game.
  const sidebarTop = (inProgress: boolean) => (
    <div className="flex flex-col gap-3">
      {header}
      <BotStrengthSelect
        value={elo}
        locked={inProgress}
        onChange={(level) => {
          startRouteProgress()
          router.push(`/games/${gameId}/play?ply=${ply}&elo=${level}`)
        }}
      />
    </div>
  )

  return (
    <PlayoutBoard
      onGameOver={(movesSan, _outcome, resigned) => setEndedGame({ movesSan, resigned })}
      initialFen={initialFen}
      myColor={myColor}
      engineOptions={botUciOptions(elo)}
      movetimeMs={botMovetimeMs(elo)}
      allowResign
      sidebar={{
        top: sidebarTop,
        ended: endedGame && <SaveGame gameId={gameId} ply={ply} elo={elo} game={endedGame} />,
        className: 'lg:max-w-xs xl:max-w-sm',
      }}
      messages={{
        thinking: s.playBot.thinking,
        won: s.playBot.won,
        drawn: s.playBot.drawn,
        lost: s.playBot.lost,
      }}
      // lg+: 3.5rem ≈ the padding and the coordinates under the board. The width caps leave the
      // sidebar its room; height is what binds on a 13" laptop.
      boardMaxWidthClassName="max-w-160 lg:max-w-[min(42rem,calc(100dvh-3.5rem))] xl:max-w-[min(50rem,calc(100dvh-3.5rem))] 2xl:max-w-[min(56rem,calc(100dvh-3.5rem))]"
    />
  )
}

function SaveGame({
  gameId,
  ply,
  elo,
  game,
}: {
  gameId: string
  ply: number
  elo: BotElo
  game: EndedGame
}) {
  const s = getStrings()
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    setSaving(true)
    setError(null)
    const result = await savePracticeGame(gameId, ply, game.movesSan, elo, game.resigned).catch(
      () => ({ ok: false, error: s.playBot.saveFailed }) as const,
    )
    setSaving(false)
    if (result.ok) setSavedId(result.gameId)
    else setError(result.error)
  }

  if (savedId) {
    return (
      <p role="status" className="text-sm">
        {s.playBot.saved}{' '}
        <Link href={`/games/${savedId}`} className={LINK_CLASS}>
          {s.playBot.analyzeIt}
        </Link>
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <button onClick={handleSave} disabled={saving} className={`w-fit ${buttonClass()}`}>
        {s.playBot.save}
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  )
}
