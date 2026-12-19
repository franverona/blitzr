'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { setOnboardingStep } from '@/app/actions'
import { getStrings } from '@/lib/i18n/strings'
import { ONBOARDING_STEPS, type OnboardingStep } from '@/lib/onboarding'
import { AppearanceControls, BoardPreview } from './AppearanceSettings'
import { Card } from './Card'
import { OnboardingAccounts } from './OnboardingAccounts'
import { Spinner } from './Spinner'
import { buttonClass } from './styles'
import { SyncProgress } from './SyncProgress'
import { useSync } from './SyncProvider'

const TITLE_CLASS = 'text-xl font-semibold'
const BODY_CLASS = 'text-sm text-zinc-600 dark:text-zinc-400'

/**
 * First run, in place of the app (`app/(app)/layout.tsx`): welcome, accounts, preferences, the first sync
 * and what's next. Steps after Accounts are remembered, so leaving resumes there.
 */
export function Onboarding({ initialStep }: { initialStep: OnboardingStep }) {
  const s = getStrings()
  const [step, setStep] = useState(initialStep)

  function advance(next: 'sync' | 'next') {
    setStep(next)
    void setOnboardingStep(next)
  }

  return (
    <main className="flex min-w-0 flex-1 overflow-y-auto">
      <div className="m-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-10">
        <div className="flex items-center justify-between gap-4">
          <Image src="/icon.svg" alt="Blitzr" width={32} height={32} priority />
          <span className="text-xs text-zinc-600 dark:text-zinc-500">
            {s.onboarding.stepOf(ONBOARDING_STEPS.indexOf(step) + 1, ONBOARDING_STEPS.length)}
          </span>
        </div>
        {step === 'welcome' && <Welcome onNext={() => setStep('accounts')} />}
        {step === 'accounts' && (
          <OnboardingAccounts
            onBack={() => setStep('welcome')}
            onSaved={() => setStep('preferences')}
          />
        )}
        {step === 'preferences' && <Preferences onNext={() => advance('sync')} />}
        {step === 'sync' && <FirstSync onNext={() => advance('next')} />}
        {step === 'next' && <WhatsNext />}
      </div>
    </main>
  )
}

function Welcome({ onNext }: { onNext: () => void }) {
  const o = getStrings().onboarding
  return (
    <div className="flex flex-col gap-4">
      <h1 className={TITLE_CLASS}>{o.welcomeTitle}</h1>
      <p className={BODY_CLASS}>{o.welcomeBody}</p>
      <p className={BODY_CLASS}>{o.welcomePrivacy}</p>
      <button
        type="button"
        onClick={onNext}
        className={`self-start ${buttonClass({ variant: 'primary' })}`}
      >
        {o.getStarted}
      </button>
    </div>
  )
}

function Preferences({ onNext }: { onNext: () => void }) {
  const o = getStrings().onboarding
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className={TITLE_CLASS}>{o.preferencesTitle}</h1>
        <p className={BODY_CLASS}>{o.preferencesBody}</p>
      </div>
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <Card className="min-w-0 flex-1">
          <div className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
            <AppearanceControls />
          </div>
        </Card>
        <div className="w-full md:w-64 md:shrink-0">
          <BoardPreview />
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onNext} className={buttonClass()}>
          {o.skip}
        </button>
        <button type="button" onClick={onNext} className={buttonClass({ variant: 'primary' })}>
          {o.continue}
        </button>
      </div>
    </div>
  )
}

function FirstSync({ onNext }: { onNext: () => void }) {
  const o = getStrings().onboarding
  const sync = useSync()
  // A ref, not deps: once per visit to the step, and Strict Mode runs effects twice.
  const started = useRef(false)
  useEffect(() => {
    if (started.current || sync.isPending) return
    started.current = true
    sync.sync()
  }, [sync])
  // Months listed (or listing failed) and nothing running: a fresh account always has months.
  const finished = !sync.isPending && (sync.months.length > 0 || sync.listError !== null)
  const games = sync.months.reduce((sum, m) => sum + m.games, 0)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className={TITLE_CLASS}>{o.syncTitle}</h1>
        <p className={BODY_CLASS}>{o.syncBody}</p>
      </div>
      <Card>
        {sync.isPending && sync.months.length === 0 && (
          <p className={BODY_CLASS}>{o.syncStarting}</p>
        )}
        <SyncProgress />
        {finished && sync.months.length > 0 && (
          <p className={`mt-3 ${BODY_CLASS}`}>{o.syncDone(games)}</p>
        )}
      </Card>
      <div className="flex flex-wrap justify-end gap-2">
        {finished ? (
          <button type="button" onClick={onNext} className={buttonClass({ variant: 'primary' })}>
            {o.continue}
          </button>
        ) : (
          <button type="button" onClick={onNext} className={buttonClass()}>
            {o.continueInBackground}
          </button>
        )}
      </div>
    </div>
  )
}

const NEXT_CARDS = [
  { key: 'today', href: '/today' },
  { key: 'analyze', href: '/games' },
  { key: 'repertoire', href: '/repertoire' },
  { key: 'drill', href: '/drill' },
] as const

function WhatsNext() {
  const o = getStrings().onboarding
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [chosen, setChosen] = useState<string | null>(null)

  function finish(href: string) {
    setChosen(href)
    startTransition(async () => {
      // Server Actions run one at a time, so this can wait for a sync month still being fetched.
      // Marked done first: the layout shows the app only once it is.
      await setOnboardingStep('done')
      router.push(href)
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className={TITLE_CLASS}>{o.nextTitle}</h1>
        <p className={BODY_CLASS}>{o.nextBody}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {NEXT_CARDS.map(({ key, href }) => (
          <button
            key={key}
            type="button"
            onClick={() => finish(href)}
            disabled={isPending}
            className="flex flex-col gap-1 rounded-lg border border-zinc-300 bg-white p-4 text-left shadow-sm hover:border-zinc-400 disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none dark:hover:border-zinc-600"
          >
            <span className="flex items-center gap-2 font-medium">
              {o.cards[key].title}
              {isPending && chosen === href && <Spinner className="size-3" />}
            </span>
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{o.cards[key].body}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => finish('/today')}
        disabled={isPending}
        className={`flex items-center gap-2 self-end ${buttonClass({ variant: 'primary' })}`}
      >
        {isPending && chosen === '/today' && <Spinner className="size-3" />}
        {o.done}
      </button>
    </div>
  )
}
