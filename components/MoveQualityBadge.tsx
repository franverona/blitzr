import { getStrings } from '@/lib/i18n/strings'
import type { GoodMoveGlyph, MoveQualityTier } from '@/lib/moveQuality'
import { Badge } from './Badge'
import { toneClass, type Tone } from './styles'

export type BadMoveTier = Extract<MoveQualityTier, 'inaccuracy' | 'mistake' | 'blunder'>
export type MoveGlyph = BadMoveTier | GoodMoveGlyph

const GLYPH_TONE: Record<MoveGlyph, Tone> = {
  good: 'emerald',
  only: 'emerald',
  inaccuracy: 'zinc',
  mistake: 'amber',
  blunder: 'rose',
}

// Standard annotation glyphs, as Lichess and Chess.com mark moves.
const GLYPH: Record<MoveGlyph, string> = {
  good: '!',
  only: '□',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
}

function glyphLabel(glyph: MoveGlyph): string {
  const s = getStrings()
  if (glyph === 'good') return s.annotations.goodMove
  if (glyph === 'only') return s.annotations.onlyMove
  return s.analysisPanel.moveQuality[glyph]
}

/** `compact`: the glyph only (the move list), with the word as tooltip and screen-reader text. */
export function MoveQualityBadge({
  tier,
  compact = false,
}: {
  tier: MoveGlyph
  compact?: boolean
}) {
  const label = glyphLabel(tier)
  if (compact) {
    return (
      <span
        title={label}
        className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs leading-none font-bold ${toneClass(GLYPH_TONE[tier])}`}
      >
        <span aria-hidden="true">{GLYPH[tier]}</span>
        <span className="sr-only">{label}</span>
      </span>
    )
  }
  return (
    <Badge tone={GLYPH_TONE[tier]} shape="tag">
      {label}
    </Badge>
  )
}
