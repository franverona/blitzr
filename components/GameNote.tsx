'use client'

import { useState, useTransition } from 'react'
import { setGameNote } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { ErrorText } from './ErrorText'
import { buttonClass, INPUT_CLASS } from './styles'

const TOGGLE_CLASS =
  'w-fit text-xs text-zinc-600 underline-offset-2 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-100'

/** The game's note, edited in place; the action's revalidation brings the saved text back. */
export function GameNote({
  gameId,
  note,
  maxLength,
}: {
  gameId: string
  note: string | undefined
  maxLength: number
}) {
  const s = getStrings()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function open() {
    setDraft(note ?? '')
    setError(null)
    setEditing(true)
  }

  function save() {
    startTransition(async () => {
      try {
        const result = await setGameNote(gameId, draft)
        if (result.ok) setEditing(false)
        else setError(result.error)
      } catch {
        setError(s.gamePage.noteSaveFailed)
      }
    })
  }

  if (!editing) {
    if (!note) {
      return (
        <button type="button" onClick={open} className={TOGGLE_CLASS}>
          + {s.gamePage.addNote}
        </button>
      )
    }
    return (
      <div className="flex flex-col gap-1">
        <p className="max-h-24 overflow-y-auto rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm whitespace-pre-wrap text-zinc-800 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:shadow-none">
          <span className="sr-only">{s.gamePage.note}: </span>
          {note}
        </p>
        <button type="button" onClick={open} className={TOGGLE_CLASS}>
          {s.gamePage.editNote}
        </button>
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setEditing(false)
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save()
        }}
        aria-label={s.gamePage.note}
        placeholder={s.gamePage.notePlaceholder}
        maxLength={maxLength}
        rows={3}
        autoFocus
        className={`resize-y text-zinc-900 placeholder:text-zinc-500 dark:text-zinc-100 dark:placeholder:text-zinc-500 ${INPUT_CLASS}`}
      />
      {error && <ErrorText className="text-xs">{error}</ErrorText>}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => setEditing(false)}
          className={buttonClass({ size: 'xs' })}
        >
          {s.gamePage.cancelNote}
        </button>
        <button
          type="submit"
          disabled={isPending}
          className={buttonClass({ variant: 'primary', size: 'xs' })}
        >
          {s.gamePage.saveNote}
        </button>
      </div>
    </form>
  )
}
