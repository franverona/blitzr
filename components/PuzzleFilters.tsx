'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { getStrings } from '@/lib/i18n/strings'
import {
  PUZZLE_RATING_BANDS,
  puzzleFiltersQuery,
  type PuzzleColorFilter,
  type PuzzleDifficultyFilter,
  type PuzzleFilterValues,
  type PuzzleKindFilter,
  type PuzzleStatusFilter,
} from '@/lib/puzzleFilters'
import { startRouteProgress } from './RouteProgressBar'
import { Select } from './Select'
import { INPUT_CLASS, SEGMENTED_CLASS, segmentClass } from './styles'

type Option<T> = { value: T; label: string; title?: string }

/** URL-driven filters; the server page does the filtering. */
export function PuzzleFilters({
  filters,
  availableMateIns,
}: {
  filters: PuzzleFilterValues
  availableMateIns: number[]
}) {
  const router = useRouter()
  const s = getStrings()
  const t = s.puzzlesPage.filters

  const STATUS_TABS: Option<PuzzleStatusFilter>[] = [
    { value: 'all', label: t.allStatus },
    { value: 'unsolved', label: t.unsolvedOnly },
    { value: 'revealed', label: t.revealedOnly, title: t.revealedHelp },
    { value: 'solved', label: t.solvedOnly },
  ]
  const COLOR_TABS: Option<PuzzleColorFilter>[] = [
    { value: 'all', label: t.allColors },
    { value: 'white', label: s.common.color.white },
    { value: 'black', label: s.common.color.black },
  ]
  const KIND_TABS: Option<PuzzleKindFilter>[] = [
    { value: 'all', label: t.allKinds },
    { value: 'mate', label: t.mateKind },
    { value: 'defend', label: t.defendKind },
  ]

  // Leaves the page out, so its number can't overrun a narrower result set.
  function hrefFor(next: Partial<PuzzleFilterValues>): string {
    return `/puzzles${puzzleFiltersQuery({ ...filters, ...next })}`
  }

  function navigate(next: Partial<PuzzleFilterValues>) {
    startRouteProgress()
    router.push(hrefFor(next))
  }

  function group<K extends 'status' | 'color' | 'kind'>(
    label: string,
    tabs: Option<PuzzleFilterValues[K]>[],
    key: K,
  ) {
    return (
      <div role="group" aria-label={label} className={`${SEGMENTED_CLASS} max-w-full flex-wrap`}>
        {tabs.map((tab) => {
          const active = filters[key] === tab.value
          return (
            <Link
              key={tab.value}
              href={hrefFor({ [key]: tab.value })}
              title={tab.title}
              aria-current={active ? 'true' : undefined}
              className={segmentClass(active)}
            >
              {tab.label}
            </Link>
          )
        })}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {group(t.statusGroup, STATUS_TABS, 'status')}
      {group(t.colorGroup, COLOR_TABS, 'color')}
      {group(t.kindGroup, KIND_TABS, 'kind')}
      <Select
        aria-label={t.difficultyGroup}
        value={filters.difficulty}
        onChange={(e) => navigate({ difficulty: e.target.value as PuzzleDifficultyFilter })}
        className={INPUT_CLASS}
      >
        <option value="all">{t.allDifficulties}</option>
        {PUZZLE_RATING_BANDS.map(({ id, min, max }) => (
          <option key={id} value={id}>
            {t.difficulty[id](min, max)}
          </option>
        ))}
        <option value="unrated">{t.unrated}</option>
      </Select>
      {availableMateIns.length > 0 && (
        <Select
          aria-label={t.lengthGroup}
          value={filters.mateIn ?? ''}
          onChange={(e) => navigate({ mateIn: Number(e.target.value) || undefined })}
          className={INPUT_CLASS}
        >
          <option value="">{t.allMateIn}</option>
          {availableMateIns.map((n) => (
            <option key={n} value={n}>
              {s.puzzles.mateIn(n)}
            </option>
          ))}
        </Select>
      )}
    </div>
  )
}
