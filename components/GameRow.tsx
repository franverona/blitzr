'use client'

import Link from 'next/link'
import { formatTimeControl } from '@/lib/clock'
import { coachRating } from '@/lib/chesscom/normalize'
import { formatDate, formatDateTime } from '@/lib/dates'
import { gameEndReason } from '@/lib/gameEnd'
import { getStrings } from '@/lib/i18n/strings'
import type { Game, GameAccuracy } from '@/lib/types'
import { SiteIcon } from './SiteIcon'
import { Badge } from './Badge'
import { FavoriteButton } from './FavoriteButton'
import { KnightIcon } from './KnightIcon'
import {
  BulletIcon,
  GraduationCapIcon,
  HourglassIcon,
  SunIcon,
  TimerIcon,
  ZapIcon,
} from './NavIcons'
import { ResultBadge } from './ResultBadge'
import { Spinner } from './Spinner'
import { useBulkAnalysis } from './BulkAnalysisProvider'
import { accuracyTone } from './styles'

const TIME_CLASS_ICONS: Record<string, typeof ZapIcon | undefined> = {
  ultraBullet: BulletIcon,
  bullet: BulletIcon,
  blitz: ZapIcon,
  rapid: TimerIcon,
  classical: HourglassIcon,
  daily: SunIcon,
  correspondence: SunIcon,
  coach: GraduationCapIcon,
}

// Off the row's result/accuracy hues (emerald, rose, amber).
const TIME_CLASS_COLORS: Record<string, string> = {
  ultraBullet: 'text-orange-600 dark:text-orange-400',
  bullet: 'text-orange-600 dark:text-orange-400',
  blitz: 'text-yellow-600 dark:text-yellow-400',
  rapid: 'text-teal-600 dark:text-teal-400',
  classical: 'text-sky-600 dark:text-sky-400',
  daily: 'text-violet-600 dark:text-violet-400',
  correspondence: 'text-violet-600 dark:text-violet-400',
  coach: 'text-fuchsia-600 dark:text-fuchsia-400',
}

/** What a row and a card both show, derived once from the game. */
function rowFacts(game: Game) {
  const s = getStrings()
  const coachElo = coachRating(game)
  const endReason = game.finalFen
    ? gameEndReason(game.finalFen, { white: game.whiteResult, black: game.blackResult })
    : null
  return {
    opponent: game.myColor === 'white' ? game.blackUsername : game.whiteUsername,
    myRating: game.myColor === 'white' ? game.whiteRating : game.blackRating,
    // An unrated game's rating isn't meaningful, except the coach's elo.
    opponentRating:
      coachElo ??
      (game.rated ? (game.myColor === 'white' ? game.blackRating : game.whiteRating) : null),
    date: formatDate(game.endTime),
    timeClassLabel:
      s.common.timeClass[game.timeClass as keyof typeof s.common.timeClass] ?? game.timeClass,
    timeControl: formatTimeControl(game.timeControl, s.gameRow.days),
    TimeClassIcon: TIME_CLASS_ICONS[game.timeClass],
    endLabel: endReason && s.gameRow.endReasons[endReason],
    href: `/games/${game.id}`,
  }
}

