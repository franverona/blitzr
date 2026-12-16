import { describeEval, evalBarPercent, evalSymbol, formatEval, formatEvalBar } from '@/lib/analysis'
import type { PositionEval } from '@/lib/types'

export function EvalBar({
  evaluation,
  boardOrientation,
  className = '',
}: {
  evaluation: PositionEval
  boardOrientation: 'white' | 'black'
  className?: string
}) {
  // Rounded: Node's and the browser's Math.exp can differ in the last bit, which would break hydration.
  const whitePercent = Math.round(evalBarPercent(evaluation) * 100) / 100
  // Anchor the white fill to White's side of the board.
  const whiteAtBottom = boardOrientation === 'white'
  const whiteLeads = whitePercent >= 50
  // The number sits at the leading side's end, like chess.com's gauge.
  const labelAtBottom = whiteLeads === whiteAtBottom

  return (
    <div
      // Fixed black/white like chess.com's gauge, not theme-aware; only the outline follows the
      // theme, so White's half doesn't melt into the light canvas.
      className={`relative flex w-5 shrink-0 flex-col ${whiteAtBottom ? 'justify-end' : 'justify-start'} overflow-hidden rounded-sm bg-zinc-950 ring-1 ring-zinc-400 dark:ring-zinc-700 ${className}`}
      title={`${evalSymbol(evaluation)} ${describeEval(evaluation)} (${formatEval(evaluation)})`}
    >
      <div
        className="w-full bg-zinc-100 transition-[height]"
        style={{ height: `${whitePercent}%` }}
      />
      <span
        aria-hidden
        className={`absolute inset-x-0 text-center text-[9px] leading-none font-semibold tabular-nums ${
          labelAtBottom ? 'bottom-1' : 'top-1'
        } ${whiteLeads ? 'text-zinc-900' : 'text-zinc-100'}`}
      >
        {formatEvalBar(evaluation)}
      </span>
    </div>
  )
}
