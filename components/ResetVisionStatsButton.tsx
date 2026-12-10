'use client'

import { resetVisionStats } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { ConfirmResetButton } from './ConfirmResetButton'

export function ResetVisionStatsButton() {
  const s = getStrings().settings
  return (
    <ConfirmResetButton
      label={s.resetVision}
      confirmLabel={s.resetVisionConfirmButton}
      action={resetVisionStats}
      doneMessage={s.resetVisionDone}
      failedMessage={s.resetVisionFailed}
      toastId="reset-vision-stats"
    />
  )
}
