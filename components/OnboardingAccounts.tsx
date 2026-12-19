'use client'

import { useEffect, useId, useRef, useState, useTransition } from 'react'
import { checkOnboardingAccount, saveOnboardingAccounts } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { RATED_CLASSES, type AccountRatings, type GameSite } from '@/lib/types'
import { ErrorText } from './ErrorText'
import { SiteIcon } from './SiteIcon'
import { Spinner } from './Spinner'
import { buttonClass, INPUT_CLASS } from './styles'

const SITES: GameSite[] = ['chesscom', 'lichess']
const LOOKUP_DEBOUNCE_MS = 500

type Check =
  | { status: 'idle' | 'checking' }
  | { status: 'ok'; username: string; avatarUrl: string | null; ratings: AccountRatings }
  | { status: 'error'; error: string }

/** Onboarding's accounts step: a field per site, each checked as it's typed. */
export function OnboardingAccounts({
  onBack,
  onSaved,
}: {
  onBack: () => void
  onSaved: () => void
}) {
  const s = getStrings()
  const o = s.onboarding
  const [names, setNames] = useState<Record<GameSite, string>>({ chesscom: '', lichess: '' })
  const [checks, setChecks] = useState<Record<GameSite, Check>>({
    chesscom: { status: 'idle' },
    lichess: { status: 'idle' },
  })
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const filled = SITES.filter((site) => names[site].trim())
  const canContinue =
    filled.length > 0 && filled.every((site) => checks[site].status === 'ok') && !isPending

  function save() {
    if (!canContinue) return
    setError(null)
    startTransition(async () => {
      const result = await saveOnboardingAccounts({
        chesscom: names.chesscom,
        lichess: names.lichess,
      }).catch(() => ({ ok: false as const, error: o.failed }))
      if (!result.ok) {
        setError(result.error)
        return
      }
      onSaved()
    })
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">{o.accountsTitle}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{o.accountsBody}</p>
      </div>
      {SITES.map((site) => (
        <AccountField
          key={site}
          site={site}
          name={names[site]}
          check={checks[site]}
          onName={(name) => setNames((all) => ({ ...all, [site]: name }))}
          onCheck={(check) => setChecks((all) => ({ ...all, [site]: check }))}
        />
      ))}
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" onClick={onBack} className={buttonClass()}>
          {o.back}
        </button>
        <button
          type="submit"
          disabled={!canContinue}
          className={buttonClass({ variant: 'primary' })}
        >
          {o.continue}
        </button>
      </div>
    </form>
  )
}

function AccountField({
  site,
  name,
  check,
  onName,
  onCheck,
}: {
  site: GameSite
  name: string
  check: Check
  onName: (name: string) => void
  onCheck: (check: Check) => void
}) {
  const s = getStrings()
  const id = useId()
  // Only the latest lookup's answer counts: an earlier, slower one mustn't overwrite it.
  const requestRef = useRef(0)

  useEffect(() => {
    const request = ++requestRef.current
    if (!name.trim()) return
    const timer = setTimeout(async () => {
      const result = await checkOnboardingAccount(site, name).catch(() => ({
        ok: false as const,
        error: s.settings.accounts.lookupFailed,
      }))
      if (request !== requestRef.current) return
      onCheck(result.ok ? { status: 'ok', ...result } : { status: 'error', error: result.error })
    }, LOOKUP_DEBOUNCE_MS)
    return () => clearTimeout(timer)
    // onCheck is a fresh closure each render; the lookup depends only on the name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, name])

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium">
        <SiteIcon site={site} decorative />
        {s.common.site[site]}
      </label>
      <input
        id={id}
        value={name}
        onChange={(e) => {
          onName(e.target.value)
          onCheck({ status: e.target.value.trim() ? 'checking' : 'idle' })
        }}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={30}
        className={INPUT_CLASS}
      />
      {check.status === 'checking' && (
        <p className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          <Spinner className="size-3" /> {s.settings.accounts.checking}
        </p>
      )}
      {check.status === 'error' && <ErrorText className="text-xs">{check.error}</ErrorText>}
      {check.status === 'ok' && (
        <div className="flex items-center gap-3 rounded-md border border-zinc-300 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-900">
          {check.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={check.avatarUrl} alt="" width={40} height={40} className="size-10 rounded" />
          ) : (
            <span className="flex size-10 items-center justify-center rounded bg-zinc-200 font-semibold uppercase dark:bg-zinc-800">
              {check.username[0]}
            </span>
          )}
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{check.username}</span>
            <span className="text-xs text-zinc-600 tabular-nums dark:text-zinc-400">
              {RATED_CLASSES.filter((c) => check.ratings[c] !== undefined)
                .map((c) => `${s.common.timeClass[c]} ${check.ratings[c]}`)
                .join(' · ') || s.onboarding.noRatings}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
