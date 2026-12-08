import { describe, expect, it } from 'vitest'

import { LeadKind, LeadStatus } from '@/graphql/generated/graphql'

import type { DiscoveryRun, Lead } from './leadMapUtils'

import {
  countActiveFilters,
  createDiamondImage,
  DEFAULT_LEAD_FILTERS,
  filterLeads,
  getLatestRun,
  getLeadBounds,
  getMarkerKind,
  getMarkerStyle,
  getStatusBadge,
  getVerticals,
  sortLeadsByPriority,
  toLeadFeatureCollection,
} from './leadMapUtils'

const THRESHOLD = 81

const makeLead = (overrides: Partial<Lead> = {}): Lead => ({
  id: 'lead-1',
  placeId: 'place-1',
  name: 'Acme Plumbing',
  vertical: 'plumber',
  kind: LeadKind.Scored,
  reviewCount: 10,
  score: 40,
  pitch: null,
  latitude: 36.8,
  longitude: -76,
  status: LeadStatus.New,
  lastSeenRunId: 'run-1',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
})

const makeRun = (overrides: Partial<DiscoveryRun> = {}): DiscoveryRun => ({
  id: 'run-1',
  externalRunId: 'virginia-beach-va-2026-11-24',
  city: 'Virginia Beach',
  state: 'VA',
  ranAt: '2026-11-24T12:00:00.000Z',
  pitchThreshold: 81,
  leadCount: 10,
  pitchCount: 4,
  maybeThreshold: 86,
  maybeCount: 0,
  greenfieldCount: 3,
  deadSiteCount: 0,
  parkedDomainCount: 0,
  socialPageCount: 0,
  unreachableCount: 1,
  foundCount: 60,
  truncatedQueries: [],
  costUsd: 1.5,
  ...overrides,
})

describe('getMarkerKind', () => {
  it.each([LeadKind.DeadSite, LeadKind.ParkedDomain, LeadKind.SocialPage])(
    'shows a %s lead as needing a site, even with a score',
    (kind): void => {
      expect(
        getMarkerKind(makeLead({ kind, score: 95, pitch: false }), THRESHOLD)
      ).toBe('no_site')
    }
  )

  it('maps greenfield and unreachable leads by kind', () => {
    expect(
      getMarkerKind(makeLead({ kind: LeadKind.Greenfield }), THRESHOLD)
    ).toBe('greenfield')
    expect(
      getMarkerKind(makeLead({ kind: LeadKind.Unreachable }), THRESHOLD)
    ).toBe('unreachable')
  })

  it('uses the pitch flag when the run set one', () => {
    expect(getMarkerKind(makeLead({ score: 90, pitch: true }), THRESHOLD)).toBe(
      'pitch'
    )
    expect(
      getMarkerKind(makeLead({ score: 10, pitch: false }), THRESHOLD)
    ).toBe('above')
  })

  it('falls back to score against the threshold', () => {
    expect(getMarkerKind(makeLead({ score: 80 }), THRESHOLD)).toBe('pitch')
    expect(getMarkerKind(makeLead({ score: 81 }), THRESHOLD)).toBe('above')
    expect(getMarkerKind(makeLead({ score: null }), THRESHOLD)).toBe('unscored')
  })
})

describe('getMarkerStyle', () => {
  it('runs pitch markers from yellow at 80 to deep red at 0 and grows them', () => {
    const best = getMarkerStyle(makeLead({ score: 80 }), THRESHOLD)
    const worst = getMarkerStyle(makeLead({ score: 0 }), THRESHOLD)

    expect(best.color).toBe('#facc15')
    expect(worst.color).toBe('#991b1b')
    expect(worst.radius).toBeGreaterThan(best.radius)
  })

  it('darkens and grows greenfield markers with more reviews', () => {
    const few = getMarkerStyle(
      makeLead({ kind: LeadKind.Greenfield, reviewCount: 0 }),
      THRESHOLD
    )
    const many = getMarkerStyle(
      makeLead({ kind: LeadKind.Greenfield, reviewCount: 5000 }),
      THRESHOLD
    )

    expect(few.color).toBe('#bbf7d0')
    expect(many.color).toBe('#22c55e')
    expect(many.radius).toBeGreaterThan(few.radius)
  })

  it('draws leads that need a site as blue, darker and bigger with more reviews', (): void => {
    const few = getMarkerStyle(
      makeLead({ kind: LeadKind.ParkedDomain, reviewCount: 0 }),
      THRESHOLD
    )
    const many = getMarkerStyle(
      makeLead({ kind: LeadKind.DeadSite, reviewCount: 5000 }),
      THRESHOLD
    )

    expect(few).toMatchObject({ kind: 'no_site', color: '#93c5fd' })
    expect(many).toMatchObject({ kind: 'no_site', color: '#1e3a8a' })
    expect(many.radius).toBeGreaterThan(few.radius)
  })

  it('draws unreachable leads orange at medium size and above-threshold leads small and gray', () => {
    expect(
      getMarkerStyle(makeLead({ kind: LeadKind.Unreachable }), THRESHOLD)
    ).toEqual({
      kind: 'unreachable',
      color: '#f97316',
      radius: 8,
    })
    expect(getMarkerStyle(makeLead({ score: 95 }), THRESHOLD)).toEqual({
      kind: 'above',
      color: '#9ca3af',
      radius: 4,
    })
  })
})

