import { CASTLED_EARLY_BY_MOVE, CASTLING_MIN_GAMES, CASTLING_MIN_MOVES } from '@/lib/castling'
import { getStrings } from '@/lib/i18n/strings'
import type { CastlingGroup } from '@/lib/types'
import { SectionLabel } from './Card'
import { Tooltip } from './Tooltip'

/** The user's score by when they castled, coach games apart. */
export function CastlingHabits({ groups }: { groups: CastlingGroup[] }) {
  const s = getStrings().castling
  if (groups.length === 0) return null

  return (
    <section id="castling" className="flex flex-col gap-2">
      <SectionLabel>
        <Tooltip text={s.tooltip(CASTLING_MIN_GAMES)}>{s.title}</Tooltip>
      </SectionLabel>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.help(CASTLING_MIN_MOVES)}</p>
      <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
        {groups.map((group) => (
          <div key={group.key} className="flex flex-col gap-1.5 text-sm">
            {(groups.length > 1 || group.key === 'coach') && (
              <p className="text-xs text-zinc-600 dark:text-zinc-400">{s.groups[group.key]}</p>
            )}
            <ul className="flex flex-col gap-1.5">
              {group.buckets.map(({ key, games, score }) => (
                <li key={key} className="grid grid-cols-[9rem_1fr_6.5rem] items-center gap-3">
                  <span>{s.buckets[key](CASTLED_EARLY_BY_MOVE)}</span>
                  <span aria-hidden className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <span
                      className="block h-full rounded-full bg-zinc-500 dark:bg-zinc-400"
                      style={{ width: `${(score ?? 0) * 100}%` }}
                    />
                  </span>
                  <span className="text-right text-zinc-600 tabular-nums dark:text-zinc-400">
                    {score === null ? s.tooFew : `${Math.round(score * 100)}%`} ({games})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
