import { cookies } from 'next/headers'
import Link from 'next/link'
import {
  getPuzzlePoints,
  hasPuzzlePointsHistory,
  getRevealedPuzzleIds,
  getSolvedPuzzleIds,
} from '@/app/actions'
import { MiniBoard } from '@/components/MiniBoard'
import { SideToMove } from '@/components/SideToMove'
import { PuzzleFilters } from '@/components/PuzzleFilters'
import { getStrings } from '@/lib/i18n/strings'
import { parsePageParam } from '@/lib/pagination'
import { nextPuzzle, puzzleColorToMove, puzzleKindLabel } from '@/lib/mateProblems'
import {
  matchesPuzzleFilters,
  matchesPuzzleTraits,
  parsePuzzleFilters,
  PUZZLES_PER_PAGE,
  puzzleFiltersQuery,
} from '@/lib/puzzleFilters'
import { allMateProblems } from '@/lib/puzzleSet'
import { getTrainingOrientation, resolveOrientation } from '@/lib/theme'
import { Badge } from '@/components/Badge'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { PuzzlePoints } from '@/components/PuzzlePoints'
import { PuzzlePointsButton } from '@/components/PuzzlePointsButton'
import { buttonClass } from '@/components/styles'

export default async function PuzzlesPage({
  searchParams,
}: {
  searchParams: Promise<{ [param: string]: string | string[] | undefined }>
}) {
  const params = await searchParams
  const s = getStrings()
  const orientation = getTrainingOrientation(
    (await cookies()).get('blitzr-training-orientation')?.value,
  )

  const page = parsePageParam(typeof params.page === 'string' ? params.page : undefined)
  const filters = parsePuzzleFilters(params)
  const query = puzzleFiltersQuery(filters)

  const [solvedIdList, revealedIdList, points, hasPointsHistory] = await Promise.all([
    getSolvedPuzzleIds(),
    getRevealedPuzzleIds(),
    getPuzzlePoints(),
    hasPuzzlePointsHistory(),
  ])
  const solvedIds = new Set(solvedIdList)
  const revealedIds = new Set(revealedIdList)
  const problems = allMateProblems()
  // Progress can include puzzles missing from this set (e.g. local Polgár on another machine).
  const solvedCount = problems.filter((p) => solvedIds.has(p.id)).length
  const availableMateIns = [...new Set(problems.map((p) => p.mateIn))].sort((a, b) => a - b)

  const filtered = problems.filter((p) => matchesPuzzleFilters(p, filters, solvedIds, revealedIds))
  // Today's pick, narrowed by every filter but the status one.
  const nextUnsolved = nextPuzzle(problems, solvedIdList, revealedIdList, (p) =>
    matchesPuzzleTraits(p, filters),
  )?.problem
  const nothingToRetry =
    filters.status === 'revealed' &&
    !problems.some((p) => revealedIds.has(p.id) && !solvedIds.has(p.id))
  const totalPages = Math.max(1, Math.ceil(filtered.length / PUZZLES_PER_PAGE))
  const pageItems = filtered.slice((page - 1) * PUZZLES_PER_PAGE, page * PUZZLES_PER_PAGE)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={s.puzzlesPage.title}
        subtitle={<p className="text-sm text-zinc-600 dark:text-zinc-400">{s.puzzlesPage.intro}</p>}
        actions={
          problems.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              {hasPointsHistory ? (
                <PuzzlePointsButton points={points} size="sm" />
              ) : (
                <PuzzlePoints points={points} size="sm" />
              )}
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
                <Link
                  href={`/puzzles/${nextUnsolved.id}${puzzleFiltersQuery({ ...filters, status: 'unsolved' })}`}
                  className={buttonClass({ size: 'sm' })}
                >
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
          <PuzzleFilters filters={filters} availableMateIns={availableMateIns} />

          {filtered.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {nothingToRetry ? s.puzzlesPage.noneRevealed : s.puzzlesPage.noneMatch}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
              {pageItems.map((problem) => {
                const isSolved = solvedIds.has(problem.id)
                return (
                  <Link
                    key={problem.id}
                    href={`/puzzles/${problem.id}${query}`}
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
            href={(p) => `/puzzles${puzzleFiltersQuery(filters, p)}`}
            className="justify-center"
          />
        </>
      )}
    </div>
  )
}
