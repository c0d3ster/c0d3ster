import { describe, expect, it } from 'vitest'

import { LeadKind, LeadStatus } from '@/graphql/generated/graphql'

import type { Lead } from './leadMapUtils'

import {
  getCallHref,
  getDirectionsUrl,
  getDistanceMiles,
  getLeadProblems,
  getWebsiteHref,
  isAppleMobile,
  sortLeadsByDistance,
} from './leadDetailUtils'

const makeLead = (overrides: Partial<Lead>): Lead => ({
  id: 'lead',
  placeId: 'place-1',
  name: 'Lead',
  kind: LeadKind.Scored,
  reviewCount: 10,
  score: 40,
  latitude: 36.85,
  longitude: -75.98,
  status: LeadStatus.New,
  lastSeenRunId: 'run',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
})

describe('getLeadProblems', () => {
  it('lists the weakest signals first, at most three', () => {
    const lead = makeLead({
      signals: { visual: 30, seo: 10, accessibility: 55, performance: 60, bestPractices: 90 },
    })

    expect(getLeadProblems(lead)).toEqual([
      'Hard to find on Google',
      'Dated design',
      'Hard to use for some visitors',
    ])
  })

  it('puts notes before signals and words them plainly', () => {
    const lead = makeLead({
      notes: 'no_ssl, no_og_tags',
      signals: { visual: 20 },
    })

    expect(getLeadProblems(lead)).toEqual([
      'No secure connection (browsers warn "Not secure")',
      'Poor link previews when shared',
      'Dated design',
    ])
  })

  it('drops diagnostic and unknown notes so signals keep their slots', () => {
    const lead = makeLead({
      notes: 'no_ssl, staleness_weight: 8, something_new',
      signals: { visual: 20, seo: 30 },
    })

    expect(getLeadProblems(lead)).toEqual([
      'No secure connection (browsers warn "Not secure")',
      'Dated design',
      'Hard to find on Google',
    ])
  })

  it('words notes that carry a detail after a colon', () => {
    const lead = makeLead({ notes: 'wp-theme: twentyfifteen', signals: null })

    expect(getLeadProblems(lead)).toEqual(['Built on an outdated WordPress theme'])
  })

  it('leads with no website or a site that does not load', () => {
    expect(getLeadProblems(makeLead({ kind: LeadKind.Greenfield, signals: null }))).toEqual(['No website'])
    expect(getLeadProblems(makeLead({ kind: LeadKind.DeadSite }))).toEqual(['Website does not load'])
  })

  it('names the kind of missing site once, even when the run note says the same', (): void => {
    expect(getLeadProblems(makeLead({ kind: LeadKind.ParkedDomain, notes: 'parked: parked domain lander' }))).toEqual([
      'Domain is parked with no real site',
    ])
    expect(getLeadProblems(makeLead({ kind: LeadKind.SocialPage }))).toEqual(['Only a social media page, no website'])
    expect(getLeadProblems(makeLead({ kind: LeadKind.Unreachable, notes: 'blocked: HTTP 403' }))).toEqual([
      'Website blocked our check',
    ])
    expect(getLeadProblems(makeLead({ kind: LeadKind.Unreachable, notes: '' }))).toEqual(['Could not check the website'])
  })

  it('merges signals with the same wording and skips healthy ones', () => {
    const lead = makeLead({ signals: { code: 20, performance: 40, seo: 95 } })

    expect(getLeadProblems(lead)).toEqual(['Slow to load'])
  })

  it('returns nothing when there is nothing to say', () => {
    expect(getLeadProblems(makeLead({ notes: '', signals: null }))).toEqual([])
  })
})

describe('getDistanceMiles', () => {
  it('is zero for the same point', () => {
    const point = { latitude: 36.85, longitude: -75.98 }

    expect(getDistanceMiles(point, point)).toBe(0)
  })

  it('matches a known distance', () => {
    // Norfolk to Virginia Beach oceanfront, about 17 miles
    const miles = getDistanceMiles(
      { latitude: 36.8508, longitude: -76.2859 },
      { latitude: 36.8529, longitude: -75.978 }
    )

    expect(miles).toBeGreaterThan(16)
    expect(miles).toBeLessThan(17.5)
  })
})

