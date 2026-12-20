import Image from 'next/image'
import Link from 'next/link'
import { cookies, headers } from 'next/headers'
import { Suspense } from 'react'
import { getArchiveSyncStatus } from '@/app/actions'
import { SettingsProvider } from '@/components/SettingsProvider'
import { BulkAnalysisProvider } from '@/components/BulkAnalysisProvider'
import { RouteProgressBar } from '@/components/RouteProgressBar'
import { Onboarding } from '@/components/Onboarding'
import { MobileTabBar } from '@/components/MobileTabBar'
import { Sidebar, type SidebarAccount } from '@/components/Sidebar'
import { Toaster } from '@/components/Toast'
import { SyncProvider } from '@/components/SyncProvider'
import { fetchPlayerAvatar } from '@/lib/chesscom/client'
import { siteUsername } from '@/lib/config'
import { getRepository } from '@/lib/db'
import { getSessionSize } from '@/lib/drill'
import { ONBOARDING_STEP_KEY, onboardingView, type OnboardingStep } from '@/lib/onboarding'
import { profileUrl } from '@/lib/share'
import { parseSidebarLayout } from '@/lib/sidebar'
import { isLoopbackHost } from '@/lib/localHost'
import { autoSyncMinutes, isSyncStale } from '@/lib/sync'
import {
  getBoardColorPreset,
  getPieceSet,
  getMoveNotation,
  getPlaySpeed,
  getTrainingOrientation,
} from '@/lib/theme'

// Every page here reads the database: without this, `next build` renders each one against it (and
// Chess.com) before finding out it's dynamic, hanging the build on a slow or remote database.
export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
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
  // Hosted means behind the login (proxy.ts), so there's a session to end.
  const hosted = !isLoopbackHost((await headers()).get('host'))

  return (
    <>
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
        initialMoveNotation={getMoveNotation((await cookies()).get('blitzr-move-notation')?.value)}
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
                <Sidebar
                  accounts={accounts}
                  initialCollapsed={sidebarCollapsed}
                  showLogout={hosted}
                />
                {/* Below md the tab bar covers main's bottom: 3.5rem bar + 1rem of space. */}
                <main
                  id="main-scroll"
                  className="min-w-0 flex-1 overflow-y-auto px-3 pt-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 md:pb-6"
                >
                  <div className="mx-auto max-w-7xl">
                    {/* Phones have no sidebar logo; this scrolls away rather than taking a fixed bar's height. */}
                    <Link
                      href="/"
                      className="mb-3 flex w-fit items-center gap-2 font-semibold tracking-tight md:hidden"
                    >
                      <Image src="/icon.svg" alt="" width={20} height={20} className="shrink-0" />
                      Blitzr
                    </Link>
                    {children}
                  </div>
                </main>
                <MobileTabBar accounts={accounts} showLogout={hosted} />
              </>
            )}
          </SyncProvider>
          <Toaster />
        </BulkAnalysisProvider>
      </SettingsProvider>
    </>
  )
}
