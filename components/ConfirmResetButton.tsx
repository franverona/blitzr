'use client'

import { useRef, useState, useTransition } from 'react'
import { toast } from 'react-hot-toast'
import { getStrings } from '@/lib/i18n/strings'
import { Dialog } from './Dialog'
import { ErrorText } from './ErrorText'
import { buttonClass } from './styles'

/** A danger button that asks before running `action`, then toasts `doneMessage`. */
export function ConfirmResetButton({
  label,
  confirmLabel,
  action,
  doneMessage,
  failedMessage,
  toastId,
}: {
  label: string
  /** Defaults to "Reset". */
  confirmLabel?: string
  action: () => Promise<{ ok: true } | { ok: false; error: string }>
  doneMessage: string
  failedMessage: string
  toastId: string
}) {
  const s = getStrings()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function open() {
    setError(null)
    dialogRef.current?.showModal()
  }

  function handleConfirm() {
    setError(null)
    startTransition(async () => {
      const result = await action().catch(() => null)
      if (!result?.ok) {
        setError(result?.error ?? failedMessage)
        return
      }
      dialogRef.current?.close()
      toast(doneMessage, { id: toastId })
    })
  }

  return (
    <>
      <button onClick={open} className={`self-start ${buttonClass({ variant: 'danger' })}`}>
        {label}
      </button>
      <Dialog ref={dialogRef} title={label}>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{s.settings.resetPuzzlesConfirm}</p>
        {error && <ErrorText className="text-xs">{error}</ErrorText>}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className={buttonClass()}
          >
            {s.settings.resetPuzzlesCancel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isPending}
            className={buttonClass({ variant: 'danger' })}
          >
            {confirmLabel ?? s.settings.resetPuzzlesConfirmButton}
          </button>
        </div>
      </Dialog>
    </>
  )
}