export function GameRow({
  game,
  accuracy,
  select,
}: {
  game: Game
  accuracy: GameAccuracy | undefined
  /** A leading checkbox cell, for bulk selection. */
  select?: { checked: boolean; onToggle: () => void }
}) {
  const s = getStrings()
  const { progress } = useBulkAnalysis()
  const analyzing = progress?.gameId === game.id
  const {
    opponent,
    myRating,
    opponentRating,
    date,
    timeClassLabel,
    timeControl,
    TimeClassIcon,
    endLabel,
    href,
  } = rowFacts(game)

  return (
    <tr className="focus-within:bg-zinc-100 hover:bg-zinc-100 dark:focus-within:bg-zinc-900/50 dark:hover:bg-zinc-900/50">
      {select && (
        <td className="px-3 py-2">
          <input
            type="checkbox"
            className="block"
            aria-label={s.gameList.selectGame}
            checked={select.checked}
            onChange={select.onToggle}
          />
        </td>
      )}
      {/* Outside the cell links, so starring doesn't open the game. Practice games can't be starred. */}
      {!game.practiceOf && (
        <td className="py-1 pl-2">
          <FavoriteButton gameId={game.id} favorite={game.favorite ?? false} />
        </td>
      )}
      <Cell href={href} className="whitespace-nowrap" tabbable>
        <span title={formatDateTime(game.endTime)}>{date}</span>
      </Cell>
      <Cell href={href} className="gap-2 whitespace-nowrap">
        {game.isMine ? (
          <>
            <KnightIcon color={game.myColor} />
            {/* An unrated game's rating isn't meaningful. */}
            {game.rated && myRating != null && (
              <span className="text-zinc-500 tabular-nums dark:text-zinc-400">{myRating}</span>
            )}
          </>
        ) : (
          '—'
        )}
      </Cell>
      {/* A practice game was played here, on neither site. */}
      <Cell href={href}>{game.practiceOf ? '—' : <SiteIcon site={game.site} />}</Cell>
      <Cell href={href}>
        {game.isMine ? (
          // min-h-7 = both lines (text-sm + gap + text-xs, leading-none), so rows match heights.
          <span className="flex min-h-7 flex-col justify-center gap-0.5 leading-none">
            {opponent}
            {opponentRating != null && (
              // leading-none here too: text-xs sets its own line-height, overriding the parent's.
              <span
                className="text-xs leading-none text-zinc-500 tabular-nums dark:text-zinc-400"
                title={s.gameRow.opponentRating}
              >
                ({opponentRating})
              </span>
            )}
          </span>
        ) : (
          `${game.whiteUsername} ${s.common.vs} ${game.blackUsername}`
        )}
      </Cell>
      <Cell href={href} className="whitespace-nowrap">
        {/* Fixed widths (longest en/es label) so the tag sits flush under the badge. */}
        <div className="flex flex-col items-start gap-0.5">
          {game.isMine ? (
            <ResultBadge result={game.myResult} className="w-26 justify-center" />
          ) : (
            <Badge tone="zinc" className="w-26 justify-center">
              {s.gameRow.notMine}
            </Badge>
          )}
          {endLabel && (
            <span className="w-26 text-center text-xs leading-none text-zinc-500 dark:text-zinc-400">
              {endLabel}
            </span>
          )}
        </div>
      </Cell>
      <Cell href={href} className="justify-center">
        {accuracy ? (
          <Badge tone={accuracyTone(accuracy.accuracy)} shape="pill" className="tabular-nums">
            {accuracy.accuracy}
          </Badge>
        ) : analyzing ? (
          <Spinner
            role="status"
            aria-label={s.bulkAnalyze.analyzingProgress(
              progress.gamesDone + 1,
              progress.gamesTotal,
            )}
            title={s.bulkAnalyze.analyzingProgress(progress.gamesDone + 1, progress.gamesTotal)}
          />
        ) : (
          <span className="text-zinc-300 dark:text-zinc-700">—</span>
        )}
      </Cell>
      <Cell href={href} className="justify-center tabular-nums">
        {accuracy ? (
          <span className="inline-flex items-center gap-1.5">
            <abbr
              title={s.analysisPanel.moveQualityTitles.mistake}
              className="text-amber-600 no-underline dark:text-amber-400"
            >
              {accuracy.mistakes}
            </abbr>
            <span className="text-zinc-300 dark:text-zinc-700">/</span>
            <abbr
              title={s.analysisPanel.moveQualityTitles.blunder}
              className="text-rose-600 no-underline dark:text-rose-400"
            >
              {accuracy.blunders}
            </abbr>
          </span>
        ) : (
          <span className="text-zinc-300 dark:text-zinc-700">—</span>
        )}
      </Cell>
      <Cell href={href} className="whitespace-nowrap text-zinc-500 dark:text-zinc-400">
        {game.timeClass === 'unknown' ? (
          <span className="text-zinc-300 dark:text-zinc-700">—</span>
        ) : (
          <>
            {TimeClassIcon && (
              <TimeClassIcon
                className={`mr-1.5 size-3.5 shrink-0 ${TIME_CLASS_COLORS[game.timeClass]}`}
              />
            )}
            {timeClassLabel}
            {timeControl && <span className="ml-1.5 tabular-nums">({timeControl})</span>}
          </>
        )}
      </Cell>
    </tr>
  )
}

/** A game as a two-line card, for phones, where the table's nine columns don't fit. It leaves
 *  out how the game ended, which would wrap the second line. */
