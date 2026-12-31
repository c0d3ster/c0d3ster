import { describe, expect, it } from 'vitest'

import { getScheduledPlanStart, isPlanStartTooFar } from './sitePlans'

const now = new Date('2027-01-01T00:00:00Z')

describe('plan start dates', () => {
  it('falls on the chosen day in US timezones', () => {
    const start = getScheduledPlanStart('2027-02-15', now)

    for (const timeZone of ['America/New_York', 'Pacific/Honolulu', 'UTC']) {
      expect(start?.toLocaleDateString('en-US', { timeZone })).toBe('2/15/2027')
    }
  })

  it('flags dates past the Stripe trial limit', () => {
    expect(isPlanStartTooFar('2037-02-15', now)).toBe(true)
    expect(isPlanStartTooFar('2028-12-01', now)).toBe(false)
    expect(isPlanStartTooFar(null, now)).toBe(false)
  })
})
