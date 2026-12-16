import { and, eq, gte, inArray, lte, or } from 'drizzle-orm'
import { Buffer } from 'node:buffer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  DiscoveryRunExport,
  DiscoveryRunExportLead,
} from '@/libs/discovery'
import type { LeadSiteContent } from '@/models'

import {
  CalendarSyncStatus,
  FilePlacement,
  LeadKind,
  LeadStatus,
  ProjectFeature,
  ProjectType,
} from '@/graphql/schema'
import { db } from '@/libs/DB'
import { schemas } from '@/models'

import { LeadService } from './LeadService'

type Row = Record<string, unknown>

const RUN_ID = '0b9f0a52-6f3c-4a55-9d0e-2f1f8f6c7a11'
const LEAD_ID = '5d1c2b1e-8a47-4c1d-b0a5-6e4b9f3a2c10'

// Columns a re-scan must never write
const PROTECTED_COLUMNS = [
  'status',
  'screenshotFileId',
  'projectRequestId',
]

const lead = (
  placeId: string,
  overrides: Partial<DiscoveryRunExportLead> = {}
): DiscoveryRunExportLead => ({
  placeId,
  name: `Lead ${placeId}`,
  kind: LeadKind.Scored,
  vertical: 'plumber',
  phone: '(757) 555-0101',
  address: '1 Good St, Virginia Beach, VA',
  latitude: 36.85,
  longitude: -75.98,
  url: `https://${placeId}.example.com`,
  reviewCount: 42,
  rating: 4.6,
  score: 48.5,
  pitch: true,
  signals: {
    visual: 40,
    staticV2: 60,
    code: null,
    seo: 80,
    accessibility: 70,
    bestPractices: 90,
    performance: 35,
  },
  notes: '',
  platform: ['WordPress'],
  detectedFeatures: [
    { feature: ProjectFeature.Reviews, label: 'Reviews', detail: 'Elfsight' },
    { feature: ProjectFeature.Reviews, label: 'Reviews', detail: 'Google' },
  ],
  screenshotUrl: null,
  ...overrides,
})

const ingestSiteContent: LeadSiteContent = {
  capturedAt: '2026-12-10T12:00:00.000Z',
  siteName: 'Alpha Plumbing',
  headline: 'Fast, friendly plumbing',
  about: 'Family owned since 1998.',
  logoUrl: 'https://alpha.example.com/logo.svg',
  heroCandidates: ['https://alpha.example.com/hero.jpg'],
  images: [],
  brandColors: { primary: '#0044aa' },
  fonts: ['Inter'],
  nav: [{ label: 'About', url: 'https://alpha.example.com/about' }],
  socials: [{ platform: 'facebook', url: 'https://facebook.com/alpha' }],
  hours: 'Mo-Fr 08:00-17:00',
}

const runExport = (
  runId: string,
  leads: DiscoveryRunExportLead[]
): DiscoveryRunExport => ({
  version: 1,
  runId,
  city: 'Virginia Beach',
  state: 'VA',
  area: { kind: 'city', city: 'Virginia Beach', state: 'VA' },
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
    truncatedQueries: [],
    failedQueries: [],
  },
  leads,
})

// In-memory stand-in for the transaction. It applies the upsert the way Postgres runs
// LEAD_CONFLICT_SET: only the columns in `set` change, every expression sees the old row.
const createFakeDb = () => {
  const runs = new Map<string, Row>()
  const leadRows = new Map<string, Row>()
  const leadInserts: Row[][] = []
  const conflictSets: Row[] = []
  const state = { conflictedRunId: '' }

  const insertRun = (values: Row) => ({
    onConflictDoNothing: () => ({
      returning: async () => {
        const externalRunId = String(values.externalRunId)
        if (runs.has(externalRunId)) {
          state.conflictedRunId = externalRunId
          return []
        }
        const id = `run-${runs.size + 1}`
        runs.set(externalRunId, { ...values, id })
        return [{ id }]
      },
    }),
  })

  const upsertLeads = (values: Row[]) => ({
    onConflictDoUpdate: ({ set }: { set: Row }) => ({
      returning: async () => {
        leadInserts.push(values)
        conflictSets.push(set)
        return values.map((value) => {
          const placeId = String(value.placeId)
          const existing = leadRows.get(placeId)
          if (!existing) {
            leadRows.set(placeId, {
              status: LeadStatus.New,
              previousScore: null,
              ...value,
            })
            return { inserted: true }
          }
          const next: Row = { ...existing }
          for (const key of Object.keys(set)) {
            if (key in value) next[key] = value[key]
          }
          next.city = value.city ?? existing.city
          next.state = value.state ?? existing.state
          next.previousScore =
            existing.lastSeenRunId === value.lastSeenRunId
              ? existing.previousScore
              : existing.score
          leadRows.set(placeId, next)
          return { inserted: false }
        })
      },
    }),
  })

  const tx = {
    insert: (table: unknown) => ({
      values: (values: Row | Row[]) =>
        table === schemas.discoveryRuns && !Array.isArray(values)
          ? insertRun(values)
          : upsertLeads(Array.isArray(values) ? values : [values]),
    }),
    select: () => ({
      from: () => ({
        where: async () => {
          const run = runs.get(state.conflictedRunId)
          return run ? [{ id: run.id }] : []
        },
      }),
    }),
  }

  return { tx, runs, leadRows, leadInserts, conflictSets }
}

