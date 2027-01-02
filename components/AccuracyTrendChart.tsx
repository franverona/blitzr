'use client'

import { useMemo, useRef, useState } from 'react'
import { ROLLING_AVERAGE_WINDOW, rollingAverage, type TrendMetric } from '@/lib/accuracyTrend'
import { formatDate } from '@/lib/dates'
import { getStrings } from '@/lib/i18n/strings'
import type { AccuracyTrendPoint } from '@/lib/types'
import { SectionLabel } from './Card'
import { useDateRangePending } from './DateRangePending'
import { Spinner } from './Spinner'
import { SEGMENTED_CLASS, segmentClass } from './styles'

const WIDTH = 640
const HEIGHT = 200
const PAD_LEFT = 32
const PAD_RIGHT = 8
const PAD_TOP = 10
// Room for the x-axis date labels.
const PAD_BOTTOM = 26
const PLOT_WIDTH = WIDTH - PAD_LEFT - PAD_RIGHT
const PLOT_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM
const BASELINE_Y = HEIGHT - PAD_BOTTOM

// Only a few reference dates, since the x-axis is game index.
const X_TICK_COUNT = 4

function xFor(index: number, count: number): number {
  if (count <= 1) return PAD_LEFT + PLOT_WIDTH / 2
  return PAD_LEFT + (index / (count - 1)) * PLOT_WIDTH
}

interface Axis {
  min: number
  max: number
}

/**
 * Accuracy's floor is zoomed to the data (in steps of 10), since most games sit well above 50%.
 * Blunders start at 0 and end on an even count, so the middle gridline is a whole number.
 */
function yAxis(points: AccuracyTrendPoint[], metric: TrendMetric): Axis {
  const values = points.map((p) => p[metric])
  if (metric === 'blunders')
    return { min: 0, max: Math.max(2, Math.ceil(Math.max(...values) / 2) * 2) }
  const min = Math.max(0, Math.min(80, Math.floor((Math.min(...values) - 5) / 10) * 10))
  return { min, max: 100 }
}

function yFor(value: number, { min, max }: Axis): number {
  return PAD_TOP + (1 - (value - min) / (max - min)) * PLOT_HEIGHT
}

/** `X_TICK_COUNT` evenly spaced indices including first and last. */
function xTickIndices(count: number): number[] {
  if (count <= X_TICK_COUNT) return Array.from({ length: count }, (_, i) => i)
  const indices = new Set<number>()
  for (let i = 0; i < X_TICK_COUNT; i++) {
    indices.add(Math.round((i * (count - 1)) / (X_TICK_COUNT - 1)))
  }
  return [...indices].sort((a, b) => a - b)
}

/**
 * Hand-rolled SVG chart: muted per-game dots plus a rolling-average line.
 * The x-axis is game index, not date — sessions are bursty, so date spacing
 * would pile points up on busy days.
 */
