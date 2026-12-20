'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { PieceRenderObject } from 'react-chessboard'
import {
  ANALYSIS_STRENGTHS,
  type AnalysisStrength,
  DEFAULT_ANALYSIS_STRENGTH,
} from '@/lib/stockfish/analyze'
import { MOVE_SOUNDS, type MoveSound, moveSoundFor } from '@/lib/moveSound'
import { piecesFor } from './pieceSets'
import type { SessionSize } from '@/lib/drill'
import { type SidebarItem, serializeSidebarLayout } from '@/lib/sidebar'
import {
  getBoardColorPreset,
  type MoveNotation,
  type PieceSet,
  type PlaySpeed,
  type TrainingOrientation,
} from '@/lib/theme'

// Duplicated in app/layout.tsx and app/(app)/layout.tsx on purpose: a constant exported from a
// 'use client' module reads as undefined in a Server Component.
const THEME_COOKIE = 'blitzr-theme'
const BOARD_COLOR_COOKIE = 'blitzr-board-color'
const ANALYSIS_STRENGTH_COOKIE = 'blitzr-analysis-strength'
const HIDE_ENGINE_HINTS_COOKIE = 'blitzr-hide-engine-hints'
const SHOW_COORDINATES_COOKIE = 'blitzr-show-coordinates'
const MOVE_SOUNDS_COOKIE = 'blitzr-move-sounds'
const MOVE_NOTATION_COOKIE = 'blitzr-move-notation'
const TRAINING_ORIENTATION_COOKIE = 'blitzr-training-orientation'
const PLAY_SPEED_COOKIE = 'blitzr-play-speed'
const DRILL_SESSION_SIZE_COOKIE = 'blitzr-drill-session-size'
const PIECE_SET_COOKIE = 'blitzr-piece-set'
const AUTO_ADVANCE_PUZZLES_COOKIE = 'blitzr-auto-advance-puzzles'
const SIDEBAR_COOKIE = 'blitzr-sidebar'

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`
}

interface SettingsContextValue {
  theme: 'light' | 'dark'
  setTheme: (theme: 'light' | 'dark') => void
  presetId: string
  dark: string
  light: string
  hint: string
  setBoardColorPreset: (id: string) => void
  pieceSet: PieceSet
  setPieceSet: (set: PieceSet) => void
  /** For react-chessboard's `pieces` option; `undefined` is its built-in set. */
  pieces: PieceRenderObject | undefined
  analysisStrength: AnalysisStrength
  setAnalysisStrength: (strength: AnalysisStrength) => void
  /** Spoiler-free review: hides the eval bar and engine best-move arrows. */
  hideEngineHints: boolean
  setHideEngineHints: (hide: boolean) => void
  showCoordinates: boolean
  setShowCoordinates: (show: boolean) => void
  moveSounds: boolean
  setMoveSounds: (on: boolean) => void
  moveNotation: MoveNotation
  setMoveNotation: (notation: MoveNotation) => void
  trainingOrientation: TrainingOrientation
  setTrainingOrientation: (orientation: TrainingOrientation) => void
  playSpeed: PlaySpeed
  setPlaySpeed: (speed: PlaySpeed) => void
  drillSessionSize: SessionSize
  setDrillSessionSize: (size: SessionSize) => void
  autoAdvancePuzzles: boolean
  setAutoAdvancePuzzles: (on: boolean) => void
  /** Nav sections in sidebar order; hidden ones show under "More". */
  sidebarLayout: SidebarItem[]
  setSidebarLayout: (layout: SidebarItem[]) => void
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('Must be used within <SettingsProvider>')
  return ctx
}

// Seeded from cookies read server-side in app/(app)/layout.tsx, so board colors
// (inline-style props on react-chessboard) are right on first paint.
export function SettingsProvider({
  initialTheme,
  initialPresetId,
  initialPieceSet,
  initialAnalysisStrength,
  initialHideEngineHints,
  initialShowCoordinates,
  initialMoveSounds,
  initialMoveNotation,
  initialTrainingOrientation,
  initialPlaySpeed,
  initialDrillSessionSize,
  initialAutoAdvancePuzzles,
  initialSidebarLayout,
  children,
}: {
  initialTheme: 'light' | 'dark'
  initialPresetId: string
  initialPieceSet: PieceSet
  initialAnalysisStrength: string | undefined
  initialHideEngineHints: boolean
  initialShowCoordinates: boolean
  initialMoveSounds: boolean
  initialMoveNotation: MoveNotation
  initialTrainingOrientation: TrainingOrientation
  initialPlaySpeed: PlaySpeed
  initialDrillSessionSize: SessionSize
  initialAutoAdvancePuzzles: boolean
  initialSidebarLayout: SidebarItem[]
  children: React.ReactNode
}) {
  const [theme, setThemeState] = useState(initialTheme)
  const [moveSounds, setMoveSoundsState] = useState(initialMoveSounds)
  useEffect(() => {
    if (moveSounds) preloadMoveSounds()
  }, [moveSounds])
  const [moveNotation, setMoveNotationState] = useState(initialMoveNotation)
  const [trainingOrientation, setTrainingOrientationState] = useState(initialTrainingOrientation)
  const [playSpeed, setPlaySpeedState] = useState(initialPlaySpeed)
  const [drillSessionSize, setDrillSessionSizeState] = useState(initialDrillSessionSize)
  const [autoAdvancePuzzles, setAutoAdvancePuzzlesState] = useState(initialAutoAdvancePuzzles)
  const [sidebarLayout, setSidebarLayoutState] = useState(initialSidebarLayout)
  const [showCoordinates, setShowCoordinatesState] = useState(initialShowCoordinates)
  const [hideEngineHints, setHideEngineHintsState] = useState(initialHideEngineHints)
  const [presetId, setPresetId] = useState(initialPresetId)
  const [pieceSet, setPieceSetState] = useState(initialPieceSet)
  const [analysisStrength, setAnalysisStrengthState] = useState<AnalysisStrength>(
    initialAnalysisStrength && Object.hasOwn(ANALYSIS_STRENGTHS, initialAnalysisStrength)
      ? (initialAnalysisStrength as AnalysisStrength)
      : DEFAULT_ANALYSIS_STRENGTH,
  )
  const preset = getBoardColorPreset(presetId)

  // The `dark` class lives on <html>, outside this provider.
  function setTheme(next: 'light' | 'dark') {
    setThemeState(next)
    document.documentElement.classList.toggle('dark', next === 'dark')
    setCookie(THEME_COOKIE, next)
  }

  function setBoardColorPreset(id: string) {
    setPresetId(id)
    setCookie(BOARD_COLOR_COOKIE, id)
    // --color-accent is used via Tailwind classes, so set it on <html> directly.
    document.documentElement.style.setProperty('--color-accent', getBoardColorPreset(id).dark)
  }

  function setPieceSet(set: PieceSet) {
    setPieceSetState(set)
    setCookie(PIECE_SET_COOKIE, set)
  }

  function setAnalysisStrength(strength: AnalysisStrength) {
    setAnalysisStrengthState(strength)
    setCookie(ANALYSIS_STRENGTH_COOKIE, strength)
  }

  function setHideEngineHints(hide: boolean) {
    setHideEngineHintsState(hide)
    setCookie(HIDE_ENGINE_HINTS_COOKIE, hide ? '1' : '0')
  }

  function setShowCoordinates(show: boolean) {
    setShowCoordinatesState(show)
    setCookie(SHOW_COORDINATES_COOKIE, show ? '1' : '0')
  }

  function setMoveSounds(on: boolean) {
    setMoveSoundsState(on)
    setCookie(MOVE_SOUNDS_COOKIE, on ? '1' : '0')
  }

  function setMoveNotation(notation: MoveNotation) {
    setMoveNotationState(notation)
    setCookie(MOVE_NOTATION_COOKIE, notation)
  }

  function setTrainingOrientation(orientation: TrainingOrientation) {
    setTrainingOrientationState(orientation)
    setCookie(TRAINING_ORIENTATION_COOKIE, orientation)
  }

  function setPlaySpeed(speed: PlaySpeed) {
    setPlaySpeedState(speed)
    setCookie(PLAY_SPEED_COOKIE, speed)
  }

  // Read server-side by getDrillDeck(); applies from the next /drill load.
  function setDrillSessionSize(size: SessionSize) {
    setDrillSessionSizeState(size)
    setCookie(DRILL_SESSION_SIZE_COOKIE, String(size))
  }

  function setAutoAdvancePuzzles(on: boolean) {
    setAutoAdvancePuzzlesState(on)
    setCookie(AUTO_ADVANCE_PUZZLES_COOKIE, on ? '1' : '0')
  }

  function setSidebarLayout(layout: SidebarItem[]) {
    setSidebarLayoutState(layout)
    setCookie(SIDEBAR_COOKIE, serializeSidebarLayout(layout))
  }

  return (
    <SettingsContext.Provider
      value={{
        theme,
        setTheme,
        presetId: preset.id,
        dark: preset.dark,
        light: preset.light,
        hint: preset.hint,
        setBoardColorPreset,
        pieceSet,
        setPieceSet,
        pieces: piecesFor(pieceSet),
        analysisStrength,
        setAnalysisStrength,
        hideEngineHints,
        setHideEngineHints,
        showCoordinates,
        setShowCoordinates,
        moveSounds,
        setMoveSounds,
        moveNotation,
        setMoveNotation,
        trainingOrientation,
        setTrainingOrientation,
        playSpeed,
        setPlaySpeed,
        drillSessionSize,
        setDrillSessionSize,
        autoAdvancePuzzles,
        setAutoAdvancePuzzles,
        sidebarLayout,
        setSidebarLayout,
      }}
    >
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
