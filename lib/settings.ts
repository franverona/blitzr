import { getSessionSize, type SessionSize } from './drill'
import { parseSidebarLayout, serializeSidebarLayout, type SidebarItem } from './sidebar'
import {
  ANALYSIS_STRENGTHS,
  DEFAULT_ANALYSIS_STRENGTH,
  type AnalysisStrength,
} from './stockfish/analyze'
import {
  getBoardColorPreset,
  getMoveNotation,
  getPieceSet,
  getPlaySpeed,
  getTrainingOrientation,
  type BoardColorPreset,
  type MoveNotation,
  type PieceSet,
  type PlaySpeed,
  type TrainingOrientation,
} from './theme'

/** The settings synced across devices: one `app_state` row each, `setting.<key>`. */
export interface Settings {
  theme: 'light' | 'dark'
  boardColor: BoardColorPreset['id']
  pieceSet: PieceSet
  showCoordinates: boolean
  moveNotation: MoveNotation
  moveSounds: boolean
  playSpeed: PlaySpeed
  analysisStrength: AnalysisStrength
  /** Spoiler-free review: hides the eval bar and engine best-move arrows. */
  hideEngineHints: boolean
  trainingOrientation: TrainingOrientation
  drillSessionSize: SessionSize
  drillAutoAdvance: boolean
  autoAdvancePuzzles: boolean
  /** Nav sections in sidebar order; hidden ones show under "More". */
  sidebar: SidebarItem[]
}
export type SettingKey = keyof Settings

const offByDefault = (raw: string | undefined) => raw === '1'
const onByDefault = (raw: string | undefined) => raw !== '0'

/** Each falls back to its default for a missing or invalid value. */
const PARSERS: { [K in SettingKey]: (raw: string | undefined) => Settings[K] } = {
  theme: (raw) => (raw === 'light' ? 'light' : 'dark'),
  boardColor: (raw) => getBoardColorPreset(raw).id,
  pieceSet: getPieceSet,
  showCoordinates: onByDefault,
  moveNotation: getMoveNotation,
  moveSounds: onByDefault,
  playSpeed: getPlaySpeed,
  analysisStrength: (raw) =>
    raw && Object.hasOwn(ANALYSIS_STRENGTHS, raw)
      ? (raw as AnalysisStrength)
      : DEFAULT_ANALYSIS_STRENGTH,
  hideEngineHints: offByDefault,
  trainingOrientation: getTrainingOrientation,
  drillSessionSize: getSessionSize,
  drillAutoAdvance: offByDefault,
  autoAdvancePuzzles: offByDefault,
  sidebar: parseSidebarLayout,
}

export const SETTING_KEYS = Object.keys(PARSERS) as SettingKey[]

type RawSettings = Partial<Record<SettingKey, string>>

export function parseSettings(raw: RawSettings): Settings {
  return Object.fromEntries(
    SETTING_KEYS.map((key) => [key, PARSERS[key](raw[key])]),
  ) as unknown as Settings
}

/** `raw` as it would be stored, with anything invalid replaced by the default. */
function normalize(key: SettingKey, raw: string): string {
  const value = PARSERS[key](raw)
  if (typeof value === 'boolean') return value ? '1' : '0'
  return Array.isArray(value) ? serializeSidebarLayout(value) : String(value)
}

export function isValidSetting(key: unknown, value: unknown): key is SettingKey {
  return (
    typeof key === 'string' &&
    Object.hasOwn(PARSERS, key) &&
    typeof value === 'string' &&
    normalize(key as SettingKey, value) === value
  )
}

/** Settings from the per-browser cookies they used to live in (`blitzr-board-color`…). */
export function settingsFromCookies(get: (name: string) => string | undefined): RawSettings {
  const raw: RawSettings = {}
  for (const key of SETTING_KEYS) {
    const value = get(`blitzr-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`)
    if (value !== undefined) raw[key] = normalize(key, value)
  }
  return raw
}
