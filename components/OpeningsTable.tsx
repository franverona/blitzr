'use client'

import { Fragment, useState } from 'react'
import { EVAL_BANDS_CP, formatEval } from '@/lib/analysis'
import { getStrings } from '@/lib/i18n/strings'
import { START_FEN } from '@/lib/positions'
import type { OpeningFamily, OpeningStats } from '@/lib/types'
import { CardFacts, CardList } from './CardList'
import { MoveSequence } from './MoveSequence'
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from './NavIcons'
import { Select } from './Select'
import { accuracyTone, INPUT_CLASS, TONE_TEXT_CLASS } from './styles'
import { TableShell } from './TableShell'
import { Tooltip } from './Tooltip'

const SORT_KEYS = ['games', 'asWhite', 'asBlack', 'accuracy', 'openingEval'] as const
type SortKey = (typeof SORT_KEYS)[number]

function sortValue(stats: OpeningStats, key: SortKey): number | null {
  if (key === 'games') return stats.games
  if (key === 'asWhite') return stats.whiteGames > 0 ? stats.whiteScore : null
  if (key === 'asBlack') return stats.blackGames > 0 ? stats.blackScore : null
  if (key === 'accuracy') return stats.avgAccuracy
  return stats.avgOpeningEvalCp
}

// Rows without a value (no games with that color, none analyzed that far) stay last either way.
function compareBy(key: SortKey, dir: 'asc' | 'desc') {
  return (a: OpeningStats, b: OpeningStats) => {
    const va = sortValue(a, key)
    const vb = sortValue(b, key)
    if (va === null || vb === null) return va === vb ? b.games - a.games : va === null ? 1 : -1
    return (dir === 'asc' ? va - vb : vb - va) || b.games - a.games
  }
}

function scoreClass(score: number): string {
  if (score >= 0.6) return TONE_TEXT_CLASS.emerald
  if (score <= 0.4) return TONE_TEXT_CLASS.rose
  return 'text-zinc-600 dark:text-zinc-400'
}

function Score({ games, score }: { games: number; score: number }) {
  if (games === 0) return <span className="text-zinc-500">—</span>
  return (
    <>
      <span className={`font-medium ${scoreClass(score)}`}>{Math.round(score * 100)}%</span>{' '}
      <span className="text-zinc-500">({games})</span>
    </>
  )
}

function ResultBar({ stats }: { stats: OpeningStats }) {
  const results = stats.wins + stats.draws + stats.losses
  if (results === 0) return <span className="text-zinc-500">—</span>
  const width = (n: number) => ({ width: `${(n / results) * 100}%` })
  return (
    <div className="flex items-center gap-2">
      <div
        aria-hidden
        className="flex h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
      >
        <div className="bg-emerald-500" style={width(stats.wins)} />
        <div className="bg-zinc-400 dark:bg-zinc-500" style={width(stats.draws)} />
        <div className="bg-rose-500" style={width(stats.losses)} />
      </div>
      <span className="whitespace-nowrap tabular-nums">
        {stats.wins} / {stats.draws} / {stats.losses}
      </span>
    </div>
  )
}

function Accuracy({ stats }: { stats: OpeningStats }) {
  if (stats.avgAccuracy === null) return <span className="text-zinc-500">—</span>
  return (
    <>
      <span className={`font-medium ${TONE_TEXT_CLASS[accuracyTone(stats.avgAccuracy)]}`}>
        {stats.avgAccuracy.toFixed(1)}%
      </span>{' '}
      <span className="text-zinc-500">({stats.analyzedGames})</span>
    </>
  )
}

function openingEvalClass(cp: number): string {
  if (cp >= EVAL_BANDS_CP.edge) return TONE_TEXT_CLASS.emerald
  if (cp <= -EVAL_BANDS_CP.edge) return TONE_TEXT_CLASS.rose
  return 'text-zinc-600 dark:text-zinc-400'
}

