'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import {
  DEFAULT_PUZZLE_FILTERS,
  PUZZLE_RATING_BANDS,
  puzzleFiltersQuery,
  type PuzzleColorFilter,
  type PuzzleDifficultyFilter,
  type PuzzleFilterValues,
  type PuzzleKindFilter,
  type PuzzleStatusFilter,
} from '@/lib/puzzleFilters'
import { SectionLabel } from './Card'
import { Dialog, useCloseAtMd } from './Dialog'
import { FunnelIcon } from './NavIcons'
import { startRouteProgress } from './RouteProgressBar'
import { Select } from './Select'
import { buttonClass, chipClass, INPUT_CLASS, SEGMENTED_CLASS, segmentClass } from './styles'

type Option<T> = { value: T; label: string; title?: string }

/** URL-driven filters, in a sheet on phones; the server page does the filtering. */
export function PuzzleFilters({
  filters,
  availableMateIns,
}: {
  filters: PuzzleFilterValues
  availableMateIns: number[]
}) {
  const router = useRouter()
  const sheetRef = useRef<HTMLDialogElement>(null)
  useCloseAtMd(sheetRef)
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

  function options<K extends 'status' | 'color' | 'kind'>(
    key: K,
    tabs: Option<PuzzleFilterValues[K]>[],
    optionClass: (active: boolean) => string,
  ) {
    return tabs.map((tab) => {
      const active = filters[key] === tab.value
      return (
        <Link
          key={tab.value}
          href={hrefFor({ [key]: tab.value })}
          title={tab.title}
          aria-current={active ? 'true' : undefined}
          className={optionClass(active)}
        >
          {tab.label}
        </Link>
      )
    })
  }

  const segmented = `${SEGMENTED_CLASS} max-w-full flex-wrap`

  function difficultySelect(className = '') {
    return (
      <Select
        aria-label={t.difficultyGroup}
        value={filters.difficulty}
        onChange={(e) => navigate({ difficulty: e.target.value as PuzzleDifficultyFilter })}
        className={`${INPUT_CLASS} ${className}`}
      >
        <option value="all">{t.allDifficulties}</option>
        {PUZZLE_RATING_BANDS.map(({ id, min, max }) => (
          <option key={id} value={id}>
            {t.difficulty[id](min, max)}
          </option>
        ))}
        <option value="unrated">{t.unrated}</option>
      </Select>
    )
  }

  function lengthSelect(className = '') {
    return (
      <Select
        aria-label={t.lengthGroup}
        value={filters.mateIn ?? ''}
        onChange={(e) => navigate({ mateIn: Number(e.target.value) || undefined })}
        className={`${INPUT_CLASS} ${className}`}
      >
        <option value="">{t.allMateIn}</option>
        {availableMateIns.map((n) => (
          <option key={n} value={n}>
            {s.puzzles.mateIn(n)}
          </option>
        ))}
      </Select>
    )
  }

  const hasLengths = availableMateIns.length > 0
  const band = PUZZLE_RATING_BANDS.find((b) => b.id === filters.difficulty)
  const summary = [
    STATUS_TABS.find((tab) => tab.value === filters.status)?.label,
    filters.color !== 'all' && s.common.color[filters.color],
    filters.kind !== 'all' && KIND_TABS.find((tab) => tab.value === filters.kind)?.label,
    band
      ? t.difficulty[band.id](band.min, band.max)
      : filters.difficulty === 'unrated' && t.unrated,
    filters.mateIn && s.puzzles.mateIn(filters.mateIn),
  ].filter(Boolean)
  const active = (['status', 'color', 'kind', 'difficulty', 'mateIn'] as const).filter(
    (key) => filters[key] !== DEFAULT_PUZZLE_FILTERS[key],
  ).length

  return (
    <>
      <div className="hidden flex-wrap items-center gap-3 text-sm md:flex">
        <div role="group" aria-label={t.statusGroup} className={segmented}>
          {options('status', STATUS_TABS, segmentClass)}
        </div>
        <div role="group" aria-label={t.colorGroup} className={segmented}>
          {options('color', COLOR_TABS, segmentClass)}
        </div>
        <div role="group" aria-label={t.kindGroup} className={segmented}>
          {options('kind', KIND_TABS, segmentClass)}
        </div>
        {difficultySelect()}
        {hasLengths && lengthSelect()}
      </div>

      <div className="flex items-center gap-3 md:hidden">
        <button
          type="button"
          onClick={() => sheetRef.current?.showModal()}
          aria-haspopup="dialog"
          aria-label={active > 0 ? s.gamesPage.filtersActive(active) : undefined}
          className={`flex min-h-11 shrink-0 items-center gap-1.5 ${buttonClass()}`}
        >
          <FunnelIcon className="size-4 shrink-0" />
          {s.gamesPage.filters}
          {active > 0 && (
            <span className="bg-accent min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-semibold text-white tabular-nums">
              {active}
            </span>
          )}
        </button>
        <p className="line-clamp-2 min-w-0 text-sm text-zinc-600 dark:text-zinc-400">
          {summary.join(' · ')}
        </p>
      </div>

      <Dialog
        ref={sheetRef}
        title={s.gamesPage.filters}
        placement="bottom"
        className="md:hidden"
        bodyClassName="gap-4 p-5"
      >
        <SheetField label={t.statusGroup}>
          {options('status', STATUS_TABS, sheetChip)}
          <p className="w-full text-xs text-zinc-600 dark:text-zinc-400">
            {t.revealedOnly}: {t.revealedHelp}
          </p>
        </SheetField>
        <SheetField label={t.colorGroup}>{options('color', COLOR_TABS, sheetChip)}</SheetField>
        <SheetField label={t.kindGroup}>{options('kind', KIND_TABS, sheetChip)}</SheetField>
        <SheetField label={t.difficultyGroup}>{difficultySelect('min-h-11 w-full')}</SheetField>
        {hasLengths && (
          <SheetField label={t.lengthGroup}>{lengthSelect('min-h-11 w-full')}</SheetField>
        )}
        {active > 0 && (
          <Link
            href="/puzzles"
            className={`flex min-h-11 items-center self-start ${buttonClass()}`}
          >
            {s.gamesPage.clearFilters}
          </Link>
        )}
      </Dialog>
    </>
  )
}

function sheetChip(active: boolean): string {
  return `flex min-h-11 items-center ${chipClass(active)}`
}

function SheetField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <SectionLabel>{label}</SectionLabel>
      <div className="flex flex-wrap gap-2 has-[select]:flex-col">{children}</div>
    </div>
  )
}
