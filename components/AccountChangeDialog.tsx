'use client'

import { useEffect, useId, useRef, useState, useTransition, type Ref } from 'react'
import { applyAccountChange, previewAccountChange } from '@/app/actions'
import type { AccountChangePreview } from '@/lib/accounts'
import { getStrings } from '@/lib/i18n/strings'
import type { GameDataCounts, GameSite } from '@/lib/types'
import { Dialog } from './Dialog'
import { ErrorText } from './ErrorText'
import { Spinner } from './Spinner'
import { buttonClass, INPUT_CLASS, LINK_CLASS } from './styles'

const LOOKUP_DEBOUNCE_MS = 500
const HINT_CLASS = 'text-sm text-zinc-700 dark:text-zinc-300'

/** What deleting a set of games takes with it; only the kinds there are any of. */
export function DeletesList({ counts }: { counts: GameDataCounts }) {
  const d = getStrings().settings.accounts.deletes
  const keys = (Object.keys(d) as (keyof GameDataCounts)[]).filter((k) => counts[k] > 0)
  return (
    <ul className="list-disc pl-5 text-sm text-zinc-700 dark:text-zinc-300">
      {keys.map((k) => (
        <li key={k}>{d[k](counts[k])}</li>
      ))}
    </ul>
  )
}

/** Typing `word` (any casing) arms a destructive confirm. */
export function TypeToConfirm({
  word,
  value,
  onChange,
}: {
  word: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={HINT_CLASS}>
        {getStrings().settings.accounts.typeToConfirm(word)}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        className={INPUT_CLASS}
      />
    </div>
  )
}

export function confirmTyped(word: string, value: string): boolean {
  return value.trim().toLowerCase() === word.toLowerCase()
}

/**
 * Adds or changes a site's account (`mode` edit) or removes it. The name is checked as it's typed;
 * the server tells a rename (games kept) from another account (games deleted) and the dialog says
 * which before anything happens. Mount it with a fresh `key` per opening.
 */
export function AccountChangeDialog({
  ref,
  site,
  mode,
  hasAccount,
  busy,
  onDone,
  onShowData,
}: {
  ref: Ref<HTMLDialogElement>
  site: GameSite
  mode: 'edit' | 'remove'
  hasAccount: boolean
  /** A sync or bulk analysis is running: an in-flight month could land after the wipe. */
  busy: boolean
  onDone: (removed: boolean) => void
  onShowData: () => void
}) {
  const s = getStrings()
  const a = s.settings.accounts
  const siteName = s.common.site[site]
  const inputId = useId()
  const [name, setName] = useState('')
  const [preview, setPreview] = useState<AccountChangePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(mode === 'remove')
  const [answer, setAnswer] = useState<'same' | 'different'>('different')
  const [typed, setTyped] = useState('')
  const [isPending, startTransition] = useTransition()
  // Only the latest lookup's answer counts: an earlier, slower one mustn't overwrite it.
  const requestRef = useRef(0)

  useEffect(() => {
    const request = ++requestRef.current
    if (mode === 'edit' && !name.trim()) return
    const timer = setTimeout(
      async () => {
        const result = await previewAccountChange(site, mode === 'remove' ? null : name).catch(
          () => ({ ok: false as const, error: a.lookupFailed }),
        )
        if (request !== requestRef.current) return
        setChecking(false)
        setPreview(result.ok ? result.preview : null)
        setError(result.ok ? null : result.error)
      },
      mode === 'remove' ? 0 : LOOKUP_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [site, mode, name, a.lookupFailed])

  function changeName(value: string) {
    setName(value)
    setPreview(null)
    setError(null)
    setTyped('')
    setChecking(Boolean(value.trim()))
  }

  const kind = preview?.kind === 'unknown' ? answer : preview?.kind
  const deletes = kind === 'different' || kind === 'remove'
  const confirmWord = kind === 'remove' ? siteName : (preview?.username ?? '')
  const mustType = deletes && (preview?.deletes.games ?? 0) > 0
  const canConfirm =
    preview !== null && !busy && !isPending && (!mustType || confirmTyped(confirmWord, typed))

  function confirm() {
    if (!canConfirm || !preview) return
    setError(null)
    startTransition(async () => {
      const result = await applyAccountChange(
        site,
        mode === 'remove' ? null : name,
        preview.kind,
        answer === 'same',
      ).catch(() => ({ ok: false as const, error: a.failed }))
      if (!result.ok) {
        setError(result.error)
        return
      }
      onDone(mode === 'remove')
    })
  }

  const title =
    mode === 'remove'
      ? a.removeTitle(siteName)
      : hasAccount
        ? a.changeTitle(siteName)
        : a.addTitle(siteName)

  return (
    <Dialog
      ref={ref}
      title={title}
      className="w-auto max-w-md"
      onSubmit={(e) => {
        e.preventDefault()
        confirm()
      }}
    >
      {mode === 'edit' && (
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-sm font-medium">
            {a.username}
          </label>
          <input
            id={inputId}
            value={name}
            onChange={(e) => changeName(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={30}
            className={INPUT_CLASS}
          />
        </div>
      )}
      {checking && (
        <p className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <Spinner /> {a.checking}
        </p>
      )}
      {preview && (
        <div className="flex flex-col gap-3">
          {preview.kind === 'unknown' && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className={`${HINT_CLASS} mb-1.5`}>{a.kindUnknown(siteName)}</legend>
              {(['different', 'same'] as const).map((option) => (
                <label key={option} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="account-kind"
                    checked={answer === option}
                    onChange={() => {
                      setAnswer(option)
                      setTyped('')
                    }}
                  />
                  {option === 'same' ? a.answerSame : a.answerDifferent}
                </label>
              ))}
            </fieldset>
          )}
          <p className={HINT_CLASS}>
            {kind === 'add'
              ? a.kindAdd
              : kind === 'same'
                ? a.kindSame(siteName)
                : kind === 'different'
                  ? a.kindDifferent(siteName)
                  : a.kindRemove(siteName)}
          </p>
          {deletes &&
            (preview.deletes.games > 0 ? (
              <div className="flex flex-col gap-1">
                <p className={HINT_CLASS}>{a.deletesIntro}</p>
                <DeletesList counts={preview.deletes} />
              </div>
            ) : (
              <p className={HINT_CLASS}>{a.deletesNothing}</p>
            ))}
          {deletes && preview.manualGames > 0 && (
            <p className={HINT_CLASS}>
              {a.manualKept(preview.manualGames)}{' '}
              <button type="button" onClick={onShowData} className={LINK_CLASS}>
                {a.manualKeptLink}
              </button>
            </p>
          )}
          {mustType && <TypeToConfirm word={confirmWord} value={typed} onChange={setTyped} />}
        </div>
      )}
      {busy && <p className="text-sm text-amber-700 dark:text-amber-400">{a.busy}</p>}
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={(e) => e.currentTarget.closest('dialog')?.close()}
          className={buttonClass()}
        >
          {a.cancel}
        </button>
        <button
          type="submit"
          disabled={!canConfirm}
          className={buttonClass({ variant: deletes ? 'danger' : 'primary' })}
        >
          {mode === 'remove' ? a.remove : a.confirm}
        </button>
      </div>
    </Dialog>
  )
}