function OpeningEval({ stats }: { stats: OpeningStats }) {
  const cp = stats.avgOpeningEvalCp
  if (cp === null) return <span className="text-zinc-500">—</span>
  return (
    <>
      <span className={`font-medium ${openingEvalClass(cp)}`}>
        {formatEval({ cp, mate: null, bestMove: null })}
      </span>{' '}
      <span className="text-zinc-500">({stats.openingEvalGames})</span>
    </>
  )
}

/** What `StatCells` shows, for a phone card. */
function StatFacts({ stats }: { stats: OpeningStats }) {
  const s = getStrings()
  const { headers, gameCount } = s.openingsTable
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <ResultBar stats={stats} />
        <span className="whitespace-nowrap tabular-nums">{gameCount(stats.games)}</span>
      </div>
      <CardFacts
        className="grid-cols-2"
        facts={[
          {
            label: headers.asWhite,
            value: <Score games={stats.whiteGames} score={stats.whiteScore} />,
          },
          {
            label: headers.asBlack,
            value: <Score games={stats.blackGames} score={stats.blackScore} />,
          },
          { label: headers.accuracy, value: <Accuracy stats={stats} /> },
          { label: headers.openingEval, value: <OpeningEval stats={stats} /> },
        ]}
      />
    </>
  )
}

/** The cells after Opening and ECO, shared by a family's row and its lines' rows. */
function StatCells({ stats, cellClass }: { stats: OpeningStats; cellClass: string }) {
  return (
    <>
      <td className={`${cellClass} tabular-nums`}>{stats.games}</td>
      <td className={cellClass}>
        <ResultBar stats={stats} />
      </td>
      <td className={`${cellClass} tabular-nums`}>
        <Score games={stats.whiteGames} score={stats.whiteScore} />
      </td>
      <td className={`${cellClass} tabular-nums`}>
        <Score games={stats.blackGames} score={stats.blackScore} />
      </td>
      <td className={`${cellClass} tabular-nums`}>
        <Accuracy stats={stats} />
      </td>
      <td className={`${cellClass} tabular-nums`}>
        <OpeningEval stats={stats} />
      </td>
    </>
  )
}

