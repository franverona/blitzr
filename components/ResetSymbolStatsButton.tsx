'use client'

import { resetSymbolStats } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { ConfirmResetButton } from './ConfirmResetButton'

export function ResetSymbolStatsButton() {
  const s = getStrings().settings
  return (
    <ConfirmResetButton
      label={s.resetSymbols}
      confirmLabel={s.resetSymbolsConfirmButton}
      action={resetSymbolStats}
      doneMessage={s.resetSymbolsDone}
      failedMessage={s.resetSymbolsFailed}
      toastId="reset-symbol-stats"
    />
  )
}