describe('LeadService.findKnownByPlaceIds', () => {
  const service = new LeadService()
  const where = vi.fn()

  beforeEach(() => {
    where.mockReset()
    const chain = {
      from: () => chain,
      innerJoin: () => chain,
      where,
    }
    vi.mocked(db.select).mockReturnValue(chain as never)
  })

  it('skips the query for an empty batch', async () => {
    await expect(service.findKnownByPlaceIds([])).resolves.toEqual([])
    expect(db.select).not.toHaveBeenCalled()
  })

  it('returns known leads with the last run time as ISO and nothing else', async () => {
    where.mockResolvedValue([
      {
        placeId: 'A',
        ranAt: new Date('2026-11-21T14:00:00.000Z'),
        score: 48.5,
        status: LeadStatus.Visited,
      },
    ])

    const result = await service.findKnownByPlaceIds(['A', 'unknown'])

    expect(result).toEqual([
      {
        placeId: 'A',
        lastScoredAt: '2026-11-21T14:00:00.000Z',
        score: 48.5,
        status: LeadStatus.Visited,
      },
    ])
  })

  it('returns an empty list when no id is known', async () => {
    where.mockResolvedValue([])

    await expect(service.findKnownByPlaceIds(['unknown'])).resolves.toEqual([])
  })
})

describe('LeadService.ingestRun', () => {
  const service = new LeadService()
  let fake: ReturnType<typeof createFakeDb>

  beforeEach(() => {
    fake = createFakeDb()
    vi.mocked(db.transaction).mockImplementation(async (cb) =>
      cb(fake.tx as never)
    )
  })

  it('counts each kind on the run from its leads', async (): Promise<void> => {
    await service.ingestRun(
      runExport('vb-kinds', [
        lead('S'),
        lead('G', { kind: LeadKind.Greenfield }),
        lead('D', { kind: LeadKind.DeadSite }),
        lead('P', { kind: LeadKind.ParkedDomain }),
        lead('F', { kind: LeadKind.SocialPage }),
        lead('U', { kind: LeadKind.Unreachable }),
      ]),
      null
    )

    expect(fake.runs.get('vb-kinds')).toMatchObject({
      leadCount: 6,
      greenfieldCount: 1,
      deadSiteCount: 1,
      parkedDomainCount: 1,
      socialPageCount: 1,
      unreachableCount: 1,
    })
    expect(fake.leadRows.get('P')).toMatchObject({
      kind: LeadKind.ParkedDomain,
    })
  })

  it('creates the run and its leads', async () => {
    const result = await service.ingestRun(
      runExport('vb-1', [lead('A'), lead('B', { kind: LeadKind.Greenfield })]),
      'user-1'
    )

    expect(result).toEqual({ runId: 'run-1', created: 2, updated: 0, skipped: 0 })
    expect(fake.runs.get('vb-1')).toMatchObject({
      pushedBy: 'user-1',
      leadCount: 2,
      greenfieldCount: 1,
      pitchThreshold: 81,
      maybeThreshold: 86,
      maybeCount: 10,
      schemaVersion: 1,
    })
    expect(fake.leadRows.get('A')).toMatchObject({
      firstSeenRunId: 'run-1',
      lastSeenRunId: 'run-1',
      city: 'Virginia Beach',
      notes: null,
      detectedFeatures: [ProjectFeature.Reviews],
    })
  })

  it('treats the same payload pushed twice as a no-op', async () => {
    const payload = runExport('vb-1', [lead('A'), lead('B')])
    await service.ingestRun(payload, null)
    const leadsAfterFirst = structuredClone([...fake.leadRows.entries()])

    const result = await service.ingestRun(payload, null)

    expect(result).toEqual({ runId: 'run-1', created: 0, updated: 0, skipped: 2 })
    expect(fake.runs.size).toBe(1)
    expect([...fake.leadRows.entries()]).toEqual(leadsAfterFirst)
    expect(fake.leadInserts).toHaveLength(1)
  })

  it('moves the old score to previous_score on a later run', async () => {
    await service.ingestRun(runExport('vb-1', [lead('A', { score: 48.5 })]), null)

    const result = await service.ingestRun(
      runExport('vb-2', [lead('A', { score: 62 }), lead('C')]),
      null
    )

    expect(result).toEqual({ runId: 'run-2', created: 1, updated: 1, skipped: 0 })
    expect(fake.leadRows.get('A')).toMatchObject({
      score: 62,
      previousScore: 48.5,
      firstSeenRunId: 'run-1',
      lastSeenRunId: 'run-2',
    })
    expect(fake.leadRows.get('C')).toMatchObject({ previousScore: null })
  })

  it('keeps status, file columns and the project request across runs', async () => {
    await service.ingestRun(runExport('vb-1', [lead('A')]), null)
    const visited = {
      status: LeadStatus.Visited,
      screenshotFileId: 'file-1',
      projectRequestId: 'request-1',
    }
    fake.leadRows.set('A', { ...fake.leadRows.get('A'), ...visited })

    await service.ingestRun(runExport('vb-2', [lead('A', { score: 70 })]), null)

    expect(fake.leadRows.get('A')).toMatchObject({ ...visited, score: 70 })

    const written = [
      ...fake.leadInserts.flat().flatMap(Object.keys),
      ...fake.conflictSets.flatMap(Object.keys),
    ]

    expect(written.filter((key) => PROTECTED_COLUMNS.includes(key))).toEqual([])
  })

  it('leaves a lead missing from a later run alone', async () => {
    await service.ingestRun(runExport('vb-1', [lead('A'), lead('B')]), null)
    const leadB = structuredClone(fake.leadRows.get('B'))

    await service.ingestRun(runExport('vb-2', [lead('A', { score: 10 })]), null)

    expect(fake.leadRows.get('B')).toEqual(leadB)
    expect(fake.leadRows.size).toBe(2)
  })

  it('skips repeated place ids within one run, keeping the last', async () => {
    const result = await service.ingestRun(
      runExport('vb-1', [lead('A', { name: 'First' }), lead('A', { name: 'Last' })]),
      null
    )

    expect(result).toEqual({ runId: 'run-1', created: 1, updated: 0, skipped: 1 })
    expect(fake.leadRows.get('A')).toMatchObject({ name: 'Last' })
  })

  it('upserts large runs in chunks', async () => {
    const leads = Array.from({ length: 1200 }, (_, index) => lead(`P${index}`))

    const result = await service.ingestRun(runExport('vb-1', leads), null)

    expect(fake.leadInserts.map((batch) => batch.length)).toEqual([500, 500, 200])
    expect(result.created).toBe(1200)
  })

  it('stores site content and has_logo from the push', async () => {
    await service.ingestRun(
      runExport('vb-1', [lead('A', { siteContent: ingestSiteContent, hasLogo: true })]),
      null
    )

    expect(fake.leadRows.get('A')).toMatchObject({
      siteContent: ingestSiteContent,
      hasLogo: true,
    })
  })

  it('stores null site content for a push without it', async () => {
    await service.ingestRun(runExport('vb-1', [lead('A')]), null)

    expect(fake.leadRows.get('A')).toMatchObject({
      siteContent: null,
      hasLogo: null,
    })
  })

  it('replaces site content and has_logo on a re-score', async () => {
    await service.ingestRun(
      runExport('vb-1', [
        lead('A', { siteContent: ingestSiteContent, hasLogo: true }),
        lead('B', { siteContent: ingestSiteContent, hasLogo: true }),
      ]),
      null
    )
    const rescored = {
      ...ingestSiteContent,
      headline: 'Now open on Sundays',
      socials: [],
    }

    await service.ingestRun(
      runExport('vb-2', [
        lead('A', { siteContent: rescored, hasLogo: false }),
        lead('B'),
      ]),
      null
    )

    expect(fake.leadRows.get('A')).toMatchObject({
      siteContent: rescored,
      hasLogo: false,
    })
    // Replaced, not merged: a re-score without content clears it
    expect(fake.leadRows.get('B')).toMatchObject({
      siteContent: null,
      hasLogo: null,
    })
    expect(Object.keys(fake.conflictSets[1] ?? {})).toEqual(
      expect.arrayContaining(['siteContent', 'hasLogo'])
    )
  })

  it('keeps stored site content when the run defers it to parts', async () => {
    await service.ingestRun(
      runExport('vb-1', [lead('A', { siteContent: ingestSiteContent })]),
      null
    )

    await service.ingestRun(
      { ...runExport('vb-2', [lead('A')]), siteContentDeferred: true },
      null
    )

    expect(fake.leadRows.get('A')).toMatchObject({ siteContent: ingestSiteContent })
    expect(Object.keys(fake.conflictSets[1] ?? {})).not.toContain('siteContent')
  })

  it('still clears site content when siteContentDeferred is false', async () => {
    await service.ingestRun(
      runExport('vb-1', [lead('A', { siteContent: ingestSiteContent })]),
      null
    )

    await service.ingestRun(
      { ...runExport('vb-2', [lead('A')]), siteContentDeferred: false },
      null
    )

    expect(fake.leadRows.get('A')).toMatchObject({ siteContent: null })
  })
})

