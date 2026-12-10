'use client'

import { resetPuzzleProgress } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { ConfirmResetButton } from './ConfirmResetButton'

export function ResetPuzzleProgressButton() {
  const s = getStrings().settings
  return (
    <ConfirmResetButton
      label={s.resetPuzzles}
      action={resetPuzzleProgress}
      doneMessage={s.resetPuzzlesDone}
      failedMessage={s.resetPuzzlesFailed}
      toastId="reset-puzzle-progress"
    />
  )
}