describe('getStatusBadge', () => {
  it('badges every status but new, each in its own color', () => {
    const badged = Object.values(LeadStatus).filter(
      (status) => status !== LeadStatus.New
    )
    const colors = badged.map((status) => getStatusBadge(status)?.color)

    expect(colors.every(Boolean)).toBe(true)
    expect(new Set(colors).size).toBe(badged.length)
    expect(getStatusBadge(LeadStatus.FollowUp)?.label).toBe('follow up')
    expect(getStatusBadge(LeadStatus.Invalid)?.label).toBe('invalid')
    expect(getStatusBadge(LeadStatus.New)).toBeNull()
  })
})

describe('toLeadFeatureCollection', () => {
  it('skips leads without coordinates and carries marker properties', () => {
    const collection = toLeadFeatureCollection(
      [
        makeLead({ id: 'a', status: LeadStatus.Won }),
        makeLead({ id: 'b', latitude: null }),
        makeLead({ id: 'c', longitude: undefined }),
      ],
      THRESHOLD
    )

    expect(collection.features).toHaveLength(1)
    expect(collection.features[0]?.geometry.coordinates).toEqual([-76, 36.8])
    expect(collection.features[0]?.properties).toMatchObject({
      id: 'a',
      markerKind: 'pitch',
      badge: '#a855f7',
    })
  })

  it('uses an empty badge for statuses without one', () => {
    const [feature] = toLeadFeatureCollection([makeLead()], THRESHOLD).features

    expect(feature?.properties.badge).toBe('')
  })
})

describe('getLeadBounds', () => {
  it('returns null with no located leads', () => {
    expect(getLeadBounds([])).toBeNull()
    expect(getLeadBounds([makeLead({ latitude: null })])).toBeNull()
  })

  it('spans every located lead', () => {
    expect(
      getLeadBounds([
        makeLead({ latitude: 36.7, longitude: -76.2 }),
        makeLead({ latitude: 36.9, longitude: -75.9 }),
        makeLead({ latitude: null, longitude: 0 }),
      ])
    ).toEqual([
      [-76.2, 36.7],
      [-75.9, 36.9],
    ])
  })
})

describe('filterLeads', () => {
  const leads = [
    makeLead({ id: 'pitch', score: 30 }),
    makeLead({ id: 'above', score: 90 }),
    makeLead({
      id: 'green',
      kind: LeadKind.Greenfield,
      score: null,
      vertical: 'dentist',
    }),
    makeLead({ id: 'visited', score: 50, status: LeadStatus.Visited }),
  ]
  const ids = (result: Lead[]): string[] => result.map(({ id }) => id)

  it('hides above-threshold leads by default', () => {
    expect(ids(filterLeads(leads, DEFAULT_LEAD_FILTERS, THRESHOLD))).toEqual([
      'pitch',
      'green',
      'visited',
    ])
  })

  it('hides invalid and passed leads unless their status is picked', () => {
    const withInvalid = [
      ...leads,
      makeLead({ id: 'closed', score: 20, status: LeadStatus.Invalid }),
      makeLead({ id: 'passed', score: 25, status: LeadStatus.Pass }),
    ]

    const shown = ids(filterLeads(withInvalid, DEFAULT_LEAD_FILTERS, THRESHOLD))

    expect(shown).not.toContain('closed')
    expect(shown).not.toContain('passed')
    expect(
      ids(
        filterLeads(
          withInvalid,
          { ...DEFAULT_LEAD_FILTERS, statuses: [LeadStatus.Pass] },
          THRESHOLD
        )
      )
    ).toEqual(['passed'])
    expect(
      ids(
        filterLeads(
          withInvalid,
          { ...DEFAULT_LEAD_FILTERS, statuses: [LeadStatus.Invalid] },
          THRESHOLD
        )
      )
    ).toEqual(['closed'])
  })

  it('shows above-threshold leads behind the toggle', () => {
    expect(
      ids(
        filterLeads(
          leads,
          { ...DEFAULT_LEAD_FILTERS, showAboveThreshold: true },
          THRESHOLD
        )
      )
    ).toContain('above')
  })

  it('filters by vertical and kind', () => {
    expect(
      ids(
        filterLeads(
          leads,
          { ...DEFAULT_LEAD_FILTERS, vertical: 'dentist' },
          THRESHOLD
        )
      )
    ).toEqual(['green'])
    expect(
      ids(
        filterLeads(
          leads,
          { ...DEFAULT_LEAD_FILTERS, kind: LeadKind.Scored },
          THRESHOLD
        )
      )
    ).toEqual(['pitch', 'visited'])
  })

  it('matches a score range only against scored leads', () => {
    expect(
      ids(
        filterLeads(
          leads,
          { ...DEFAULT_LEAD_FILTERS, scoreMin: 40, scoreMax: 60 },
          THRESHOLD
        )
      )
    ).toEqual(['visited'])
    expect(
      ids(
        filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, scoreMax: 30 }, THRESHOLD)
      )
    ).toEqual(['pitch'])
  })

  it('shows unscored scored-kind leads by default', () => {
    const unscored = [makeLead({ id: 'unscored', score: null, pitch: null })]

    expect(ids(filterLeads(unscored, DEFAULT_LEAD_FILTERS, THRESHOLD))).toEqual(
      ['unscored']
    )
  })

  it('lets an explicit score range override above-threshold hiding', () => {
    expect(
      ids(
        filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, scoreMin: 85 }, THRESHOLD)
      )
    ).toEqual(['above'])
  })

  it('ignores not visited when statuses are chosen', () => {
    expect(
      ids(
        filterLeads(
          leads,
          {
            ...DEFAULT_LEAD_FILTERS,
            notVisited: true,
            statuses: [LeadStatus.Visited],
          },
          THRESHOLD
        )
      )
    ).toEqual(['visited'])
  })

  it('filters by status and not visited yet', () => {
    expect(
      ids(
        filterLeads(
          leads,
          { ...DEFAULT_LEAD_FILTERS, statuses: [LeadStatus.Visited] },
          THRESHOLD
        )
      )
    ).toEqual(['visited'])
    expect(
      ids(
        filterLeads(
          leads,
          { ...DEFAULT_LEAD_FILTERS, notVisited: true },
          THRESHOLD
        )
      )
    ).toEqual(['pitch', 'green'])
  })
})