// drizzle-orm's operators are mocked in tests/setup.ts, so these check which conditions are built
describe('LeadService.getLeads', () => {
  const service = new LeadService()
  const { leads } = schemas

  beforeEach(() => {
    const chain = {
      from: () => chain,
      where: () => chain,
      orderBy: async () => [],
    }
    vi.mocked(db.select).mockReturnValue(chain as never)
  })

  it('applies no condition without a filter', async () => {
    await service.getLeads()

    expect(and).toHaveBeenCalledWith()
  })

  it('treats a null filter as no filter', async () => {
    await service.getLeads(null)

    expect(and).toHaveBeenCalledWith()
  })

  it('rejects a malformed run id with BAD_USER_INPUT', async () => {
    await expect(service.getLeads({ runId: 'run-1' })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    })
  })

  it('ignores notVisited when status is set', async () => {
    await service.getLeads({
      status: [LeadStatus.FollowUp],
      notVisited: true,
    })

    expect(eq).not.toHaveBeenCalledWith(leads.status, LeadStatus.New)
    expect(vi.mocked(and).mock.calls[0]).toHaveLength(1)
  })

  it('turns every filter field into a condition', async () => {
    await service.getLeads({
      runId: RUN_ID,
      vertical: 'plumber',
      kind: LeadKind.Scored,
      scoreMin: 0,
      scoreMax: 80,
      status: [LeadStatus.New, LeadStatus.FollowUp],
    })

    expect(eq).toHaveBeenCalledWith(leads.firstSeenRunId, RUN_ID)
    expect(eq).toHaveBeenCalledWith(leads.lastSeenRunId, RUN_ID)
    expect(or).toHaveBeenCalledTimes(1)
    expect(eq).toHaveBeenCalledWith(leads.vertical, 'plumber')
    expect(eq).toHaveBeenCalledWith(leads.kind, LeadKind.Scored)
    expect(gte).toHaveBeenCalledWith(leads.score, 0)
    expect(lte).toHaveBeenCalledWith(leads.score, 80)
    expect(inArray).toHaveBeenCalledWith(leads.status, [
      LeadStatus.New,
      LeadStatus.FollowUp,
    ])
    expect(vi.mocked(and).mock.calls[0]).toHaveLength(6)
  })

  it('turns notVisited into status new when status is unset', async () => {
    await service.getLeads({ notVisited: true })

    expect(eq).toHaveBeenCalledWith(leads.status, LeadStatus.New)
    expect(vi.mocked(and).mock.calls[0]).toHaveLength(1)
  })

  it('ignores an empty status list and a false notVisited', async () => {
    await service.getLeads({ status: [], notVisited: false })

    expect(inArray).not.toHaveBeenCalled()
    expect(eq).not.toHaveBeenCalled()
    expect(and).toHaveBeenCalledWith()
  })
})

