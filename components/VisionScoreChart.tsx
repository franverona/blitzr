import { formatDate } from '@/lib/dates'

const WIDTH = 480
const HEIGHT = 120
const PAD_LEFT = 28
const PAD_RIGHT = 8
const PAD_TOP = 8
const PAD_BOTTOM = 8
const PLOT_WIDTH = WIDTH - PAD_LEFT - PAD_RIGHT
const PLOT_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM

/** Score per run, oldest left. The x-axis is run index, like the accuracy trend. */
export function VisionScoreChart({
  series,
  label,
}: {
  series: { score: number; createdAt: string }[]
  label: string
}) {
  const max = Math.max(1, ...series.map((p) => p.score))
  const x = (i: number) =>
    series.length <= 1
      ? PAD_LEFT + PLOT_WIDTH / 2
      : PAD_LEFT + (i / (series.length - 1)) * PLOT_WIDTH
  const y = (score: number) => PAD_TOP + (1 - score / max) * PLOT_HEIGHT
  const points = series.map((p, i) => `${x(i)},${y(p.score)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} className="w-full">
      {[0, max].map((v) => (
        <g key={v}>
          <line
            x1={PAD_LEFT}
            x2={WIDTH - PAD_RIGHT}
            y1={y(v)}
            y2={y(v)}
            className="stroke-zinc-200 dark:stroke-zinc-800"
          />
          <text
            x={PAD_LEFT - 6}
            y={y(v)}
            textAnchor="end"
            dominantBaseline="middle"
            className="fill-zinc-500 text-[11px] tabular-nums dark:fill-zinc-400"
          >
            {v}
          </text>
        </g>
      ))}
      {series.length > 1 && (
        <polyline
          points={points}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          className="stroke-zinc-700 dark:stroke-zinc-300"
        />
      )}
      {series.map((p, i) => (
        <circle
          key={i}
          cx={x(i)}
          cy={y(p.score)}
          r={3}
          className="fill-zinc-900 dark:fill-zinc-100"
        >
          <title>{`${formatDate(Date.parse(p.createdAt) / 1000)}: ${p.score}`}</title>
        </circle>
      ))}
    </svg>
  )
}
