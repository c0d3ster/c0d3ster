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
})
