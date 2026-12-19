/** Onboarding's steps in order. Only those after Accounts are stored (`app_state.onboarding_step`):
 *  before it nothing is saved, so leaving restarts at Welcome. */
export const ONBOARDING_STEPS = ['welcome', 'accounts', 'preferences', 'sync', 'next'] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]

/** What `onboarding_step` holds: a stored step, or `done`. */
export type StoredOnboardingStep = 'preferences' | 'sync' | 'next' | 'done'

export const ONBOARDING_STEP_KEY = 'onboarding_step'

export function isStoredOnboardingStep(v: unknown): v is StoredOnboardingStep {
  return v === 'preferences' || v === 'sync' || v === 'next' || v === 'done'
}

/**
 * The step to show, or null for the app. No username starts at Welcome; an install whose accounts
 * came from env vars has no stored step, so it never sees onboarding.
 */
export function onboardingView(
  hasUsername: boolean,
  stored: string | undefined,
): OnboardingStep | null {
  if (!hasUsername) return 'welcome'
  return isStoredOnboardingStep(stored) && stored !== 'done' ? stored : null
}

/** Steps only move forward, so a stale tab can't send the flow back. */
export function isLaterStep(current: StoredOnboardingStep, next: StoredOnboardingStep): boolean {
  const order: StoredOnboardingStep[] = ['preferences', 'sync', 'next', 'done']
  return order.indexOf(next) > order.indexOf(current)
}
