import { and, eq, gte, inArray, lte, or } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  DiscoveryRunExport,
  DiscoveryRunExportLead,
} from '@/libs/discovery'

import {
  CalendarSyncStatus,
  LeadKind,
  LeadStatus,
  ProjectFeature,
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
  'logoFileId',
  'heroFileId',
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
      logoFileId: 'file-2',
      heroFileId: 'file-3',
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
