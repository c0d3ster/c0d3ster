import { describe, expect, it } from 'vitest'

import { discoveryRunExportSchema } from './discoveryRunExport'

const payload = {
  version: 1,
  runId: 'virginia-beach-va-2026-11-21-0930',
  city: '',
  state: '',
  area: { kind: 'zips', zips: ['23451', '23452'] },
  ranAt: '2026-11-21T14:00:00.000Z',
  pitchThreshold: 81,
  maybeThreshold: 86,
  coverage: {
    foundCount: 120,
    dedupedCount: 100,
    filteredCount: 20,
    skippedKnownCount: 0,
    scoredCount: 70,
    unreachableCount: 5,
    pitchCount: 30,
    maybeCount: 10,
    truncatedQueries: ['plumber 23451'],
    failedQueries: [],
  },
  leads: [
    {
      placeId: 'ChIJ456',
      name: 'Greenfield Co',
      kind: 'greenfield',
      vertical: 'plumber',
      phone: '',
      address: '2 Main St',
      latitude: null,
      longitude: null,
      url: null,
      reviewCount: 3,
      rating: null,
      score: null,
      pitch: null,
      signals: null,
      notes: '',
      platform: [],
      detectedFeatures: [
        {
          feature: 'online_booking',
          label: 'Online Booking',
          detail: 'Calendly',
        },
      ],
      screenshotUrl: null,
    },
  ],
}

describe('discoveryRunExportSchema', () => {
  it('accepts a v1 payload', () => {
    expect(discoveryRunExportSchema.parse(payload)).toEqual(payload)
  })

  it('rejects any version but 1', () => {
    expect(
      discoveryRunExportSchema.safeParse({ ...payload, version: 2 }).success
    ).toBe(false)
  })

  it('rejects a maybeThreshold below the pitchThreshold', () => {
    expect(
      discoveryRunExportSchema.safeParse({ ...payload, maybeThreshold: 80 })
        .success
    ).toBe(false)
  })

  it.each(['dead_site', 'parked_domain', 'social_page', 'unreachable'])(
    'accepts a %s lead, as the-modernizer sends',
    (kind): void => {
      const [first] = payload.leads
      const leads = [{ ...first, kind }]

      expect(
        discoveryRunExportSchema.safeParse({ ...payload, leads }).success
      ).toBe(true)
    }
  )

  it('rejects a lead kind the-modernizer does not send', (): void => {
    const [first] = payload.leads
    const leads = [{ ...first, kind: 'blocked' }]

    expect(
      discoveryRunExportSchema.safeParse({ ...payload, leads }).success
    ).toBe(false)
  })

  it('rejects a detected feature c0d3ster does not know', () => {
    const [first] = payload.leads
    const leads = [
      {
        ...first,
        detectedFeatures: [{ feature: 'teleport', label: 'X', detail: 'Y' }],
      },
    ]

    expect(
      discoveryRunExportSchema.safeParse({ ...payload, leads }).success
    ).toBe(false)
  })

  describe('site content', () => {
    const siteContent = {
      capturedAt: '2026-12-10T12:00:00.000Z',
      siteName: 'Alpha Plumbing',
      tagline: 'Since 1998',
      headline: 'Fast, friendly plumbing',
      about: 'Family owned.',
      logoUrl: 'https://alpha.example.com/logo.svg',
      heroCandidates: ['https://alpha.example.com/hero.jpg'],
      images: [
        {
          url: 'https://alpha.example.com/van.jpg',
          alt: 'Our van',
          width: 800,
          height: 600,
          kind: 'photo',
          pageUrl: 'https://alpha.example.com/',
          order: 2,
        },
      ],
      brandColors: { primary: '#0044aa', accent: '#ffcc00' },
      fonts: ['Inter'],
      nav: [
        {
          label: 'Services',
          url: 'https://alpha.example.com/services',
          children: [{ label: 'Drains', url: 'https://alpha.example.com/drains' }],
        },
      ],
      footer: { phone: '(757) 555-0199' },
      socials: [{ platform: 'facebook', url: 'https://facebook.com/alpha' }],
      hours: 'Mo-Fr 08:00-17:00',
    }
    const withLead = (extra: Record<string, unknown>): unknown => {
      const [first] = payload.leads
      return { ...payload, leads: [{ ...first, ...extra }] }
    }

    it('accepts siteContent and hasLogo and keeps them', () => {
      const parsed = discoveryRunExportSchema.parse(
        withLead({ siteContent, hasLogo: true })
      )

      expect(parsed.leads[0]).toMatchObject({ siteContent, hasLogo: true })
    })

    it('accepts null siteContent and hasLogo', () => {
      expect(
        discoveryRunExportSchema.safeParse(
          withLead({ siteContent: null, hasLogo: null })
        ).success
      ).toBe(true)
    })

    it('leaves them undefined for a payload from before site content', () => {
      const parsed = discoveryRunExportSchema.parse(payload)

      expect(parsed.leads[0]?.siteContent).toBeUndefined()
      expect(parsed.leads[0]?.hasLogo).toBeUndefined()
    })

    it.each([
      ['a missing siteName', { ...siteContent, siteName: undefined }],
      ['an unknown image kind', {
        ...siteContent,
        images: [{ ...siteContent.images[0], kind: 'banner' }],
      }],
      ['a social without a url', { ...siteContent, socials: [{ platform: 'x' }] }],
    ])('drops the site content, not the run, for %s', (_, content) => {
      const parsed = discoveryRunExportSchema.parse(
        withLead({ siteContent: content })
      )

      expect(parsed.leads[0]?.siteContent).toBeNull()
      expect(parsed.leads[0]?.placeId).toBe(payload.leads[0]?.placeId)
    })

    it('truncates arrays over their caps', () => {
      const parsed = discoveryRunExportSchema.parse(
        withLead({
          siteContent: {
            ...siteContent,
            heroCandidates: ['a', 'b', 'c', 'd'],
            nav: Array.from({ length: 13 }, (_, i) => ({ label: `n${i}`, url: '/' })),
            images: Array.from({ length: 25 }, (_, i) => ({
              ...siteContent.images[0],
              order: i,
            })),
          },
        })
      )

      expect(parsed.leads[0]?.siteContent?.heroCandidates).toHaveLength(3)
      expect(parsed.leads[0]?.siteContent?.nav).toHaveLength(12)
      expect(parsed.leads[0]?.siteContent?.images).toHaveLength(24)
    })

    it('tolerates nulls in optional fields and missing socials', () => {
      const { socials: _socials, ...rest } = siteContent
      const parsed = discoveryRunExportSchema.parse(
        withLead({
          siteContent: { ...rest, tagline: null, hours: null, footer: { phone: null } },
        })
      )

      expect(parsed.leads[0]?.siteContent?.siteName).toBe('Alpha Plumbing')
      expect(parsed.leads[0]?.siteContent?.tagline).toBeUndefined()
      expect(parsed.leads[0]?.siteContent?.socials).toEqual([])
    })
  })
})
