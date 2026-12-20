import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { cookies } from 'next/headers'
import { getLocale } from '@/lib/i18n/locale'
import { getStrings } from '@/lib/i18n/strings'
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

// The app's shell is app/(app)/layout.tsx: this one reads no database, so /login stays apart.
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = (await cookies()).get('blitzr-theme')?.value === 'light' ? 'light' : 'dark'
  const boardColorPreset = getBoardColorPreset((await cookies()).get('blitzr-board-color')?.value)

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
      style={{ '--color-accent': boardColorPreset.dark } as React.CSSProperties}
    >
      {/* dvh: on phones, h-full can reach behind the browser toolbar, which never hides
          because the page itself doesn't scroll (main does). */}
      <body className="flex h-dvh overflow-hidden bg-zinc-100 pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        {children}
      </body>
    </html>
  )
}
