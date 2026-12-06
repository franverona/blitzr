import { getStrings } from '@/lib/i18n/strings'
import { KnightGlyph } from './KnightGlyph'

// The badge background, not just the glyph tint, carries the color contrast.
export function KnightIcon({ color }: { color: 'white' | 'black' }) {
  const s = getStrings()
  const isWhite = color === 'white'
  return (
    <span
      role="img"
      aria-label={s.knightIcon.playingAs(s.common.color[color])}
      title={s.common.color[color]}
      // A ring wherever the badge matches the canvas: white in light theme, black in dark.
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm p-1 ${isWhite ? 'ring-1 ring-zinc-300 dark:ring-0' : 'dark:ring-1 dark:ring-zinc-500'}`}
      style={
        isWhite
          ? { backgroundColor: '#fff', color: '#3a3a3a' }
          : { backgroundColor: '#3a3a3a', color: '#fff' }
      }
    >
      <KnightGlyph className="h-full w-full" />
    </span>
  )
}
