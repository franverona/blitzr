'use client'

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PieceRenderObject } from 'react-chessboard'
import { toast } from 'react-hot-toast'
import { saveSetting } from '@/app/actions'
import type { SessionSize } from '@/lib/drill'
import { getStrings } from '@/lib/i18n/strings'
import { MOVE_SOUNDS, type MoveSound, moveSoundFor } from '@/lib/moveSound'
import type { SettingKey, Settings } from '@/lib/settings'
import { changeSetting, receiveSettings } from '@/lib/settingsSync'
import { type SidebarItem, serializeSidebarLayout } from '@/lib/sidebar'
import type { AnalysisStrength } from '@/lib/stockfish/analyze'
import {
  type BoardColorPreset,
  getBoardColorPreset,
  type MoveNotation,
  type PieceSet,
  type PlaySpeed,
  THEME_BACKGROUND,
  type TrainingOrientation,
} from '@/lib/theme'
import { piecesFor } from './pieceSets'

interface SettingsContextValue extends Omit<Settings, 'boardColor' | 'sidebar'> {
  setTheme: (theme: Settings['theme']) => void
  presetId: BoardColorPreset['id']
  dark: string
  light: string
  hint: string
  setBoardColorPreset: (id: BoardColorPreset['id']) => void
  setPieceSet: (set: PieceSet) => void
  /** For react-chessboard's `pieces` option; `undefined` is its built-in set. */
  pieces: PieceRenderObject | undefined
  setAnalysisStrength: (strength: AnalysisStrength) => void
  setHideEngineHints: (hide: boolean) => void
  setShowCoordinates: (show: boolean) => void
  setMoveSounds: (on: boolean) => void
  setMoveNotation: (notation: MoveNotation) => void
  setTrainingOrientation: (orientation: TrainingOrientation) => void
  setPlaySpeed: (speed: PlaySpeed) => void
  setDrillSessionSize: (size: SessionSize) => void
  setDrillAutoAdvance: (on: boolean) => void
  setAutoAdvancePuzzles: (on: boolean) => void
  sidebarLayout: SidebarItem[]
  setSidebarLayout: (layout: SidebarItem[]) => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('Must be used within <SettingsProvider>')
  return ctx
}

async function save(key: SettingKey, value: string) {
  const error = await saveSetting(key, value).then(
    (result) => (result.ok ? null : result.error),
    () => getStrings().settings.saveFailed,
  )
  if (error) toast.error(error, { id: 'save-setting' })
}

