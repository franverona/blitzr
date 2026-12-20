'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState, useTransition } from 'react'
import { toast } from 'react-hot-toast'
import { previewManualGamesRemoval, removeManualGames } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import type { GameDataCounts, GameSite } from '@/lib/types'
import { confirmTyped, DeletesList, TypeToConfirm } from './AccountChangeDialog'
import { Dialog } from './Dialog'
import { ErrorText } from './ErrorText'
import { Select } from './Select'
import { Spinner } from './Spinner'
import { buttonClass, INPUT_CLASS } from './styles'

const SITE_CHOICES = ['both', 'chesscom', 'lichess'] as const
type SiteChoice = (typeof SITE_CHOICES)[number]

const TOAST_ID = 'remove-manual-games'

/** Settings → Data: deletes pasted games (and the PGN inbox's) of one site or both, after a backup. */
export function RemoveManualGamesButton() {
  const s = getStrings()
  const r = s.settings.removeManual
  const router = useRouter()
  const selectId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [choice, setChoice] = useState<SiteChoice>('both')
  const [counts, setCounts] = useState<GameDataCounts | null>(null)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const sites: GameSite[] = choice === 'both' ? ['chesscom', 'lichess'] : [choice]

  function open() {
    setCounts(null)
    setTyped('')
    setError(null)
    dialogRef.current?.showModal()
    startTransition(async () => {
      const result = await previewManualGamesRemoval(sites).catch(() => null)
      if (!result?.ok) {
        setError(result?.error ?? r.failed)
        return
      }
      setCounts(result.deletes)
    })
  }

  function confirm() {
    if (!counts || counts.games === 0 || !confirmTyped(r.confirmWord, typed)) return
    setError(null)
    startTransition(async () => {
      const result = await removeManualGames(sites).catch(() => null)
      if (!result?.ok) {
        setError(result?.error ?? r.failed)
        return
      }
      dialogRef.current?.close()
      router.refresh()
      toast(r.done(counts.games), { id: TOAST_ID })
    })
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={selectId} className="sr-only">
          {r.sitesLabel}
        </label>
        <Select
          id={selectId}
          value={choice}
          onChange={(e) => setChoice(e.target.value as SiteChoice)}
          className={INPUT_CLASS}
        >
          {SITE_CHOICES.map((c) => (
            <option key={c} value={c}>
              {r.sites[c]}
            </option>
          ))}
        </Select>
        <button type="button" onClick={open} className={buttonClass({ variant: 'danger' })}>
          {r.button}
        </button>
      </div>
      <Dialog
        ref={dialogRef}
        title={`${r.button}: ${r.sites[choice]}`}
        className="w-auto max-w-md"
        onSubmit={(e) => {
          e.preventDefault()
          confirm()
        }}
      >
        {!counts && !error && <Spinner />}
        {counts && counts.games === 0 && (
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{r.nothing}</p>
        )}
        {counts && counts.games > 0 && (
          <>
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              {s.settings.accounts.deletesIntro}
            </p>
            <DeletesList counts={counts} />
            <TypeToConfirm word={r.confirmWord} value={typed} onChange={setTyped} />
          </>
        )}
        {error && <ErrorText>{error}</ErrorText>}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className={buttonClass()}
          >
            {s.settings.accounts.cancel}
          </button>
          <button
            type="submit"
            disabled={
              isPending || !counts || counts.games === 0 || !confirmTyped(r.confirmWord, typed)
            }
            className={buttonClass({ variant: 'danger' })}
          >
            {r.confirm}
          </button>
        </div>
      </Dialog>
    </>
  )
}