describe('LeadService.setLeadStatus', () => {
  const service = new LeadService()
  const returning = vi.fn()
  const set = vi.fn()
  const values = vi.fn()
  const lockRow = vi.fn()

  beforeEach(() => {
    lockRow.mockReset()
    lockRow.mockResolvedValue([{ id: LEAD_ID }])
    returning.mockReset()
    set.mockReset()
    values.mockReset()
    const tx = {
      select: () => ({
        from: () => ({
          where: () => ({ for: lockRow }),
        }),
      }),
      update: () => ({
        set: (changes: Row) => {
          set(changes)
          return { where: () => ({ returning }) }
        },
      }),
      insert: (table: unknown) => ({
        values: async (row: Row) => values(table, row),
      }),
    }
    vi.mocked(db.transaction).mockImplementation(async (callback) =>
      callback(tx as never))
  })

  const input = {
    leadId: LEAD_ID,
    status: LeadStatus.Pitched,
    note: 'Owner wants a quote',
    userId: 'admin-1',
  }

  it('updates the status and appends an activity row in one transaction', async () => {
    returning.mockResolvedValue([{ id: LEAD_ID, status: LeadStatus.Pitched }])

    const result = await service.setLeadStatus(input)

    expect(db.transaction).toHaveBeenCalledTimes(1)
    // Any status but follow up drops the follow up date and event
    expect(set).toHaveBeenCalledWith({
      status: LeadStatus.Pitched,
      followUpAt: null,
      followUpEventId: null,
      followUpEventUrl: null,
    })
    expect(lockRow).toHaveBeenCalledWith('update')
    expect(values).toHaveBeenCalledWith(schemas.leadActivity, {
      leadId: LEAD_ID,
      status: LeadStatus.Pitched,
      note: 'Owner wants a quote',
      followUpAt: null,
      createdBy: 'admin-1',
      createdAt: expect.any(Date),
    })
    expect(result).toEqual({ id: LEAD_ID, status: LeadStatus.Pitched })
  })

  it('leaves a lead alone when it already has a skipped status', async () => {
    const won = { id: LEAD_ID, status: LeadStatus.Won }
    lockRow.mockResolvedValue([won])

    const result = await service.setLeadStatus({
      ...input,
      status: LeadStatus.RequestSent,
      unlessStatusIn: [LeadStatus.Won],
    })

    expect(lockRow).toHaveBeenCalledWith('update')
    expect(set).not.toHaveBeenCalled()
    expect(values).not.toHaveBeenCalled()
    expect(result).toEqual(won)
  })

  it('stores the follow up date on the lead and its activity row', async () => {
    const followUpAt = new Date('2026-12-15T14:00:00.000Z')
    returning.mockResolvedValue([{ id: LEAD_ID, status: LeadStatus.FollowUp }])

    await service.setLeadStatus({
      ...input,
      status: LeadStatus.FollowUp,
      followUpAt,
    })

    expect(set).toHaveBeenCalledWith({ status: LeadStatus.FollowUp, followUpAt })
    expect(values).toHaveBeenCalledWith(
      schemas.leadActivity,
      expect.objectContaining({ status: LeadStatus.FollowUp, followUpAt })
    )
  })

  it('keeps the existing follow up date when a note is saved during follow up', async () => {
    returning.mockResolvedValue([{ id: LEAD_ID, status: LeadStatus.FollowUp }])

    await service.setLeadStatus({ ...input, status: LeadStatus.FollowUp })

    expect(set).toHaveBeenCalledWith({ status: LeadStatus.FollowUp })
  })

  it('throws not found and writes no activity for an unknown lead', async () => {
    lockRow.mockResolvedValue([])

    await expect(service.setLeadStatus(input)).rejects.toThrow('Lead not found')
    expect(values).not.toHaveBeenCalled()
  })

  it('throws not found for a malformed lead id without a transaction', async () => {
    await expect(
      service.setLeadStatus({ ...input, leadId: 'lead-1' })
    ).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } })
    expect(db.transaction).not.toHaveBeenCalled()
  })
})