export function OpeningsTable({ families }: { families: OpeningFamily[] }) {
  const s = getStrings()
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'games',
    dir: 'desc',
  })

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function sortBy(key: SortKey) {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' },
    )
  }

  // Same look as the sortable headers of the games list.
  function header(key: SortKey, title?: string) {
    const active = sort.key === key
    return (
      <th
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
        className="px-3 py-2"
      >
        <button
          type="button"
          onClick={() => sortBy(key)}
          title={title}
          className="group inline-flex items-center gap-1 whitespace-nowrap uppercase hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {s.openingsTable.headers[key]}
          {active ? (
            sort.dir === 'asc' ? (
              <ArrowUpIcon className="size-3.5 shrink-0" />
            ) : (
              <ArrowDownIcon className="size-3.5 shrink-0" />
            )
          ) : (
            <ChevronsUpDownIcon className="size-3.5 shrink-0 opacity-40 group-hover:opacity-100" />
          )}
        </button>
      </th>
    )
  }

  if (families.length === 0) {
    return <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.openingsTable.empty}</p>
  }

  const compare = compareBy(sort.key, sort.dir)
  const sorted = [...families].sort(compare)

  return (
    <>
      <div className="flex flex-col items-start gap-3 text-sm md:hidden">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-zinc-600 dark:text-zinc-400">{s.gamesPage.sortBy}</span>
          <Select
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(':')
              setSort({ key: key as SortKey, dir: dir as 'asc' | 'desc' })
            }}
            className={`min-h-11 ${INPUT_CLASS}`}
          >
            {SORT_KEYS.flatMap((key) =>
              (['desc', 'asc'] as const).map((dir) => (
                <option key={`${key}:${dir}`} value={`${key}:${dir}`}>
                  {s.openingsTable.headers[key]} (
                  {dir === 'desc' ? s.gamesPage.sortDesc : s.gamesPage.sortAsc})
                </option>
              )),
            )}
          </Select>
        </label>
        <span className="text-zinc-600 dark:text-zinc-400">
          <Tooltip text={s.openingsTable.accuracyTooltip}>{s.openingsTable.accuracyHelp}</Tooltip>
        </span>
        <span className="text-zinc-600 dark:text-zinc-400">
          <Tooltip text={s.openingsTable.openingEvalTooltip}>
            {s.openingsTable.openingEvalHelp}
          </Tooltip>
        </span>
      </div>
      <CardList>
        {sorted.map((family) => {
          const key = family.ecoCode ?? 'unknown'
          const isOpen = expanded.has(key)
          return (
            <li key={key}>
              <div className="relative flex flex-col gap-1.5 px-3 pt-1 pb-3">
                {/* after: stretches the button over the whole card. */}
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(key)}
                  className="flex min-h-11 items-center gap-2 text-left font-medium after:absolute after:inset-0"
                >
                  <span aria-hidden className="w-3 shrink-0 text-zinc-500 dark:text-zinc-400">
                    {isOpen ? '▾' : '▸'}
                  </span>
                  <span className="min-w-0 flex-1">{family.label}</span>
                  <span className="shrink-0 font-normal text-zinc-600 dark:text-zinc-400">
                    {family.ecoCode ?? '—'}
                  </span>
                </button>
                {family.firstMoves && (
                  <span className="flex text-xs">
                    <MoveSequence fen={START_FEN} moves={family.firstMoves} />
                  </span>
                )}
                <StatFacts stats={family} />
              </div>
              {isOpen && (
                <ul className="divide-y divide-zinc-200 border-t border-zinc-200 bg-zinc-50/60 text-zinc-600 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-400">
                  {[...family.lines].sort(compare).map((line) => (
                    <li key={line.ecoName} className="flex flex-col gap-1.5 py-2.5 pr-3 pl-7">
                      <span>{line.ecoName}</span>
                      <StatFacts stats={line} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </CardList>
      <TableShell
        className="hidden md:block"
        head={
          <>
            <th className="px-3 py-2">{s.openingsTable.headers.opening}</th>
            <th className="px-3 py-2">{s.openingsTable.headers.eco}</th>
            {header('games')}
            <th className="px-3 py-2">{s.openingsTable.headers.wdl}</th>
            {header('asWhite')}
            {header('asBlack')}
            {header('accuracy', s.openingsTable.accuracyTooltip)}
            {header('openingEval', s.openingsTable.openingEvalTooltip)}
          </>
        }
      >
        {sorted.map((family) => {
          const key = family.ecoCode ?? 'unknown'
          const isOpen = expanded.has(key)
          return (
            <Fragment key={key}>
              <tr
                onClick={() => toggle(key)}
                className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
              >
                <td className="px-3 py-2 font-medium">
                  <span className="flex items-baseline">
                    <span className="mr-1 inline-block w-3 shrink-0 text-zinc-500 dark:text-zinc-400">
                      {isOpen ? '▾' : '▸'}
                    </span>
                    <span className="flex flex-col gap-0.5">
                      {family.label}
                      {family.firstMoves && (
                        <span className="flex text-xs font-normal">
                          <MoveSequence fen={START_FEN} moves={family.firstMoves} />
                        </span>
                      )}
                    </span>
                  </span>
                </td>
                <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">
                  {family.ecoCode ?? '—'}
                </td>
                <StatCells stats={family} cellClass="px-3 py-2" />
              </tr>
              {isOpen &&
                [...family.lines].sort(compare).map((line) => (
                  <tr
                    key={`${key}-${line.ecoName}`}
                    className="bg-zinc-50/60 text-zinc-600 dark:bg-zinc-900/30 dark:text-zinc-400"
                  >
                    <td className="py-1.5 pr-3 pl-7" colSpan={2}>
                      {line.ecoName}
                    </td>
                    <StatCells stats={line} cellClass="px-3 py-1.5" />
                  </tr>
                ))}
            </Fragment>
          )
        })}
      </TableShell>
    </>
  )
}
