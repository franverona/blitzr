'use client'

import { useRef } from 'react'
import { getStrings } from '@/lib/i18n/strings'
import { Dialog, useCloseAtMd } from './Dialog'
import { IconButton } from './IconButton'

/** Phones: ⓘ opening the game's details (meta, note, actions) in a bottom sheet. */
export function GameInfoButton({
  title,
  hasNote,
  children,
}: {
  title: string
  /** Dots the button, so a note isn't forgotten behind it. */
  hasNote: boolean
  children: React.ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useCloseAtMd(dialogRef)
  const s = getStrings()
  const label = hasNote ? `${s.gamePage.info} · ${s.gamePage.hasNote}` : s.gamePage.info
  return (
    <>
      <IconButton
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-label={label}
        title={label}
        className="relative shrink-0 font-serif text-sm font-semibold italic md:hidden"
      >
        i
        {hasNote && <span className="bg-accent absolute -top-0.5 -right-0.5 size-2 rounded-full" />}
      </IconButton>
      <Dialog ref={dialogRef} title={title} placement="bottom" bodyClassName="gap-4 p-5">
        {children}
      </Dialog>
    </>
  )
}