describe('LeadService.syncFollowUpToCalendar', () => {
  const upsertEvent = vi.fn()
  const service = new LeadService({ upsertEvent } as never)
  const updateSet = vi.fn()
  const followUpAt = new Date('2026-12-15T14:00:00.000Z')
  const followUpLead = {
    id: LEAD_ID,
    name: 'Alpha Plumbing',
    phone: '(757) 555-0100',
    address: '1 Good St, Virginia Beach, VA',
    url: 'https://alpha.example.com',
    followUpAt,
    followUpEventId: null,
  } as never

  beforeEach(() => {
    upsertEvent.mockReset()
    updateSet.mockReset()
    vi.mocked(db.select).mockReturnValue({
      from: () => ({
        where: () => ({
          orderBy: () => ({ limit: async () => [{ note: 'Call after 2' }] }),
        }),
      }),
    } as never)
    vi.mocked(db.update).mockReturnValue({
      set: (changes: Row) => {
        updateSet(changes)
        return {
          where: () => ({
            returning: async () => [{ ...(followUpLead as Row), ...changes }],
          }),
        }
      },
    } as never)
  })

  it('writes the event and keeps its id and link on the lead', async () => {
    upsertEvent.mockResolvedValue({
      status: CalendarSyncStatus.Synced,
      eventId: 'evt-1',
      url: 'https://calendar.google.com/event?eid=1',
    })

    const result = await service.syncFollowUpToCalendar({
      lead: followUpLead,
      clerkUserId: 'user_1',
      timeZone: 'America/New_York',
    })

    expect(upsertEvent).toHaveBeenCalledWith('user_1', {
      eventId: null,
      summary: 'Follow up: Alpha Plumbing',
      description: expect.stringContaining('Call after 2'),
      location: '1 Good St, Virginia Beach, VA',
      start: followUpAt,
      timeZone: 'America/New_York',
    })
    expect(upsertEvent.mock.calls[0]?.[1].description).toContain(
      `/dashboard/leads?lead=${LEAD_ID}`
    )
    expect(updateSet).toHaveBeenCalledWith({
      followUpEventId: 'evt-1',
      followUpEventUrl: 'https://calendar.google.com/event?eid=1',
    })
    expect(result.calendarStatus).toBe(CalendarSyncStatus.Synced)
  })

  it('leaves the lead alone when Google needs access', async () => {
    upsertEvent.mockResolvedValue({ status: CalendarSyncStatus.NeedsAccess })

    const result = await service.syncFollowUpToCalendar({
      lead: followUpLead,
      clerkUserId: 'user_1',
      timeZone: 'America/New_York',
    })

    expect(updateSet).not.toHaveBeenCalled()
    expect(result).toEqual({
      lead: followUpLead,
      calendarStatus: CalendarSyncStatus.NeedsAccess,
    })
  })

  it('refuses a lead with no follow up date', async () => {
    await expect(
      service.syncFollowUpToCalendar({
        lead: { ...(followUpLead as Row), followUpAt: null } as never,
        clerkUserId: 'user_1',
        timeZone: 'America/New_York',
      })
    ).rejects.toMatchObject({ extensions: { code: 'NO_FOLLOW_UP' } })
    expect(upsertEvent).not.toHaveBeenCalled()
  })
})

