import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getPuzzlePoints, getRevealedPuzzleIds, getSolvedPuzzleIds } from '@/app/actions'
import { PuzzleBoard } from '@/components/PuzzleBoard'
import { getStrings } from '@/lib/i18n/strings'
import { puzzleKindLabel } from '@/lib/mateProblems'
import {
  matchesPuzzleFilters,
  parsePuzzleFilters,
  puzzleFiltersQuery,
  puzzleNeighbors,
} from '@/lib/puzzleFilters'
import { allMateProblems, getMateProblem } from '@/lib/puzzleSet'
import { Badge } from '@/components/Badge'
import { LINK_CLASS, TAP_AREA_CLASS } from '@/components/styles'

export default async function PuzzlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ [param: string]: string | string[] | undefined }>
}) {
  const { id } = await params
  const problem = getMateProblem(Number(id))
  if (!problem) notFound()

  const s = getStrings()
  const filters = parsePuzzleFilters(await searchParams)
  const [solvedIdList, revealedIdList, points] = await Promise.all([
    getSolvedPuzzleIds(),
    getRevealedPuzzleIds(),
    getPuzzlePoints(),
  ])
  const solvedIds = new Set(solvedIdList)
  const revealedIds = new Set(revealedIdList)
  const solved = solvedIds.has(problem.id)
  const { previousId, nextId, page } = puzzleNeighbors(allMateProblems(), problem.id, (p) =>
    matchesPuzzleFilters(p, filters, solvedIds, revealedIds),
  )
  const query = puzzleFiltersQuery(filters)
  const hrefFor = (id: number | null) => (id === null ? null : `/puzzles/${id}${query}`)

  const header = (
    <div className="flex flex-col gap-1">
      <Link
        href={`/puzzles${puzzleFiltersQuery(filters, page)}`}
        className={`w-fit text-sm ${TAP_AREA_CLASS} ${LINK_CLASS}`}
      >
        {s.puzzlesPage.backToList}
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-base font-semibold">
          #{problem.id} {problem.title}
        </h1>
        <Badge tone={problem.saves ? 'amber' : 'accent'} shape="tag">
          {puzzleKindLabel(problem)}
        </Badge>
        {solved && (
          <Badge tone="emerald" shape="tag">
            ✓ {s.puzzles.solvedBadge}
          </Badge>
        )}
      </div>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        {[
          problem.composer,
          problem.source,
          problem.year,
          problem.rating && s.puzzles.rating(problem.rating),
        ]
          .filter(Boolean)
          .join(' · ')}
        {problem.url && (
          <>
            {' · '}
            <a href={problem.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
              {s.puzzles.viewOnLichess}
            </a>
          </>
        )}
      </p>
    </div>
  )

  return (
    <PuzzleBoard
      key={problem.id}
      problem={problem}
      header={header}
      previousHref={hrefFor(previousId)}
      nextHref={hrefFor(nextId)}
      initialPoints={points}
    />
  )
}
