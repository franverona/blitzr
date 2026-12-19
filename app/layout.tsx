import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { cookies } from 'next/headers'
import { Suspense } from 'react'
import { getArchiveSyncStatus } from './actions'
import { SettingsProvider } from '@/components/SettingsProvider'
import { BulkAnalysisProvider } from '@/components/BulkAnalysisProvider'
import { RouteProgressBar } from '@/components/RouteProgressBar'
import { Onboarding } from '@/components/Onboarding'
import { Sidebar, type SidebarAccount } from '@/components/Sidebar'
import { Toaster } from '@/components/Toast'
import { SyncProvider } from '@/components/SyncProvider'
import { fetchPlayerAvatar } from '@/lib/chesscom/client'
import { siteUsername } from '@/lib/config'
import { getRepository } from '@/lib/db'
import { getSessionSize } from '@/lib/drill'
import { getLocale } from '@/lib/i18n/locale'
import { getStrings } from '@/lib/i18n/strings'
import { ONBOARDING_STEP_KEY, onboardingView, type OnboardingStep } from '@/lib/onboarding'
import { profileUrl } from '@/lib/share'
import { parseSidebarLayout } from '@/lib/sidebar'
import { autoSyncMinutes, isSyncStale } from '@/lib/sync'
import {
  getBoardColorPreset,
  getPieceSet,
  getMoveNotation,
  getPlaySpeed,
  getTrainingOrientation,
} from '@/lib/theme'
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
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let username: string | undefined
  let lichessUsername: string | undefined
  // Null shows the app. Read only with an account: without one, onboarding starts at Welcome.
  let onboardingStep: OnboardingStep | null = null
  try {
    ;[username, lichessUsername] = await Promise.all([
      siteUsername('chesscom'),
      siteUsername('lichess'),
    ])
    const anyUsername = Boolean(username || lichessUsername)
    onboardingStep = onboardingView(
      anyUsername,
      anyUsername ? await getRepository().getAppState(ONBOARDING_STEP_KEY) : undefined,
    )
  } catch {
    // A database error belongs to the page's error boundary, so the app shell renders around it.
  }
  const accounts: SidebarAccount[] = [
    ...(username
      ? [
          {
            site: 'chesscom' as const,
            username,
            avatarUrl: await fetchPlayerAvatar(username),
            profileUrl: profileUrl('chesscom', username),
          },
        ]
      : []),
    // Lichess has no profile pictures.
    ...(lichessUsername
      ? [
          {
            site: 'lichess' as const,
            username: lichessUsername,
            avatarUrl: null,
            profileUrl: profileUrl('lichess', lichessUsername),
          },
        ]
      : []),
  ]
  let autoSync = false
  if (!onboardingStep && autoSyncMinutes() > 0) {
    try {
      autoSync = isSyncStale((await getArchiveSyncStatus()).map((a) => a.syncedAt))
    } catch {
      // A database error belongs to the page's error boundary, not the layout.
    }
  }
  // Settings are read from cookies server-side so the first paint is right
  // (no flash). Board colors in particular are inline-style props on
  // react-chessboard, so they can't be patched after render.
  const sidebarCollapsed = (await cookies()).get('blitzr-sidebar-collapsed')?.value === '1'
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
      <body className="flex h-dvh overflow-hidden bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <Suspense fallback={null}>
          <RouteProgressBar />
        </Suspense>
        <SettingsProvider
          initialTheme={theme}
          initialPresetId={boardColorPreset.id}
          initialPieceSet={getPieceSet((await cookies()).get('blitzr-piece-set')?.value)}
          initialAnalysisStrength={(await cookies()).get('blitzr-analysis-strength')?.value}
          initialHideEngineHints={(await cookies()).get('blitzr-hide-engine-hints')?.value === '1'}
          initialShowCoordinates={(await cookies()).get('blitzr-show-coordinates')?.value !== '0'}
          initialMoveSounds={(await cookies()).get('blitzr-move-sounds')?.value !== '0'}
          initialMoveNotation={getMoveNotation(
            (await cookies()).get('blitzr-move-notation')?.value,
          )}
          initialTrainingOrientation={getTrainingOrientation(
            (await cookies()).get('blitzr-training-orientation')?.value,
          )}
          initialPlaySpeed={getPlaySpeed((await cookies()).get('blitzr-play-speed')?.value)}
          initialDrillSessionSize={getSessionSize(
            (await cookies()).get('blitzr-drill-session-size')?.value,
          )}
          initialAutoAdvancePuzzles={
            (await cookies()).get('blitzr-auto-advance-puzzles')?.value === '1'
          }
          initialSidebarLayout={parseSidebarLayout((await cookies()).get('blitzr-sidebar')?.value)}
        >
          <BulkAnalysisProvider>
            <SyncProvider autoSync={autoSync}>
              {onboardingStep ? (
                // Inside the providers: preferences need SettingsProvider, and a sync started
                // here keeps running in SyncProvider once the app takes over.
                <Onboarding initialStep={onboardingStep} />
              ) : (
                <>
                  <Sidebar accounts={accounts} initialCollapsed={sidebarCollapsed} />
                  <main
                    id="main-scroll"
                    className="min-w-0 flex-1 overflow-y-auto px-6 pt-6 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-6"
                  >
                    <div className="mx-auto max-w-7xl">{children}</div>
                  </main>
                </>
              )}
            </SyncProvider>
            <Toaster />
          </BulkAnalysisProvider>
        </SettingsProvider>
      </body>
    </html>
  )
}