describe('LeadService.convertLeadToProjectRequest', () => {
  const ADMIN_ID = 'admin-1'
  const REQUEST_ID = 'request-1'
  const storeProjectRequestImage = vi.fn()
  const service = new LeadService(
    undefined,
    () => ({ storeProjectRequestImage }) as never
  )
  const insertValues = vi.fn()
  const updateSet = vi.fn()
  const linkReturning = vi.fn()

  const siteContent = {
    capturedAt: '2026-12-10T12:00:00.000Z',
    siteName: 'Alpha Plumbing',
    headline: 'Fast, friendly plumbing',
    description: 'Licensed plumbers serving Virginia Beach',
    about: 'Family owned since 1998.',
    logoUrl: 'https://alpha.example.com/logo.png',
    heroCandidates: [
      'https://alpha.example.com/hero-1.jpg',
      'https://alpha.example.com/hero-2.jpg',
    ],
    images: [
      {
        url: 'https://alpha.example.com/van.jpg',
        kind: 'photo' as const,
        pageUrl: 'https://alpha.example.com/',
        order: 3,
      },
    ],
    brandColors: { primary: '#0044aa', accent: '#ffcc00' },
    fonts: ['Inter', 'Lora'],
    nav: [],
    footer: {
      phone: '(757) 555-0199',
      address: '9 Pipe Rd, Virginia Beach, VA',
    },
    socials: [{ platform: 'facebook', url: 'https://facebook.com/alpha' }],
    hours: 'Mo-Fr 08:00-17:00',
  }
  const [firstHero = ''] = siteContent.heroCandidates

  const leadRow = {
    id: LEAD_ID,
    placeId: 'place-1',
    name: 'Alpha Plumbing',
    vertical: 'plumber',
    phone: '(757) 555-0100',
    address: '1 Good St, Virginia Beach, VA',
    city: 'Virginia Beach',
    state: 'VA',
    url: 'https://alpha.example.com',
    kind: LeadKind.Scored,
    reviewCount: 42,
    rating: 4.6,
    score: 32.4,
    previousScore: 40,
    pitch: true,
    signals: { visual: 20, seo: 40, code: null },
    detectedFeatures: [ProjectFeature.Reviews, ProjectFeature.OnlineBooking],
    siteContent,
    projectRequestId: null,
  }

  const mockLead = (overrides: Row = {}): void => {
    const chain = {
      from: () => chain,
      where: async () => [{ ...leadRow, ...overrides }],
    }
    vi.mocked(db.select).mockReturnValue(chain as never)
  }

  const convert = (
    images: { url: string; placement: FilePlacement }[] = []
  ): ReturnType<LeadService['convertLeadToProjectRequest']> =>
    service.convertLeadToProjectRequest({
      leadId: LEAD_ID,
      images,
      userId: ADMIN_ID,
    })

  const insertedValues = (call = 0): Row => insertValues.mock.calls[call]?.[0]

  beforeEach(() => {
    mockLead()
    vi.mocked(db.query.projects.findMany).mockResolvedValue([])
    insertValues.mockReturnValue({
      returning: async () => [{ id: REQUEST_ID, projectName: 'Alpha Plumbing' }],
    })
    linkReturning.mockResolvedValue([
      { ...leadRow, projectRequestId: REQUEST_ID },
    ])
    updateSet.mockReturnValue({ where: () => ({ returning: linkReturning }) })
    vi.mocked(db.transaction).mockImplementation(async (cb) =>
      cb({
        insert: () => ({ values: insertValues }),
        update: () => ({ set: updateSet }),
      } as never))
    storeProjectRequestImage.mockResolvedValue({ id: 'file-1' })
  })

  it('maps the lead and its site content onto an unowned request', async () => {
    const result = await convert()

    expect(insertedValues()).toMatchObject({
      userId: null,
      contactEmail: null,
      createdBy: ADMIN_ID,
      claimToken: expect.any(String),
      projectName: 'Alpha Plumbing',
      title: 'Alpha Plumbing',
      projectType: ProjectType.Website,
      features: [ProjectFeature.Reviews, ProjectFeature.OnlineBooking],
      description: [
        'Fast, friendly plumbing',
        'Licensed plumbers serving Virginia Beach',
        'Family owned since 1998.',
        'Website for Alpha Plumbing, a plumber in Virginia Beach, VA. Current site: https://alpha.example.com',
      ].join('\n\n'),
      additionalInfo: [
        'Rating: 4.6 (42 reviews)',
        'Hours: Mo-Fr 08:00-17:00',
        'Phone: (757) 555-0199',
        'Address: 9 Pipe Rd, Virginia Beach, VA',
        'Socials: facebook https://facebook.com/alpha',
        'Brand colors: primary #0044aa, accent #ffcc00',
        'Fonts: Inter, Lora',
      ].join('\n'),
    })
    expect(updateSet).toHaveBeenCalledWith({ projectRequestId: REQUEST_ID })
    expect(result.lead.projectRequestId).toBe(REQUEST_ID)
    expect(result.failedImageUrls).toEqual([])
  })

  it('keeps the score, kind and signals off the request the client will read', async () => {
    await convert()

    expect(insertedValues().additionalInfo).not.toMatch(
      /lead discovery|score|pitch|kind|signals/i
    )
  })

  it('falls back to the template and the lead itself without site content', async () => {
    mockLead({ siteContent: null, detectedFeatures: null })

    await convert()

    expect(insertedValues()).toMatchObject({
      description:
        'Website for Alpha Plumbing, a plumber in Virginia Beach, VA. Current site: https://alpha.example.com',
      features: [],
      additionalInfo: expect.stringContaining('Phone: (757) 555-0100'),
    })
    expect(insertedValues().additionalInfo).not.toContain('Hours')
    expect(storeProjectRequestImage).not.toHaveBeenCalled()
  })

  it('stores each picked image with its placement', async () => {
    await convert([
      { url: siteContent.logoUrl, placement: FilePlacement.Logo },
      { url: firstHero, placement: FilePlacement.Hero },
      {
        url: 'https://alpha.example.com/van.jpg',
        placement: FilePlacement.Gallery,
      },
    ])

    expect(storeProjectRequestImage).toHaveBeenCalledTimes(3)
    expect(storeProjectRequestImage).toHaveBeenCalledWith({
      projectRequestId: REQUEST_ID,
      url: siteContent.logoUrl,
      placement: FilePlacement.Logo,
      uploadedBy: ADMIN_ID,
    })
    expect(storeProjectRequestImage).toHaveBeenCalledWith(
      expect.objectContaining({ url: firstHero, placement: FilePlacement.Hero })
    )
    expect(storeProjectRequestImage).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://alpha.example.com/van.jpg',
        placement: FilePlacement.Gallery,
      })
    )
  })

  it('rejects a URL that is not in the site content before creating anything', async () => {
    await expect(
      convert([
        {
          url: 'http://169.254.169.254/latest/meta-data',
          placement: FilePlacement.Gallery,
        },
      ])
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    expect(db.transaction).not.toHaveBeenCalled()
    expect(storeProjectRequestImage).not.toHaveBeenCalled()
  })

  it('rejects a placement other than logo, hero or gallery', async () => {
    await expect(
      convert([{ url: siteContent.logoUrl, placement: FilePlacement.Document }])
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
  })

  it('keeps the conversion and reports the images that failed', async () => {
    storeProjectRequestImage
      .mockResolvedValueOnce({ id: 'file-1' })
      .mockRejectedValueOnce(new Error('Image is larger than 5MB'))

    const result = await convert([
      { url: siteContent.logoUrl, placement: FilePlacement.Logo },
      { url: firstHero, placement: FilePlacement.Hero },
    ])

    expect(result.projectRequest.id).toBe(REQUEST_ID)
    expect(result.failedImageUrls).toEqual([firstHero])
  })

  it('refuses a lead that is already converted', async () => {
    mockLead({ projectRequestId: 'request-0' })

    await expect(convert()).rejects.toMatchObject({
      extensions: { code: 'ALREADY_CONVERTED' },
    })
    expect(db.transaction).not.toHaveBeenCalled()
  })

  it('refuses the losing side of a double submit, rolling back its request', async () => {
    linkReturning.mockResolvedValue([])

    await expect(convert()).rejects.toMatchObject({
      extensions: { code: 'ALREADY_CONVERTED' },
    })
    expect(storeProjectRequestImage).not.toHaveBeenCalled()
  })

  it('appends the city, then -2, when the name is taken', async () => {
    vi.mocked(db.query.projects.findMany).mockResolvedValue([
      { id: 'p1', projectName: 'Alpha Plumbing' },
    ] as never)
    await convert()

    expect(insertedValues(0).projectName).toBe('Alpha Plumbing Virginia Beach')

    vi.mocked(db.query.projects.findMany).mockResolvedValue([
      { id: 'p1', projectName: 'Alpha Plumbing' },
      { id: 'p2', projectName: 'Alpha Plumbing Virginia Beach' },
    ] as never)
    await convert()

    expect(insertedValues(1).projectName).toBe(
      'Alpha Plumbing Virginia Beach-2'
    )
  })
})

