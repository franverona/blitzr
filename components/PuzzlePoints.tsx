import { getStrings } from '@/lib/i18n/strings'
import { FAIL_POINTS, SOLVE_POINTS_PER_MOVE } from '@/lib/puzzlePoints'
import { TrophyIcon } from './NavIcons'

const SIZE_CLASS = {
  sm: 'gap-1.5 px-2.5 py-0.5 text-sm [&>svg]:size-4',
  md: 'gap-2 px-3 py-1 text-base [&>svg]:size-5',
}

export function PuzzlePoints({ points, size = 'md' }: { points: number; size?: 'sm' | 'md' }) {
  const s = getStrings()
  return (
    <p
      className={`inline-flex items-center rounded-full border border-amber-300 bg-amber-50 font-semibold text-amber-800 tabular-nums dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300 ${SIZE_CLASS[size]}`}
      title={s.puzzles.pointsHelp(SOLVE_POINTS_PER_MOVE, FAIL_POINTS)}
    >
      <TrophyIcon />
      {s.puzzles.points(points)}
    </p>
  )
}