// Seeded from the database server-side in app/(app)/layout.tsx, so board colors
// (inline-style props on react-chessboard) are right on first paint.
export function SettingsProvider({
  initialSettings,
  children,
}: {
  initialSettings: Settings
  children: React.ReactNode
}) {
  const [synced, setSynced] = useState({ settings: initialSettings, replaced: {} })
  // Every revalidation passes a new object, maybe with another device's changes.
  const [received, setReceived] = useState(initialSettings)
  if (received !== initialSettings) {
    setReceived(initialSettings)
    setSynced(receiveSettings(synced, initialSettings))
  }
  const { settings } = synced
  const { boardColor, sidebar, ...shared } = settings
  const { moveSounds, theme } = settings
  useEffect(() => {
    if (moveSounds) preloadMoveSounds()
  }, [moveSounds])
  const preset = getBoardColorPreset(boardColor)

  // app/layout.tsx sets both for the first paint. On every render, as a revalidation can make React
  // write the server's values to <html> again.
  useLayoutEffect(() => {
    const html = document.documentElement
    html.classList.toggle('dark', theme === 'dark')
    html.style.setProperty('--color-accent', preset.dark)
  })

  function update<K extends SettingKey>(key: K, value: Settings[K], stored: string) {
    setSynced((prev) => changeSetting(prev, key, value))
    void save(key, stored)
  }
  const flag = (on: boolean) => (on ? '1' : '0')

  return (
    <SettingsContext.Provider
      value={{
        ...shared,
        setTheme: (next) => update('theme', next, next),
        presetId: preset.id,
        dark: preset.dark,
        light: preset.light,
        hint: preset.hint,
        setBoardColorPreset: (id) => update('boardColor', id, id),
        setPieceSet: (set) => update('pieceSet', set, set),
        pieces: piecesFor(settings.pieceSet),
        setAnalysisStrength: (strength) => update('analysisStrength', strength, strength),
        setHideEngineHints: (hide) => update('hideEngineHints', hide, flag(hide)),
        setShowCoordinates: (show) => update('showCoordinates', show, flag(show)),
        setMoveSounds: (on) => update('moveSounds', on, flag(on)),
        setMoveNotation: (notation) => update('moveNotation', notation, notation),
        setTrainingOrientation: (side) => update('trainingOrientation', side, side),
        setPlaySpeed: (speed) => update('playSpeed', speed, speed),
        // Read server-side by getDrillDeck(); applies from the next /drill load.
        setDrillSessionSize: (size) => update('drillSessionSize', size, String(size)),
        setDrillAutoAdvance: (on) => update('drillAutoAdvance', on, flag(on)),
        setAutoAdvancePuzzles: (on) => update('autoAdvancePuzzles', on, flag(on)),
        sidebarLayout: sidebar,
        setSidebarLayout: (layout) => update('sidebar', layout, serializeSidebarLayout(layout)),
      }}
    >
      <meta name="theme-color" content={THEME_BACKGROUND[theme]} />
      {children}
    </SettingsContext.Provider>
  )
}

// ponytail: hotlinked from chess.com's CDN rather than redistributed. Needs
// internet; swap in local files under public/sounds/ if they move. A fresh
// Audio per move lets rapid moves overlap.
const SOUND_BASE_URL = 'https://images.chesscomfiles.com/chess-themes/sounds/_MP3_/default'

const SOUND_VOLUME = 0.6

// Decoded once and played from memory: a streamed <audio> often clips its first play.
let audioContext: AudioContext | null = null
const soundBuffers = new Map<MoveSound, AudioBuffer>()
const soundsLoading = new Set<MoveSound>()

/** Loads each sound not loaded or loading; one that failed is tried again on the next call. */
function preloadMoveSounds() {
  if (typeof AudioContext === 'undefined') return
  audioContext ??= new AudioContext()
  const ctx = audioContext
  for (const sound of MOVE_SOUNDS) {
    if (soundBuffers.has(sound) || soundsLoading.has(sound)) continue
    soundsLoading.add(sound)
    fetch(`${SOUND_BASE_URL}/${sound}.mp3`)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(res.status)))
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => soundBuffers.set(sound, buffer))
      .catch(() => {})
      .finally(() => soundsLoading.delete(sound))
  }
}

export function playMoveSound(sound: MoveSound) {
  const buffer = soundBuffers.get(sound)
  if (audioContext && buffer) {
    // Starts suspended until a user gesture; resume() is a no-op once running.
    void audioContext.resume().catch(() => {})
    const gain = audioContext.createGain()
    gain.gain.value = SOUND_VOLUME
    gain.connect(audioContext.destination)
    const source = audioContext.createBufferSource()
    source.buffer = buffer
    source.connect(gain)
    source.start()
    return
  }
  preloadMoveSounds()
  const audio = new Audio(`${SOUND_BASE_URL}/${sound}.mp3`)
  audio.volume = SOUND_VOLUME
  // Autoplay may be blocked before the first user gesture.
  audio.play().catch(() => {})
}

/** Plays a sound when `fen` changes (not on mount); a multi-ply jump plays one. */
export function useMoveSound(fen: string) {
  const { moveSounds } = useSettings()
  const prevFenRef = useRef(fen)
  useEffect(() => {
    const prevFen = prevFenRef.current
    prevFenRef.current = fen
    if (!moveSounds || !fen || !prevFen || prevFen === fen) return
    playMoveSound(moveSoundFor(prevFen, fen))
  }, [fen, moveSounds])
}
