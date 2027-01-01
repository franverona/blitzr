'use client'

import { Chessboard, defaultPieces } from 'react-chessboard'
import { getStrings } from '@/lib/i18n/strings'
import { START_FEN } from '@/lib/positions'
import { BOARD_COLOR_PRESETS, MOVE_NOTATIONS, PIECE_SETS, REVEAL_ARROW_COLOR } from '@/lib/theme'
import { BoardCoordinates } from './BoardCoordinates'
import { STATIC_BOARD_STYLE } from './boardTouch'
import { SectionLabel } from './Card'
import { EvalBar } from './EvalBar'
import { MoveSequence } from './MoveSequence'
import { piecesFor } from './pieceSets'
import { useSettings } from './SettingsProvider'
import { Switch } from './Switch'

// Static preview with an obvious engine move (Ng5) for the hide-hints toggle.
const PREVIEW_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'
const PREVIEW_EVAL = { cp: 30, mate: null, bestMove: null }
const PREVIEW_MOVES = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']

const ROW_PAD = 'py-4 text-sm first:pt-0 last:pb-0'
export const ROW_CLASS = `flex flex-col gap-2 ${ROW_PAD}`
export const HINT_CLASS = 'text-xs text-zinc-600 dark:text-zinc-500'

/** Theme, board colors, piece set, coordinates and notation: Settings → Appearance's rows. */
export function AppearanceControls() {
  const s = getStrings()
  const settings = useSettings()
  return (
    <>
      <Toggle
        label={s.settings.darkTheme}
        checked={settings.theme === 'dark'}
        onChange={() => settings.setTheme(settings.theme === 'dark' ? 'light' : 'dark')}
      />
      <div className={ROW_CLASS}>
        <span>{s.settings.boardColors}</span>
        <div className="flex flex-wrap gap-2">
          {BOARD_COLOR_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => settings.setBoardColorPreset(preset.id)}
              aria-pressed={settings.presetId === preset.id}
              className="flex w-14 flex-col items-center gap-1 text-center text-xs"
            >
              <span
                className={`grid size-14 grid-cols-2 overflow-hidden rounded-md border-2 ${
                  settings.presetId === preset.id
                    ? 'border-accent'
                    : 'border-transparent hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                {[preset.light, preset.dark, preset.dark, preset.light].map((color, i) => (
                  <span
                    key={i}
                    style={{
                      backgroundColor: color,
                      // The hint/vision highlight, layered as it is on the board.
                      backgroundImage:
                        i === 1 ? `linear-gradient(${preset.hint}, ${preset.hint})` : undefined,
                    }}
                  />
                ))}
              </span>
              {s.settings.presets[preset.id]}
            </button>
          ))}
        </div>
      </div>
      <div className={ROW_CLASS}>
        <span>{s.settings.pieceSet}</span>
        <div className="flex flex-wrap gap-2">
          {PIECE_SETS.map((set) => {
            const pieces = piecesFor(set) ?? defaultPieces
            const WhiteKnight = pieces.wN
            const BlackKnight = pieces.bN
            return (
              <button
                key={set}
                type="button"
                onClick={() => settings.setPieceSet(set)}
                aria-pressed={settings.pieceSet === set}
                className="flex w-14 flex-col items-center gap-1 text-center text-xs"
              >
                <span
                  className={`grid size-14 grid-cols-2 items-center overflow-hidden rounded-md border-2 ${
                    settings.pieceSet === set
                      ? 'border-accent'
                      : 'border-transparent hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span
                    className="flex h-full items-center"
                    style={{ backgroundColor: settings.dark }}
                  >
                    <WhiteKnight />
                  </span>
                  <span
                    className="flex h-full items-center"
                    style={{ backgroundColor: settings.light }}
                  >
                    <BlackKnight />
                  </span>
                </span>
                {set === 'default'
                  ? s.settings.pieceSetDefault
                  : set[0].toUpperCase() + set.slice(1)}
              </button>
            )
          })}
        </div>
        <p className={HINT_CLASS}>{s.settings.pieceSetCredit}</p>
      </div>
      <Toggle
        label={s.settings.showCoordinates}
        checked={settings.showCoordinates}
        onChange={() => settings.setShowCoordinates(!settings.showCoordinates)}
      />
      <SettingRow label={s.settings.moveNotation}>
        <Segmented
          options={MOVE_NOTATIONS}
          value={settings.moveNotation}
          onChange={settings.setMoveNotation}
          label={(notation) => s.settings.moveNotations[notation]}
        />
      </SettingRow>
    </>
  )
}

/** A static board showing the appearance settings, with an eval bar and engine arrow unless
 *  "Hide engine hints" is on. */
export function BoardPreview() {
  const s = getStrings()
  const settings = useSettings()
  return (
    <div className="flex w-full max-w-sm min-w-0 flex-col gap-2">
      <SectionLabel>{s.settings.preview}</SectionLabel>
      <div className="flex items-stretch gap-2">
        {!settings.hideEngineHints && (
          <EvalBar
            evaluation={PREVIEW_EVAL}
            boardOrientation="white"
            className={settings.showCoordinates ? 'mb-5 sm:mb-7' : ''}
          />
        )}
        <BoardCoordinates show={settings.showCoordinates} className="w-full min-w-0">
          <div className="w-full overflow-hidden rounded">
            <Chessboard
              options={{
                id: 'settings-preview',
                position: PREVIEW_FEN,
                allowDragging: false,
                showNotation: false,
                boardStyle: STATIC_BOARD_STYLE,
                darkSquareStyle: { backgroundColor: settings.dark },
                lightSquareStyle: { backgroundColor: settings.light },
                pieces: settings.pieces,
                arrows: settings.hideEngineHints
                  ? []
                  : [{ startSquare: 'f3', endSquare: 'g5', color: REVEAL_ARROW_COLOR }],
              }}
            />
          </div>
        </BoardCoordinates>
      </div>
      <div className="flex text-sm">
        <MoveSequence fen={START_FEN} moves={PREVIEW_MOVES} />
      </div>
    </div>
  )
}

/**
 * Label and optional hint on the left, the control on the right (stacked when narrow).
 * `stacked` always puts the control below, full width: for long labels or wide controls.
 */
export function SettingRow({
  label,
  hint,
  stacked = false,
  children,
}: {
  label: string
  hint?: string
  stacked?: boolean
  children: React.ReactNode
}) {
  return (
    <div
      className={
        stacked ? ROW_CLASS : `${ROW_CLASS} sm:flex-row sm:items-center sm:justify-between sm:gap-6`
      }
    >
      <div className="flex flex-col gap-0.5">
        <span>{label}</span>
        {hint && <p className={HINT_CLASS}>{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <label className={`flex items-center justify-between gap-6 ${ROW_PAD}`}>
      <span className="flex flex-col gap-0.5">
        {label}
        {hint && <span className={HINT_CLASS}>{hint}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} />
    </label>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  title,
}: {
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  label: (option: T) => string
  title?: (option: T) => string
}) {
  return (
    <div className="flex overflow-hidden rounded-md border border-zinc-300 dark:border-zinc-700">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={value === option}
          title={title?.(option)}
          className={`flex-1 px-3 py-1 whitespace-nowrap ${
            value === option ? 'bg-accent text-white' : 'hover:bg-zinc-200 dark:hover:bg-zinc-800'
          }`}
        >
          {label(option)}
        </button>
      ))}
    </div>
  )
}