describe('sortLeadsByDistance', () => {
  const origin = { latitude: 36.85, longitude: -76 }

  it('sorts nearest first and puts leads with no coordinates last in order', () => {
    const leads = [
      makeLead({ id: 'none-1', latitude: null, longitude: null }),
      makeLead({ id: 'far', latitude: 37.5, longitude: -76 }),
      makeLead({ id: 'none-2', latitude: 36.9, longitude: null }),
      makeLead({ id: 'near', latitude: 36.86, longitude: -76 }),
      makeLead({ id: 'mid', latitude: 37, longitude: -76 }),
    ]

    expect(sortLeadsByDistance(leads, origin).map(({ id }) => id)).toEqual([
      'near',
      'mid',
      'far',
      'none-1',
      'none-2',
    ])
  })
})

describe('getCallHref', () => {
  it('builds a tel link from the phone digits', () => {
    expect(getCallHref(makeLead({ phone: '+1 (757) 555-0100' }))).toBe('tel:+17575550100')
  })

  it('drops the extension', () => {
    expect(getCallHref(makeLead({ phone: '(757) 555-0100 ext. 12' }))).toBe('tel:7575550100')
    expect(getCallHref(makeLead({ phone: '757-555-0100 x12' }))).toBe('tel:7575550100')
    expect(getCallHref(makeLead({ phone: '757-555-0100,12' }))).toBe('tel:7575550100')
  })

  it('hides the call link for do not contact', () => {
    expect(getCallHref(makeLead({ phone: '757-555-0100', status: LeadStatus.DoNotContact }))).toBeNull()
  })

  it('returns null without a phone', () => {
    expect(getCallHref(makeLead({ phone: null }))).toBeNull()
  })
})

describe('isAppleMobile', () => {
  it('detects iPhones and iPads that report a Mac user agent', () => {
    expect(isAppleMobile('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true)
    expect(isAppleMobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(isAppleMobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(isAppleMobile('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5)).toBe(false)
  })
})

describe('getDirectionsUrl', () => {
  it('opens Apple Maps on iOS', () => {
    expect(getDirectionsUrl(makeLead({}), true)).toBe('https://maps.apple.com/?daddr=36.85%2C-75.98')
  })

  it('opens Google Maps elsewhere with the place id', () => {
    expect(getDirectionsUrl(makeLead({}), false)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=36.85%2C-75.98&destination_place_id=place-1'
    )
  })

  it('falls back to the address without coordinates', () => {
    const lead = makeLead({ latitude: null, address: '1 Main St', city: 'Norfolk', state: 'VA' })

    expect(getDirectionsUrl(lead, true)).toBe(
      'https://maps.apple.com/?daddr=Lead%2C+1+Main+St%2C+Norfolk%2C+VA'
    )
  })

  it('returns null with no coordinates or address', () => {
    expect(getDirectionsUrl(makeLead({ latitude: null }), false)).toBeNull()
  })
})

describe('getWebsiteHref', () => {
  it('keeps a full http(s) url', () => {
    expect(getWebsiteHref(makeLead({ url: 'https://alpha.com/about' }))).toBe('https://alpha.com/about')
    expect(getWebsiteHref(makeLead({ url: 'http://alpha.com' }))).toBe('http://alpha.com/')
  })

  it('adds https to a bare domain', () => {
    expect(getWebsiteHref(makeLead({ url: ' www.alpha.com ' }))).toBe('https://www.alpha.com/')
    expect(getWebsiteHref(makeLead({ url: '//alpha.com' }))).toBe('https://alpha.com/')
  })

  it('returns null without a url or for a non-web scheme', () => {
    expect(getWebsiteHref(makeLead({ url: null }))).toBeNull()
    expect(getWebsiteHref(makeLead({ url: '  ' }))).toBeNull()
    expect(getWebsiteHref(makeLead({ url: 'javascript:alert(1)' }))).toBeNull()
    expect(getWebsiteHref(makeLead({ url: 'mailto:owner@alpha.com' }))).toBeNull()
  })
})
