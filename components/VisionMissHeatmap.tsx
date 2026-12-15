import { getStrings } from '@/lib/i18n/strings'
import type { MissedSquareStats } from '@/lib/visionStats'

const FILES = 'abcdefgh'
const RANKS = '87654321'
// So a square missed once still shows against the board.
const MIN_OPACITY = 0.2

/** Misses per square from White's side, darker where missed more. */
export function VisionMissHeatmap({ stats, label }: { stats: MissedSquareStats; label: string }) {
  const t = getStrings().vision.stats
  return (
    <div className="flex flex-col gap-3">
      <div className="grid w-full max-w-72 grid-cols-[auto_1fr] gap-1">
        <div className="grid grid-rows-8 text-[10px] text-zinc-500" aria-hidden>
          {[...RANKS].map((r) => (
            <span key={r} className="flex items-center">
              {r}
            </span>
          ))}
        </div>
        <div
          role="img"
          aria-label={label}
          className="grid aspect-square grid-cols-8 overflow-hidden rounded border border-zinc-300 dark:border-zinc-700"
        >
          {[...RANKS].flatMap((rank, r) =>
            [...FILES].map((file, f) => {
              const square = `${file}${rank}`
              const count = stats.counts[square] ?? 0
              const light = (r + f) % 2 === 0
              const share = stats.max > 0 ? count / stats.max : 0
              return (
                <div
                  key={square}
                  title={t.missedCount(square, count)}
                  className={`relative flex items-center justify-center text-[10px] font-semibold tabular-nums ${light ? 'bg-zinc-100 dark:bg-zinc-700' : 'bg-zinc-300 dark:bg-zinc-800'}`}
                >
                  {count > 0 && (
                    <>
                      <span
                        className="absolute inset-0 bg-rose-600 dark:bg-rose-500"
                        style={{
                          opacity: MIN_OPACITY + (1 - MIN_OPACITY) * share,
                        }}
                      />
                      <span
                        className={`relative ${share >= 0.5 ? 'text-white' : 'text-zinc-900 dark:text-white'}`}
                      >
                        {count}
                      </span>
                    </>
                  )}
                </div>
              )
            }),
          )}
        </div>
        <span />
        <div className="grid grid-cols-8 text-center text-[10px] text-zinc-500" aria-hidden>
          {[...FILES].map((file) => (
            <span key={file}>{file}</span>
          ))}
        </div>
      </div>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t.mostMissed}:{' '}
        {stats.mostMissed.map((m, i) => (
          <span key={m.square}>
            {i > 0 && ', '}
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {m.square}
            </span>{' '}
            ({m.count})
          </span>
        ))}
      </p>
    </div>
  )
}