describe('LeadService.storeLeadScreenshot', () => {
  const uploadFile = vi.fn()
  const deleteFile = vi.fn()
  const service = new LeadService(
    undefined,
    () => ({ uploadFile, deleteFile }) as never
  )
  const insertValues = vi.fn()
  const updateSet = vi.fn()
  const deleteWhere = vi.fn()
  const lockedRow = vi.fn()

  const store = (): ReturnType<LeadService['storeLeadScreenshot']> =>
    service.storeLeadScreenshot({
      leadId: LEAD_ID,
      buffer: Buffer.from('webp-bytes'),
      contentType: 'image/webp',
      extension: 'webp',
    })

  beforeEach(() => {
    uploadFile.mockReset().mockResolvedValue(undefined)
    deleteFile.mockReset().mockResolvedValue(undefined)
    insertValues.mockReset().mockImplementation((values: Row) => ({
      returning: async () => [{ id: 'file-new', ...values }],
    }))
    updateSet.mockReset().mockReturnValue({ where: async () => [] })
    deleteWhere.mockReset().mockReturnValue({
      returning: async () => [
        { id: 'file-old', filePath: `leads/${LEAD_ID}/screenshot-1.png` },
      ],
    })
    lockedRow.mockReset().mockResolvedValue([{ screenshotFileId: null }])
    vi.mocked(db.transaction).mockImplementation(async (cb) =>
      cb({
        select: () => ({
          from: () => ({ where: () => ({ for: lockedRow }) }),
        }),
        insert: () => ({ values: insertValues }),
        update: () => ({ set: updateSet }),
        delete: () => ({ where: deleteWhere }),
      } as never))
  })

  it('uploads to leads/<leadId>/screenshot and links an admin-only file', async () => {
    const file = await store()

    const [key, buffer, contentType] = uploadFile.mock.calls[0] ?? []

    expect(key).toMatch(new RegExp(`^leads/${LEAD_ID}/screenshot-[0-9a-f-]{36}\\.webp$`))
    expect(buffer).toEqual(Buffer.from('webp-bytes'))
    expect(contentType).toBe('image/webp')
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: null,
        uploadedBy: null,
        placement: FilePlacement.Other,
        isClientVisible: false,
        filePath: key,
        contentType: 'image/webp',
        fileSize: 10,
      })
    )
    expect(updateSet).toHaveBeenCalledWith({ screenshotFileId: 'file-new' })
    expect(deleteWhere).not.toHaveBeenCalled()
    expect(deleteFile).not.toHaveBeenCalled()
    expect(file.id).toBe('file-new')
  })

  it('replaces the old screenshot and deletes its row and object', async () => {
    lockedRow.mockResolvedValue([{ screenshotFileId: 'file-old' }])

    await store()

    expect(updateSet).toHaveBeenCalledWith({ screenshotFileId: 'file-new' })
    expect(deleteWhere).toHaveBeenCalledTimes(1)
    expect(deleteFile).toHaveBeenCalledWith(`leads/${LEAD_ID}/screenshot-1.png`)
  })

  it('throws when deleting the old object fails', async () => {
    lockedRow.mockResolvedValue([{ screenshotFileId: 'file-old' }])
    deleteFile.mockRejectedValue(new Error('R2 down'))

    await expect(store()).rejects.toThrow('R2 down')
    expect(updateSet).toHaveBeenCalledWith({ screenshotFileId: 'file-new' })
  })

  it('removes the new object when the database write fails', async () => {
    insertValues.mockReturnValue({
      returning: async () => {
        throw new Error('db down')
      },
    })

    await expect(store()).rejects.toThrow('db down')

    const [key] = uploadFile.mock.calls[0] ?? []

    expect(deleteFile).toHaveBeenCalledWith(key)
  })

  it('throws not found for a lead that no longer exists', async () => {
    lockedRow.mockResolvedValue([])

    await expect(store()).rejects.toThrow('Lead not found')
  })
})

describe('LeadService.storeSiteContent', () => {
  const service = new LeadService()
  const { leads } = schemas
  const updateSet = vi.fn()
  // Place ids that have a lead last seen by RUN_ID
  const inRun = new Set(['A', 'B'])
  let currentPlaceId = ''

  beforeEach(() => {
    vi.mocked(eq).mockClear()
    vi.mocked(eq).mockImplementation(((column: unknown, value: unknown) => {
      if (column === leads.placeId) currentPlaceId = String(value)
      return { column, value }
    }) as never)
    updateSet.mockReset().mockReturnValue({
      where: () => ({
        returning: async () =>
          inRun.has(currentPlaceId) ? [{ placeId: currentPlaceId }] : [],
      }),
    })
    vi.mocked(db.transaction).mockImplementation(async (cb) =>
      cb({ update: () => ({ set: updateSet }) } as never))
  })

  afterEach(() => {
    vi.mocked(eq).mockReset()
  })

  it('replaces site content on leads the run last saw and reports the rest', async () => {
    const result = await service.storeSiteContent(RUN_ID, {
      leads: [
        { placeId: 'A', siteContent: ingestSiteContent },
        { placeId: 'B', siteContent: { ...ingestSiteContent, headline: 'B' } },
        { placeId: 'Z', siteContent: ingestSiteContent },
      ],
    })

    expect(result).toEqual({ updated: 2, missingPlaceIds: ['Z'] })
    expect(updateSet).toHaveBeenCalledTimes(3)
    expect(updateSet.mock.calls[0]?.[0]).toMatchObject({ siteContent: ingestSiteContent })
    expect(updateSet.mock.calls[1]?.[0]).toMatchObject({
      siteContent: { ...ingestSiteContent, headline: 'B' },
    })
    expect(eq).toHaveBeenCalledWith(leads.lastSeenRunId, RUN_ID)
    expect(eq).not.toHaveBeenCalledWith(leads.firstSeenRunId, RUN_ID)

    // Never the visit history
    for (const [values] of updateSet.mock.calls) {
      for (const column of PROTECTED_COLUMNS) expect(values).not.toHaveProperty(column)
    }
  })

  it('writes a place listed twice once, with its last entry', async () => {
    await service.storeSiteContent(RUN_ID, {
      leads: [
        { placeId: 'A', siteContent: { ...ingestSiteContent, headline: 'first' } },
        { placeId: 'A', siteContent: ingestSiteContent },
      ],
    })

    expect(updateSet).toHaveBeenCalledTimes(1)
    expect(updateSet.mock.calls[0]?.[0]).toMatchObject({ siteContent: ingestSiteContent })
  })
})

