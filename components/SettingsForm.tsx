'use client'

import { useState } from 'react'
import type { AccountSettingsRow } from '@/lib/accounts'
import { AccountSettings } from './AccountSettings'
import {
  AppearanceControls,
  BoardPreview,
  HINT_CLASS,
  ROW_CLASS,
  Segmented,
  SettingRow,
  Toggle,
} from './AppearanceSettings'
import { BackupButton } from './BackupButton'
import { RemoveManualGamesButton } from './RemoveManualGamesButton'
import { ResetPuzzleProgressButton } from './ResetPuzzleProgressButton'
import { ResetSymbolStatsButton } from './ResetSymbolStatsButton'
import { ResetVisionStatsButton } from './ResetVisionStatsButton'
import { SESSION_SIZES, type SessionSize } from '@/lib/drill'
import { getStrings } from '@/lib/i18n/strings'
import { ANALYSIS_STRENGTHS, type AnalysisStrength } from '@/lib/stockfish/analyze'
import { PLAY_SPEEDS, type PlaySpeed, TRAINING_ORIENTATIONS } from '@/lib/theme'
import { playMoveSound, useSettings } from './SettingsProvider'
import { Card } from './Card'
import { SidebarSettings } from './SidebarSettings'
import { Tabs } from './Tabs'

const SECTIONS = [
  'accounts',
  'appearance',
  'playback',
  'analysis',
  'training',
  'sidebar',
  'data',
] as const
type Section = (typeof SECTIONS)[number]

export function SettingsForm({
  initialSection,
  accounts,
  solvedPuzzles,
  visionRuns,
  symbolRuns,
}: {
  initialSection?: string
  accounts: AccountSettingsRow[]
  solvedPuzzles: number
  visionRuns: number
  symbolRuns: number
}) {
  const s = getStrings()
  const settings = useSettings()
  const [section, setSection] = useState<Section>(
    SECTIONS.find((id) => id === initialSection) ?? 'accounts',
  )

  function selectSection(id: Section) {
    setSection(id)
    // Next syncs replaceState with its router, so this doesn't re-render the server page.
    window.history.replaceState(null, '', `?tab=${id}`)
  }
  const showPreview = section === 'appearance' || section === 'analysis'

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <Tabs
        tabs={SECTIONS.map((id) => ({ id, label: s.settings.sections[id] }))}
        selected={section}
        onSelect={selectSection}
        label={s.settings.sectionsLabel}
        orientation="vertical"
        panelClassName="flex min-w-0 flex-1 flex-col gap-6 xl:flex-row xl:items-start"
      >
        <Card title={s.settings.sections[section]} className="w-full max-w-lg xl:shrink-0">
          <div className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
            {section === 'accounts' && (
              <AccountSettings rows={accounts} onShowData={() => selectSection('data')} />
            )}

            {section === 'appearance' && <AppearanceControls />}

            {section === 'playback' && (
              <>
                <Toggle
                  label={s.settings.moveSounds}
                  hint={s.settings.moveSoundsCredit}
                  checked={settings.moveSounds}
                  onChange={() => {
                    // Nothing moves here, so play a sample sound.
                    if (!settings.moveSounds) playMoveSound('move-self')
                    settings.setMoveSounds(!settings.moveSounds)
                  }}
                />
                <SettingRow label={s.settings.playSpeed}>
                  <Segmented
                    options={Object.keys(PLAY_SPEEDS) as PlaySpeed[]}
                    value={settings.playSpeed}
                    onChange={settings.setPlaySpeed}
                    label={(speed) => s.settings.playSpeeds[speed]}
                    title={(speed) => s.settings.playSpeedTitle(PLAY_SPEEDS[speed])}
                  />
                </SettingRow>
              </>
            )}

            {section === 'analysis' && (
              <>
                <SettingRow
                  label={s.settings.analysisStrength}
                  hint={s.settings.analysisStrengthHint}
                  stacked
                >
                  <Segmented
                    options={Object.keys(ANALYSIS_STRENGTHS) as AnalysisStrength[]}
                    value={settings.analysisStrength}
                    onChange={settings.setAnalysisStrength}
                    label={(strength) => s.settings.analysisStrengths[strength]}
                    title={(strength) => `${ANALYSIS_STRENGTHS[strength]}ms`}
                  />
                </SettingRow>
                <Toggle
                  label={s.settings.hideEngineHints}
                  hint={s.settings.hideEngineHintsHint}
                  checked={settings.hideEngineHints}
                  onChange={() => settings.setHideEngineHints(!settings.hideEngineHints)}
                />
              </>
            )}

            {section === 'training' && (
              <>
                <SettingRow label={s.settings.trainingOrientation} stacked>
                  <Segmented
                    options={TRAINING_ORIENTATIONS}
                    value={settings.trainingOrientation}
                    onChange={settings.setTrainingOrientation}
                    label={(orientation) => s.settings.trainingOrientations[orientation]}
                  />
                </SettingRow>
                <SettingRow
                  label={s.settings.drillSessionSize}
                  hint={s.settings.drillSessionSizeHint}
                >
                  <Segmented
                    options={SESSION_SIZES.map(String)}
                    value={String(settings.drillSessionSize)}
                    onChange={(size) => settings.setDrillSessionSize(Number(size) as SessionSize)}
                    label={(size) => size}
                  />
                </SettingRow>
                <Toggle
                  label={s.settings.autoAdvancePuzzles}
                  checked={settings.autoAdvancePuzzles}
                  onChange={() => settings.setAutoAdvancePuzzles(!settings.autoAdvancePuzzles)}
                />
              </>
            )}

            {section === 'sidebar' && (
              <div className={ROW_CLASS}>
                <p className={HINT_CLASS}>{s.settings.sidebarHint}</p>
                <SidebarSettings />
              </div>
            )}

            {section === 'data' && (
              <>
                <div className={ROW_CLASS}>
                  <BackupButton />
                  <p className={HINT_CLASS}>{s.settings.backupHint}</p>
                  <p className={HINT_CLASS}>{s.settings.backupRestoreHint}</p>
                </div>
                <div className={ROW_CLASS}>
                  <RemoveManualGamesButton />
                  <p className={HINT_CLASS}>{s.settings.removeManual.hint}</p>
                </div>
                <div className={ROW_CLASS}>
                  <ResetPuzzleProgressButton />
                  <p className={HINT_CLASS}>
                    {s.settings.resetPuzzlesHint} {s.settings.resetPuzzlesSolved(solvedPuzzles)}.
                  </p>
                </div>
                <div className={ROW_CLASS}>
                  <ResetVisionStatsButton />
                  <p className={HINT_CLASS}>
                    {s.settings.resetVisionHint} {s.settings.resetVisionRuns(visionRuns)}.
                  </p>
                </div>
                <div className={ROW_CLASS}>
                  <ResetSymbolStatsButton />
                  <p className={HINT_CLASS}>
                    {s.settings.resetSymbolsHint} {s.settings.resetVisionRuns(symbolRuns)}.
                  </p>
                </div>
              </>
            )}
          </div>
        </Card>

        {showPreview && <BoardPreview />}
      </Tabs>
    </div>
  )
}
