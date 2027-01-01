'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { toast } from 'react-hot-toast'
import { addManualGame, importPgnBatch } from '@/app/actions'
import { splitPgnGames, type ManualGameSide } from '@/lib/manualGame'
import { getStrings } from '@/lib/i18n/strings'
import { PGN_BATCH_MAX_GAMES, PGN_MAX_LENGTH } from '@/lib/validate'
import { Dialog } from './Dialog'
import { ErrorText } from './ErrorText'
import { CirclePlusIcon } from './NavIcons'
import { Select } from './Select'
import { startRouteProgress } from './RouteProgressBar'
import { buttonClass } from './styles'

const TOAST_ID = 'pgn-file-import'

// Errors show inline so they sit next to the pasted text.
export function AddPgnButton() {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [pgn, setPgn] = useState('')
  const [side, setSide] = useState<ManualGameSide>('auto')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  // Not a transition: its progress has to render while the batches run.
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const router = useRouter()
  const s = getStrings()
  const busy = isPending || progress !== null

  // The draft survives closing (a stray backdrop click); it's cleared once a game is added.
  function open() {
    setError(null)
    dialogRef.current?.showModal()
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        const result = await addManualGame(pgn, side)
        if (!result.ok) {
          setError(result.error || s.addPgn.genericError)
          return
        }
        setPgn('')
        setSide('auto')
        dialogRef.current?.close()
        startRouteProgress()
        router.push(`/games/${result.gameId}`)
      } catch {
        // Unexpected error; its message is redacted in production.
        setError(s.addPgn.genericError)
      }
    })
  }

  // Batches, so each Server Action call stays well under its body limit (`isValidPgnBatch()`).
  async function importFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    setError(null)
    let pgns: string[]
    try {
      pgns = splitPgnGames(await file.text())
    } catch {
      setError(s.addPgn.fileUnreadable)
      return
    } finally {
      // So picking the same file again still fires `change`.
      input.value = ''
    }
    if (pgns.length === 0) {
      setError(s.addPgn.fileEmpty)
      return
    }
    let added = 0
    let duplicates = 0
    let failed = 0
    let firstError: string | undefined
    for (let i = 0; i < pgns.length; i += PGN_BATCH_MAX_GAMES) {
      setProgress({ done: i, total: pgns.length })
      const chunk = pgns.slice(i, i + PGN_BATCH_MAX_GAMES)
      // An oversized game would fail its whole batch, so it fails alone here.
      const batch = chunk.filter((pgn) => pgn.length <= PGN_MAX_LENGTH)
      failed += chunk.length - batch.length
      if (batch.length === 0) continue
      try {
        const result = await importPgnBatch(batch)
        if (result.ok) {
          added += result.imported
          duplicates += result.duplicates
          failed += result.failed
          firstError ??= result.error
        } else {
          failed += batch.length
          firstError ??= result.error
        }
      } catch {
        failed += batch.length
        firstError ??= s.addPgn.genericError
      }
    }
    setProgress(null)
    const summary = s.addPgn.fileResult(pgns.length, added, duplicates, failed)
    if (failed) toast.error(firstError ? `${summary}. ${firstError}` : summary, { id: TOAST_ID })
    else toast.success(summary, { id: TOAST_ID })
    dialogRef.current?.close()
    if (added) router.refresh()
  }

  return (
    <>
      <button
        onClick={open}
        title={s.addPgn.button}
        className={`flex items-center gap-1.5 ${buttonClass({ size: 'sm' })}`}
      >
        <CirclePlusIcon className="size-4 shrink-0" />
        <span className="sr-only sm:not-sr-only">{s.addPgn.button}</span>
      </button>
      <Dialog
        ref={dialogRef}
        title={s.addPgn.title}
        className="w-auto max-w-lg"
        onSubmit={handleSubmit}
      >
        <textarea
          value={pgn}
          onChange={(e) => setPgn(e.target.value)}
          placeholder={s.addPgn.placeholder}
          rows={10}
          required
          className="w-full rounded-md border border-zinc-300 bg-white p-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-600 pointer-coarse:text-base"
        />
        <label className="flex flex-wrap items-center gap-2 text-sm">
          {s.addPgn.sideLabel}
          <Select
            value={side}
            onChange={(e) => setSide(e.target.value as ManualGameSide)}
            className="rounded-md border border-zinc-300 bg-white py-1 pl-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            {(['auto', 'white', 'black', 'notMine'] as const).map((value) => (
              <option key={value} value={value}>
                {s.addPgn.sides[value]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {s.addPgn.orFile}
          <input
            type="file"
            accept=".pgn,application/x-chess-pgn,text/plain"
            aria-label={s.addPgn.fileLabel}
            disabled={busy}
            onChange={(e) => void importFile(e.currentTarget)}
            className="text-sm text-zinc-700 file:mr-2 file:rounded-md file:border file:border-zinc-300 file:bg-white file:px-2 file:py-1 file:text-sm file:text-zinc-900 dark:text-zinc-300 dark:file:border-zinc-700 dark:file:bg-zinc-900 dark:file:text-zinc-100"
          />
        </label>
        {error && <ErrorText>{error}</ErrorText>}
        <button
          type="submit"
          disabled={busy}
          className={`self-end ${buttonClass({ variant: 'primary' })}`}
        >
          {progress
            ? s.addPgn.importing(progress.done, progress.total)
            : isPending
              ? s.addPgn.adding
              : s.addPgn.submit}
        </button>
      </Dialog>
    </>
  )
}
