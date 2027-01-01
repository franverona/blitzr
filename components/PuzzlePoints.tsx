import { getStrings } from '@/lib/i18n/strings'
import { FAIL_POINTS, SOLVE_POINTS_PER_MOVE } from '@/lib/puzzlePoints'
import { TrophyIcon } from './NavIcons'
import { Tooltip } from './Tooltip'

const SIZE_CLASS = {
  sm: 'gap-1.5 px-2.5 py-0.5 text-sm [&>svg]:size-4',
  md: 'gap-2 px-3 py-1 text-base [&>svg]:size-5',
}

export type PuzzlePointsSize = keyof typeof SIZE_CLASS

export function puzzlePointsClass(size: PuzzlePointsSize): string {
  return `inline-flex items-center rounded-full border border-amber-300 bg-amber-50 font-semibold text-amber-800 tabular-nums dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300 ${SIZE_CLASS[size]}`
}

export function PuzzlePointsLabel({ points }: { points: number }) {
  return (
    <>
      <TrophyIcon />
      {getStrings().puzzles.points(points)}
    </>
  )
}

export function PuzzlePoints({ points, size = 'md' }: { points: number; size?: PuzzlePointsSize }) {
  const s = getStrings()
  return (
    <Tooltip
      text={s.puzzles.pointsHelp(SOLVE_POINTS_PER_MOVE, FAIL_POINTS)}
      className={puzzlePointsClass(size)}
    >
      <PuzzlePointsLabel points={points} />
    </Tooltip>
  )
}