describe('sortLeadsByPriority', () => {
  it('orders by score ascending, then reviews, with unscored leads last', () => {
    const sorted = sortLeadsByPriority([
      makeLead({ id: 'unscored-few', score: null, reviewCount: 1 }),
      makeLead({ id: 'score-50', score: 50 }),
      makeLead({ id: 'unscored-many', score: null, reviewCount: 100 }),
      makeLead({ id: 'score-20-few', score: 20, reviewCount: 5 }),
      makeLead({ id: 'score-20-many', score: 20, reviewCount: 50 }),
    ])

    expect(sorted.map(({ id }) => id)).toEqual([
      'score-20-many',
      'score-20-few',
      'score-50',
      'unscored-many',
      'unscored-few',
    ])
  })

  it('does not mutate its input', () => {
    const leads = [
      makeLead({ id: 'b', score: 2 }),
      makeLead({ id: 'a', score: 1 }),
    ]
    sortLeadsByPriority(leads)

    expect(leads[0]?.id).toBe('b')
  })
})

describe('getVerticals', () => {
  it('lists unique verticals in order, skipping empty ones', () => {
    expect(
      getVerticals([
        makeLead({ vertical: 'plumber' }),
        makeLead({ vertical: 'dentist' }),
        makeLead({ vertical: null }),
        makeLead({ vertical: 'plumber' }),
      ])
    ).toEqual(['dentist', 'plumber'])
  })
})

describe('getLatestRun', () => {
  it('picks the run with the latest ranAt', () => {
    expect(getLatestRun([])).toBeNull()
    expect(
      getLatestRun([
        makeRun({ id: 'old', ranAt: '2026-10-01T00:00:00.000Z' }),
        makeRun({ id: 'new', ranAt: '2026-11-30T00:00:00.000Z' }),
        makeRun({ id: 'mid', ranAt: '2026-11-01T00:00:00.000Z' }),
      ])?.id
    ).toBe('new')
  })
})

describe('countActiveFilters', () => {
  it('counts each active filter once', () => {
    expect(countActiveFilters(DEFAULT_LEAD_FILTERS)).toBe(0)
    expect(
      countActiveFilters({
        ...DEFAULT_LEAD_FILTERS,
        scoreMin: 1,
        scoreMax: 50,
        notVisited: true,
      })
    ).toBe(2)
  })
})

describe('createDiamondImage', () => {
  it('is opaque at the center and transparent in the corners', () => {
    const size = 32
    const { width, height, data } = createDiamondImage(size)
    const alphaAt = (x: number, y: number): number | undefined =>
      data[(y * size + x) * 4 + 3]

    expect([width, height, data.length]).toEqual([size, size, size * size * 4])
    expect(alphaAt(16, 16)).toBeGreaterThan(192)
    expect(alphaAt(0, 0)).toBe(0)
    expect(data[(16 * size + 16) * 4]).toBe(0)
  })
})