export function AccuracyTrendChart({ points }: { points: AccuracyTrendPoint[] }) {
  const s = getStrings()
  const svgRef = useRef<SVGSVGElement>(null)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [metric, setMetric] = useState<TrendMetric>('accuracy')
  const [showDots, setShowDots] = useState(true)
  const pending = useDateRangePending()?.isPending ?? false

  const averages = useMemo(() => rollingAverage(points, metric), [points, metric])
  const xTicks = useMemo(() => xTickIndices(points.length), [points.length])
  const axis = useMemo(() => yAxis(points, metric), [points, metric])
  const gridValues = [axis.min, (axis.min + axis.max) / 2, axis.max]
  const formatAverage = (average: number) =>
    metric === 'accuracy' ? `${average}%` : average.toFixed(1)

  // Reset hover when the date filter changes `points`, or a stale index could
  // overrun a shorter series. Done during render rather than in an effect.
  const [prevPoints, setPrevPoints] = useState(points)
  if (points !== prevPoints) {
    setPrevPoints(points)
    setHoverIndex(null)
  }

  if (points.length === 0) {
    return pending ? (
      <p role="status" className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
        <Spinner />
        {s.dateRangeFilter.loading}
      </p>
    ) : (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.accuracyTrend.empty}</p>
    )
  }

  const linePath = averages
    .map((avg, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i, points.length)} ${yFor(avg, axis)}`)
    .join(' ')
  const areaPath = `${linePath} L ${xFor(points.length - 1, points.length)} ${BASELINE_Y} L ${xFor(0, points.length)} ${BASELINE_Y} Z`

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current
    if (!svg || points.length === 0) return
    const rect = svg.getBoundingClientRect()
    const relativeX = ((e.clientX - rect.left) / rect.width) * WIDTH
    const ratio = points.length <= 1 ? 0 : (relativeX - PAD_LEFT) / PLOT_WIDTH
    const index = Math.round(ratio * (points.length - 1))
    setHoverIndex(Math.min(points.length - 1, Math.max(0, index)))
  }

  // Hover is off while a new range loads: the old points are about to be replaced.
  const shownIndex = pending ? null : hoverIndex
  const hovered = shownIndex !== null ? points[shownIndex] : null
  const hoveredAverage = shownIndex !== null ? averages[shownIndex] : null
  // ponytail: fixed 8–92% clamp keeps the tooltip on-chart; no real collision
  // math against its rendered width.
  const hoverXPercent =
    shownIndex !== null
      ? Math.min(92, Math.max(8, (xFor(shownIndex, points.length) / WIDTH) * 100))
      : 0

  return (
    <section id="trend" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>{s.accuracyTrend.titles[metric]}</SectionLabel>
        <div role="group" aria-label={s.accuracyTrend.metric} className={SEGMENTED_CLASS}>
          {(['accuracy', 'blunders'] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === metric}
              onClick={() => setMetric(id)}
              className={segmentClass(id === metric)}
            >
              {s.accuracyTrend.metrics[id]}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-600 dark:text-zinc-500">
          {s.accuracyTrend.caption(ROLLING_AVERAGE_WINDOW)}
          {metric === 'blunders' && ` ${s.accuracyTrend.blundersHint}`}
        </p>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-500 pointer-coarse:py-3">
          <input
            type="checkbox"
            checked={showDots}
            onChange={(e) => setShowDots(e.target.checked)}
            className="accent-accent"
          />
          {s.accuracyTrend.showDots}
        </label>
      </div>

      <div className="relative pt-8">
        <svg
          ref={svgRef}
          role="img"
          aria-label={s.accuracyTrend.chartLabel(
            s.accuracyTrend.titles[metric],
            ROLLING_AVERAGE_WINDOW,
            formatAverage(averages[averages.length - 1]),
          )}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className={`w-full ${pending ? 'pointer-events-none opacity-40' : ''}`}
          aria-hidden={pending || undefined}
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverIndex(null)}
        >
          {gridValues.map((value) => (
            <g key={value}>
              <line
                x1={PAD_LEFT}
                x2={WIDTH - PAD_RIGHT}
                y1={yFor(value, axis)}
                y2={yFor(value, axis)}
                className="stroke-zinc-200 dark:stroke-zinc-800"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={PAD_LEFT - 6}
                y={yFor(value, axis)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-zinc-500 text-[7px]"
              >
                {value}
              </text>
            </g>
          ))}

          {xTicks.map((i) => {
            const x = xFor(i, points.length)
            const anchor =
              i === xTicks[0] ? 'start' : i === xTicks[xTicks.length - 1] ? 'end' : 'middle'
            return (
              <g key={i}>
                <line
                  x1={x}
                  x2={x}
                  y1={BASELINE_Y}
                  y2={BASELINE_Y + 4}
                  className="stroke-zinc-300 dark:stroke-zinc-700"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={x}
                  y={BASELINE_Y + 14}
                  textAnchor={anchor}
                  className="fill-zinc-500 text-[7px]"
                >
                  {/* DD/MM only; the full date is in the tooltip. */}
                  {formatDate(points[i].endTime).slice(0, 5)}
                </text>
              </g>
            )
          })}

          <path d={areaPath} className="fill-accent/10" />
          <path
            d={linePath}
            fill="none"
            className="stroke-accent"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {showDots &&
            points.map(
              (p, i) =>
                shownIndex !== i && (
                  <circle
                    key={p.gameId}
                    cx={xFor(i, points.length)}
                    cy={yFor(p[metric], axis)}
                    r={2}
                    className="fill-zinc-500/35"
                  />
                ),
            )}

          {shownIndex !== null && hovered && (
            <>
              <line
                x1={xFor(shownIndex, points.length)}
                x2={xFor(shownIndex, points.length)}
                y1={PAD_TOP}
                y2={BASELINE_Y}
                className="stroke-zinc-400 dark:stroke-zinc-600"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={xFor(shownIndex, points.length)}
                cy={yFor(hovered[metric], axis)}
                r={4}
                className="fill-accent stroke-zinc-50 dark:stroke-zinc-950"
                strokeWidth={2}
              />
            </>
          )}
        </svg>

        {pending && (
          <div className="absolute inset-0 flex items-center justify-center">
            <p
              role="status"
              className="flex items-center gap-2 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-700 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:shadow-none"
            >
              <Spinner />
              {s.dateRangeFilter.loading}
            </p>
          </div>
        )}

        {hovered && hoveredAverage !== null && (
          <div
            className="pointer-events-none absolute top-0 flex flex-col gap-0.5 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-xs whitespace-nowrap shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
            style={{ left: `${hoverXPercent}%`, transform: 'translateX(-50%)' }}
          >
            <span className="font-medium text-zinc-900 dark:text-zinc-100">
              {hovered.gameLabel}
            </span>
            <span className="text-zinc-600 dark:text-zinc-400">
              {metric === 'accuracy'
                ? `${hovered.accuracy}%`
                : s.accuracyTrend.blunders(hovered.blunders)}
            </span>
            <span className="text-zinc-600 dark:text-zinc-500">
              {s.accuracyTrend.tooltipAverage(ROLLING_AVERAGE_WINDOW)}:{' '}
              {formatAverage(hoveredAverage)}
            </span>
          </div>
        )}
      </div>
    </section>
  )
}
