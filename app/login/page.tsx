import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import { Card } from '@/components/Card'
import { ErrorText } from '@/components/ErrorText'
import { buttonClass, INPUT_CLASS } from '@/components/styles'
import { getStrings } from '@/lib/i18n/strings'
import { THEME_BACKGROUND } from '@/lib/theme'

export const metadata: Metadata = { title: `${getStrings().auth.title} · Blitzr` }
// Outside SettingsProvider, which sets it everywhere else; signed out, the theme is the default.
export const viewport: Viewport = { themeColor: THEME_BACKGROUND.dark }

// A plain form: proxy.ts handles the POST, as a Server Action can't be let through unauthenticated.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const s = getStrings()
  const failed = (await searchParams).error === '1'
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm gap-4 p-6">
        <div className="flex items-center gap-2">
          <Image src="/icon.svg" alt="" width={28} height={28} />
          <h1 className="text-lg font-semibold tracking-tight">{s.auth.title}</h1>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{s.auth.subtitle}</p>
        <form method="post" action="/login" className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {s.auth.password}
            <input
              type="password"
              name="password"
              required
              autoFocus
              autoComplete="current-password"
              aria-invalid={failed || undefined}
              className={`${INPUT_CLASS} font-normal`}
            />
          </label>
          {failed && <ErrorText>{s.auth.wrongPassword}</ErrorText>}
          <button type="submit" className={buttonClass({ variant: 'primary' })}>
            {s.auth.submit}
          </button>
        </form>
      </Card>
    </main>
  )
}
