import { defaultPieces } from 'react-chessboard'
import { getStrings } from '@/lib/i18n/strings'
import type { SanPiece } from '@/lib/san'
import { squarePercent } from './GameEndBadge'
import { useSettings } from './SettingsProvider'

export type PromotionPiece = 'q' | 'r' | 'b' | 'n'

// All four: puzzles and engine moves can need underpromotion (e.g. cxb8=N#).
const PROMOTION_PIECES: { promotion: PromotionPiece; glyph: SanPiece }[] = [
  { promotion: 'q', glyph: 'Q' },
  { promotion: 'r', glyph: 'R' },
  { promotion: 'b', glyph: 'B' },
  { promotion: 'n', glyph: 'N' },
]

/** Overlay for a square board wrapper with `relative`: a column of pieces on the promotion square. */
export function PromotionPicker({
  color,
  square,
  orientation,
  onChoose,
}: {
  color: 'white' | 'black'
  square: string
  orientation: 'white' | 'black'
  onChoose: (promotion: PromotionPiece) => void
}) {
  const s = getStrings()
  const { pieces } = useSettings()
  const { left, top } = squarePercent(square, orientation)
  // Grows toward the board's middle: down from the top edge, up from the bottom one.
  const fromTop = top < 50
  return (
    <div className="absolute inset-0 z-20 bg-black/50">
      <div
        role="group"
        aria-label={s.puzzles.choosePromotion}
        className={`absolute flex w-[12.5%] overflow-hidden rounded bg-white shadow-xl dark:bg-zinc-800 ${fromTop ? 'flex-col' : 'flex-col-reverse'}`}
        style={{
          left: `${left}%`,
          ...(fromTop ? { top: `${top}%` } : { bottom: `${100 - top - 12.5}%` }),
        }}
      >
        {PROMOTION_PIECES.map(({ promotion, glyph }) => {
          const Piece = (pieces ?? defaultPieces)[`${color[0]}${glyph}`]
          return (
            <button
              key={promotion}
              onClick={() => onChoose(promotion)}
              className="aspect-square w-full hover:bg-zinc-200 dark:hover:bg-zinc-600"
            >
              <Piece />
            </button>
          )
        })}
      </div>
    </div>
  )
}