describe('LeadService.findLeadInRun', () => {
  const service = new LeadService()
  const { leads } = schemas

  beforeEach(() => {
    vi.mocked(eq).mockClear()
    vi.mocked(or).mockClear()
    const chain = {
      from: () => chain,
      where: () => chain,
      limit: async () => [],
    }
    vi.mocked(db.select).mockReturnValue(chain as never)
  })

  it('only matches the run that last saw the lead', async () => {
    await expect(service.findLeadInRun(RUN_ID, 'place-1')).resolves.toBeNull()

    expect(eq).toHaveBeenCalledWith(leads.placeId, 'place-1')
    expect(eq).toHaveBeenCalledWith(leads.lastSeenRunId, RUN_ID)
    expect(eq).not.toHaveBeenCalledWith(leads.firstSeenRunId, RUN_ID)
  })
})

describe('LeadService.sendProjectRequestEmail', () => {
  const REQUEST_ID = 'request-1'
  const sendClaimEmailToContact = vi.fn()
  const service = new LeadService(undefined, undefined, {
    sendClaimEmailToContact,
  } as never)
  const updateSet = vi.fn()
  const setLeadStatus = vi.spyOn(service, 'setLeadStatus')

  const mockLead = (overrides: Row = {}): void => {
    const chain = {
      from: () => chain,
      where: async () => [
        {
          id: LEAD_ID,
          email: null,
          projectRequestId: REQUEST_ID,
          status: LeadStatus.Pitched,
          ...overrides,
        },
      ],
    }
    vi.mocked(db.select).mockReturnValue(chain as never)
  }

  const send = (
    email?: string | null
  ): ReturnType<LeadService['sendProjectRequestEmail']> =>
    service.sendProjectRequestEmail({
      leadId: LEAD_ID,
      email,
      userId: 'admin-1',
      userRole: 'admin',
    })

  beforeEach(() => {
    sendClaimEmailToContact.mockReset()
    sendClaimEmailToContact.mockResolvedValue({ id: REQUEST_ID })
    updateSet.mockReset()
    updateSet.mockReturnValue({ where: async () => [] })
    vi.mocked(db.update).mockReturnValue({ set: updateSet } as never)
    setLeadStatus.mockReset()
    setLeadStatus.mockResolvedValue({
      id: LEAD_ID,
      status: LeadStatus.RequestSent,
    } as never)
    mockLead()
  })

  it('refuses with no typed email and none on the lead', async () => {
    await expect(send('  ')).rejects.toMatchObject({
      extensions: { code: 'NO_EMAIL' },
    })
    expect(sendClaimEmailToContact).not.toHaveBeenCalled()
    expect(setLeadStatus).not.toHaveBeenCalled()
  })

  it('refuses a lead that was never converted', async () => {
    mockLead({ projectRequestId: null, email: 'owner@shop.com' })

    await expect(send()).rejects.toMatchObject({
      extensions: { code: 'NOT_CONVERTED' },
    })
    expect(sendClaimEmailToContact).not.toHaveBeenCalled()
  })

  it('sends to the lead email and moves it to request_sent', async () => {
    mockLead({ email: 'owner@shop.com' })

    const result = await send()

    expect(updateSet).not.toHaveBeenCalled()
    expect(sendClaimEmailToContact).toHaveBeenCalledWith(
      REQUEST_ID,
      'owner@shop.com',
      'admin'
    )
    expect(setLeadStatus).toHaveBeenCalledWith({
      leadId: LEAD_ID,
      status: LeadStatus.RequestSent,
      note: 'Project request emailed to owner@shop.com',
      userId: 'admin-1',
      // A claim straight from the email may already have won the lead
      unlessStatusIn: [LeadStatus.Won],
    })
    expect(result).toMatchObject({ status: LeadStatus.RequestSent })
  })

  it('saves a typed email on the lead and sends to it', async () => {
    mockLead({ email: 'old@shop.com' })

    await send(' New@Shop.com ')

    expect(updateSet).toHaveBeenCalledWith({ email: 'new@shop.com' })
    expect(sendClaimEmailToContact).toHaveBeenCalledWith(
      REQUEST_ID,
      'new@shop.com',
      'admin'
    )
  })

  it('rejects a malformed typed email before saving or sending', async () => {
    await expect(send('not-an-email')).rejects.toMatchObject({
      extensions: { code: 'INVALID_EMAIL' },
    })
    expect(updateSet).not.toHaveBeenCalled()
    expect(sendClaimEmailToContact).not.toHaveBeenCalled()
  })

  it('leaves the status unchanged when the send fails, and a retry sends again', async () => {
    mockLead({ email: 'owner@shop.com' })
    sendClaimEmailToContact.mockRejectedValueOnce(
      new Error('Failed to send claim email: boom')
    )

    await expect(send()).rejects.toThrow('boom')
    expect(setLeadStatus).not.toHaveBeenCalled()

    await send()

    expect(sendClaimEmailToContact).toHaveBeenCalledTimes(2)
    expect(setLeadStatus).toHaveBeenCalledTimes(1)
  })
})
