import { cookies } from 'next/headers'
import Link from 'next/link'
import { getPuzzlePoints, getSolvedPuzzleIds } from '../actions'
import { MiniBoard } from '@/components/MiniBoard'
import { SideToMove } from '@/components/SideToMove'
import {
  PuzzleFilters,
  type PuzzleColorFilter,
  type PuzzleKindFilter,
  type PuzzleStatusFilter,
} from '@/components/PuzzleFilters'
import { getStrings } from '@/lib/i18n/strings'
import { puzzleColorToMove, puzzleKindLabel, type MateProblem } from '@/lib/mateProblems'
import { allMateProblems } from '@/lib/puzzleSet'
import { getTrainingOrientation, resolveOrientation } from '@/lib/theme'
import { Badge } from '@/components/Badge'
import { PageHeader } from '@/components/PageHeader'
import { PuzzlePoints } from '@/components/PuzzlePoints'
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

  const page = Math.max(1, Number(pageParam) || 1)
  const status: PuzzleStatusFilter =
    statusParam === 'solved' || statusParam === 'all' ? statusParam : 'unsolved'
  const color: PuzzleColorFilter =
    colorParam === 'white' || colorParam === 'black' ? colorParam : 'all'
  const kind: PuzzleKindFilter = kindParam === 'mate' || kindParam === 'defend' ? kindParam : 'all'
  const mateIn = mateInParam ? Number(mateInParam) : undefined

  const [solvedIdList, points] = await Promise.all([getSolvedPuzzleIds(), getPuzzlePoints()])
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
  // Ignores the status filter but honors color/kind/mateIn.
  const nextUnsolved = problems.find((problem) => {
    if (solvedIds.has(problem.id)) return false
    if (color !== 'all' && puzzleColorToMove(problem) !== color) return false
    if (!matchesKind(problem)) return false
    if (mateIn !== undefined && problem.mateIn !== mateIn) return false
    return true
  })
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
                      <p className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                        <SideToMove color={puzzleColorToMove(problem)} compact />#{problem.id}
                      </p>
                      <div className="flex items-center gap-1">
                        {isSolved && (
                          <span
                            title={s.puzzles.solvedBadge}
                            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400"
                          >
                            ✓
                          </span>
                        )}
                        <Badge tone={problem.saves ? 'amber' : 'accent'} shape="tag">
                          {puzzleKindLabel(problem)}
                        </Badge>
                      </div>
                    </div>
                    <p className="truncate text-sm font-medium" title={problem.title}>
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

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-4 text-sm">
              <PageLink page={page - 1} filters={pageFilters} disabled={page <= 1}>
                {s.puzzlesPage.pagePrevious}
              </PageLink>
              <span className="text-zinc-600 dark:text-zinc-400">
                {s.puzzlesPage.pageOf(page, totalPages)}
              </span>
              <PageLink page={page + 1} filters={pageFilters} disabled={page >= totalPages}>
                {s.puzzlesPage.pageNext}
              </PageLink>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function PageLink({
  page,
  filters,
  disabled,
  children,
}: {
  page: number
  filters: Omit<PuzzlesSearchParams, 'page'>
  disabled: boolean
  children: React.ReactNode
}) {
  if (disabled) {
    return <span className="text-zinc-300 dark:text-zinc-700">{children}</span>
  }
  const params = new URLSearchParams({ page: String(page) })
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value)
  }
  return (
    <Link href={`/puzzles?${params}`} className="hover:underline">
      {children}
    </Link>
  )
}