export function GameCard({
  game,
  accuracy,
  select,
}: {
  game: Game
  accuracy: GameAccuracy | undefined
  select?: { checked: boolean; onToggle: () => void }
}) {
  const s = getStrings()
  const { progress } = useBulkAnalysis()
  const analyzing = progress?.gameId === game.id
  const { opponent, opponentRating, date, timeClassLabel, timeControl, TimeClassIcon, href } =
    rowFacts(game)

  return (
    <li className="flex items-center gap-1 pl-2">
      {select ? (
        <input
          type="checkbox"
          className="m-1.5 block shrink-0"
          aria-label={s.gameList.selectGame}
          checked={select.checked}
          onChange={select.onToggle}
        />
      ) : (
        !game.practiceOf && <FavoriteButton gameId={game.id} favorite={game.favorite ?? false} />
      )}
      <Link
        href={href}
        prefetch={false}
        className="flex min-w-0 flex-1 flex-col gap-1.5 py-2.5 pr-3 pl-1 outline-none focus-visible:bg-zinc-100 dark:focus-visible:bg-zinc-900/50"
      >
        <span className="flex items-center gap-2">
          {game.isMine && <KnightIcon color={game.myColor} />}
          <span className="min-w-0 truncate font-medium">
            {game.isMine ? opponent : `${game.whiteUsername} ${s.common.vs} ${game.blackUsername}`}
          </span>
          {game.isMine && opponentRating != null && (
            <span
              className="shrink-0 text-xs text-zinc-500 tabular-nums dark:text-zinc-400"
              title={s.gameRow.opponentRating}
            >
              ({opponentRating})
            </span>
          )}
          <span className="ml-auto shrink-0">
            {game.isMine ? (
              <ResultBadge result={game.myResult} />
            ) : (
              <Badge tone="zinc">{s.gameRow.notMine}</Badge>
            )}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
          <span title={formatDateTime(game.endTime)}>{date}</span>
          {game.timeClass !== 'unknown' && (
            <span className="inline-flex items-center whitespace-nowrap">
              {TimeClassIcon && (
                <TimeClassIcon
                  className={`mr-1 size-3.5 shrink-0 ${TIME_CLASS_COLORS[game.timeClass]}`}
                />
              )}
              {timeControl ?? timeClassLabel}
            </span>
          )}
          {!game.practiceOf && <SiteIcon site={game.site} />}
          {accuracy ? (
            <span className="ml-auto inline-flex items-center gap-2 tabular-nums">
              <Badge tone={accuracyTone(accuracy.accuracy)} shape="pill">
                {accuracy.accuracy}
              </Badge>
              <span>
                <abbr
                  title={s.analysisPanel.moveQualityTitles.mistake}
                  className="text-amber-600 no-underline dark:text-amber-400"
                >
                  {accuracy.mistakes}
                </abbr>
                <span className="px-0.5 text-zinc-300 dark:text-zinc-700">/</span>
                <abbr
                  title={s.analysisPanel.moveQualityTitles.blunder}
                  className="text-rose-600 no-underline dark:text-rose-400"
                >
                  {accuracy.blunders}
                </abbr>
              </span>
            </span>
          ) : (
            analyzing && (
              <Spinner
                role="status"
                className="ml-auto size-4"
                aria-label={s.bulkAnalyze.analyzingProgress(
                  progress.gamesDone + 1,
                  progress.gamesTotal,
                )}
              />
            )
          )}
        </span>
      </Link>
    </li>
  )
}

/** A real link per cell, so Cmd/middle-click open a tab anywhere on the row.
 *  Only the first is tabbable, so the keyboard stops once per row. */
function Cell({
  href,
  className = '',
  tabbable = false,
  children,
}: {
  href: string
  className?: string
  tabbable?: boolean
  children: React.ReactNode
}) {
  return (
    // h-px + h-full: the link fills the cell even when a sibling sets the row height.
    <td className="h-px p-0">
      <Link
        href={href}
        // 50 rows x 8 links; router.push() never prefetched either.
        prefetch={false}
        tabIndex={tabbable ? 0 : -1}
        className={`flex h-full items-center px-3 py-2 outline-none ${className}`}
      >
        {children}
      </Link>
    </td>
  )
}
