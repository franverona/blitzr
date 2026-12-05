'use client'

import { useRef, useState, useTransition } from 'react'
import { toast } from 'react-hot-toast'
import { resetPuzzleProgress } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { Dialog } from './Dialog'
import { ErrorText } from './ErrorText'
import { buttonClass } from './styles'

const TOAST_ID = 'reset-puzzle-progress'

export function ResetPuzzleProgressButton() {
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
      const result = await resetPuzzleProgress().catch(() => null)
      if (!result?.ok) {
        setError(result?.error ?? s.settings.resetPuzzlesFailed)
        return
      }
      dialogRef.current?.close()
      toast(s.settings.resetPuzzlesDone, { id: TOAST_ID })
    })
  }

  return (
    <>
      <button onClick={open} className={`self-start ${buttonClass({ variant: 'danger' })}`}>
        {s.settings.resetPuzzles}
      </button>
      <Dialog ref={dialogRef} title={s.settings.resetPuzzles}>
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
            {s.settings.resetPuzzlesConfirmButton}
          </button>
        </div>
      </Dialog>
    </>
  )
}
