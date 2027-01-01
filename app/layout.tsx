import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { cookies, headers } from 'next/headers'
import { SESSION_COOKIE } from '@/lib/auth'
import { getLocale } from '@/lib/i18n/locale'
import { getStrings } from '@/lib/i18n/strings'
import { isLoopbackHost } from '@/lib/localHost'
import { parseSettings } from '@/lib/settings'
import { getSettings } from '@/lib/settingsServer'
import { getBoardColorPreset } from '@/lib/theme'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: getStrings().metadata.title,
  description: getStrings().metadata.description,
}

export const viewport: Viewport = {
  // Pre-hydration fallback; globals.css sets color-scheme per theme.
  colorScheme: 'light dark',
  // Else env(safe-area-inset-*) is always 0.
  viewportFit: 'cover',
}

// The app's shell is app/(app)/layout.tsx.
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Signed out, this is the public /login, which must not reach the database.
  const signedOut =
    !isLoopbackHost((await headers()).get('host')) && !(await cookies()).has(SESSION_COOKIE)
  const { theme, boardColor } = signedOut ? parseSettings({}) : await getSettings()

  return (
    <html
      lang={getLocale()}
      className={[
        theme === 'dark' ? 'dark' : '',
        geistSans.variable,
        geistMono.variable,
        'h-full antialiased',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--color-accent': getBoardColorPreset(boardColor).dark } as React.CSSProperties}
    >
      {/* dvh: on phones, h-full can reach behind the browser toolbar, which never hides
          because the page itself doesn't scroll (main does). */}
      <body className="flex h-dvh overflow-hidden bg-zinc-100 pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        {children}
      </body>
    </html>
  )
}
