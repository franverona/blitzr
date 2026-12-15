import { cookies } from 'next/headers'
import Link from 'next/link'
import {
  getPuzzlePoints,
  getPuzzlePointsHistory,
  getRevealedPuzzleIds,
  getSolvedPuzzleIds,
} from '../actions'
import { MiniBoard } from '@/components/MiniBoard'
import { SideToMove } from '@/components/SideToMove'
import {
  PuzzleFilters,
  type PuzzleColorFilter,
  type PuzzleKindFilter,
  type PuzzleStatusFilter,
} from '@/components/PuzzleFilters'
import { getStrings } from '@/lib/i18n/strings'
import { parsePageParam } from '@/lib/pagination'
import {
  nextPuzzle,
  puzzleColorToMove,
  puzzleKindLabel,
  type MateProblem,
} from '@/lib/mateProblems'
import { allMateProblems } from '@/lib/puzzleSet'
import { getTrainingOrientation, resolveOrientation } from '@/lib/theme'
import { Badge } from '@/components/Badge'
import { Card } from '@/components/Card'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { PuzzlePoints } from '@/components/PuzzlePoints'
import { ScoreChart } from '@/components/ScoreChart'
import { buttonClass } from '@/components/styles'

// Each card is a live react-chessboard; rendering 200+ at once hit
// "Maximum update depth exceeded".
const PAGE_SIZE = 28

type PuzzlesSearchParams = {
  page?: string
  status?: string
  color?: string
  kind?: string
  mateIn?: string
}

export default async function PuzzlesPage({
  searchParams,
}: {
  searchParams: Promise<PuzzlesSearchParams>
}) {
  const {
    page: pageParam,
    status: statusParam,
    color: colorParam,
    kind: kindParam,
    mateIn: mateInParam,
  } = await searchParams
  const s = getStrings()
  const orientation = getTrainingOrientation(
    (await cookies()).get('blitzr-training-orientation')?.value,
  )

  const page = parsePageParam(pageParam)
  const status: PuzzleStatusFilter =
    statusParam === 'solved' || statusParam === 'all' ? statusParam : 'unsolved'
  const color: PuzzleColorFilter =
    colorParam === 'white' || colorParam === 'black' ? colorParam : 'all'
  const kind: PuzzleKindFilter = kindParam === 'mate' || kindParam === 'defend' ? kindParam : 'all'
  const mateIn = mateInParam ? Number(mateInParam) : undefined

  const [solvedIdList, revealedIds, points, pointsHistory] = await Promise.all([
    getSolvedPuzzleIds(),
    getRevealedPuzzleIds(),
    getPuzzlePoints(),
    getPuzzlePointsHistory(),
  ])
  const solvedIds = new Set(solvedIdList)
  const problems = allMateProblems()
  // Progress can include puzzles missing from this set (e.g. local Polgár on another machine).
  const solvedCount = problems.filter((p) => solvedIds.has(p.id)).length
  const availableMateIns = [...new Set(problems.map((p) => p.mateIn))].sort((a, b) => a - b)

  const matchesKind = (problem: MateProblem) =>
    kind === 'all' || (kind === 'defend') === Boolean(problem.saves)
  const filtered = problems.filter((problem) => {
    if (status === 'solved' && !solvedIds.has(problem.id)) return false
    if (status === 'unsolved' && solvedIds.has(problem.id)) return false
    if (color !== 'all' && puzzleColorToMove(problem) !== color) return false
    if (!matchesKind(problem)) return false
    if (mateIn !== undefined && problem.mateIn !== mateIn) return false
    return true
  })
  // Today's pick, narrowed by color/kind/mateIn but not by the status filter.
  const nextUnsolved = nextPuzzle(problems, solvedIdList, revealedIds, (problem) => {
    if (color !== 'all' && puzzleColorToMove(problem) !== color) return false
    if (!matchesKind(problem)) return false
    if (mateIn !== undefined && problem.mateIn !== mateIn) return false
    return true
  })?.problem
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const pageFilters = {
    status: statusParam,
    color: colorParam,
    kind: kindParam,
    mateIn: mateInParam,
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={s.puzzlesPage.title}
        subtitle={<p className="text-sm text-zinc-600 dark:text-zinc-400">{s.puzzlesPage.intro}</p>}
        actions={
          problems.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <PuzzlePoints points={points} size="sm" />
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-[width]"
                    style={{ width: `${(solvedCount / problems.length) * 100}%` }}
                  />
                </div>
                <span className="text-sm text-zinc-600 dark:text-zinc-400">
                  {s.puzzlesPage.solvedCount(solvedCount, problems.length)}
                </span>
              </div>
              {nextUnsolved && (
                <Link href={`/puzzles/${nextUnsolved.id}`} className={buttonClass({ size: 'sm' })}>
                  {s.puzzlesPage.nextUnsolved}
                </Link>
              )}
            </div>
          )
        }
      />

      {problems.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.puzzlesPage.empty}</p>
      ) : (
        <>
          {pointsHistory.length > 0 && (
            <Card title={s.puzzlesPage.pointsChart.title} className="md:max-w-xl">
              <ScoreChart
                series={pointsHistory.map((d) => ({ score: d.total, createdAt: d.createdAt }))}
                label={s.puzzlesPage.pointsChart.label}
              />
            </Card>
          )}

          <PuzzleFilters
            status={status}
            color={color}
            kind={kind}
            mateIn={mateIn}
            availableMateIns={availableMateIns}
          />

          {filtered.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.puzzlesPage.noneMatch}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
              {pageItems.map((problem) => {
                const isSolved = solvedIds.has(problem.id)
                return (
                  <Link
                    key={problem.id}
                    href={`/puzzles/${problem.id}`}
                    className={`flex min-w-0 flex-col gap-0.5 rounded-lg border bg-white p-2 shadow-sm hover:bg-zinc-50 dark:bg-transparent dark:shadow-none dark:hover:bg-zinc-900 ${
                      isSolved
                        ? 'border-emerald-500 dark:border-emerald-800'
                        : 'border-zinc-300 dark:border-zinc-800'
                    }`}
                  >
                    <MiniBoard
                      fen={problem.fen}
                      boardOrientation={resolveOrientation(orientation, puzzleColorToMove(problem))}
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <SideToMove color={puzzleColorToMove(problem)} compact />
                        <Badge
                          tone={problem.saves ? 'amber' : 'accent'}
                          shape="tag"
                          className="min-w-0 truncate"
                        >
                          {puzzleKindLabel(problem)}
                        </Badge>
                      </div>
                      {isSolved && (
                        <span
                          title={s.puzzles.solvedBadge}
                          className="text-xs font-semibold text-emerald-600 dark:text-emerald-400"
                        >
                          ✓
                        </span>
                      )}
                    </div>
                    <p
                      className="truncate text-sm font-medium"
                      title={`#${problem.id} ${problem.title}`}
                    >
                      <span className="font-normal text-zinc-600 dark:text-zinc-400">
                        #{problem.id}
                      </span>{' '}
                      {problem.title}
                    </p>
                    <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                      {[
                        problem.source,
                        problem.year,
                        problem.rating && s.puzzles.rating(problem.rating),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </Link>
                )
              })}
            </div>
          )}

          <Pagination
            page={page}
            totalPages={totalPages}
            href={(p) => pageHref(p, pageFilters)}
            className="justify-center"
          />
        </>
      )}
    </div>
  )
}

function pageHref(page: number, filters: Omit<PuzzlesSearchParams, 'page'>): string {
  const params = new URLSearchParams({ page: String(page) })
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value)
  }
  return `/puzzles?${params}`
}
