import { describe, expect, it } from 'vitest'
import { isLaterStep, onboardingView } from '@/lib/onboarding'

describe('onboardingView', () => {
  it('starts at Welcome while no site has a username, whatever is stored', () => {
    expect(onboardingView(false, undefined)).toBe('welcome')
    expect(onboardingView(false, 'done')).toBe('welcome')
  })

  it('resumes at the stored step, and shows the app once done', () => {
    expect(onboardingView(true, 'sync')).toBe('sync')
    expect(onboardingView(true, 'next')).toBe('next')
    expect(onboardingView(true, 'done')).toBeNull()
  })

  it('never shows onboarding to an install set up without it', () => {
    expect(onboardingView(true, undefined)).toBeNull()
    expect(onboardingView(true, 'garbage')).toBeNull()
  })
})

describe('isLaterStep', () => {
  it('only moves forward', () => {
    expect(isLaterStep('preferences', 'sync')).toBe(true)
    expect(isLaterStep('preferences', 'done')).toBe(true)
    expect(isLaterStep('next', 'sync')).toBe(false)
    expect(isLaterStep('sync', 'sync')).toBe(false)
  })
})
