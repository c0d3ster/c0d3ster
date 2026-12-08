import type { SQL } from 'drizzle-orm'

import { and, asc, desc, eq, gte, inArray, lte, or, sql } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'

import type { LeadFilter } from '@/graphql/schema'
import type {
  DiscoveryRunExport,
  DiscoveryRunExportLead,
} from '@/libs/discovery'
import type {
  DiscoveryRunRecord,
  LeadActivityRecord,
  LeadRecord,
} from '@/models'

import { WEBSITE_URL } from '@/constants'
import { CalendarSyncStatus, LeadKind, LeadStatus } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import { schemas } from '@/models'

import type { CalendarEventResult } from './GoogleCalendarService'

import { GoogleCalendarService } from './GoogleCalendarService'

export type KnownLead = {
  placeId: string
  // The last run that saw the lead, as ISO 8601
  lastScoredAt: string
  score: number | null
  status: LeadStatus
}

type IngestRunResult = {
  runId: string
  created: number
  updated: number
  skipped: number
}

type LeadInsert = typeof schemas.leads.$inferInsert

// ~20 params per lead keeps a chunk far below Postgres' 65535 bind parameter limit
const LEAD_CHUNK_SIZE = 500

const { leads } = schemas

// Columns a re-scan refreshes. Never status, activity, file columns or project_request_id: those
// belong to the visit history a re-scan must keep. Postgres evaluates every SET expression against
// the old row, so previous_score reads the score and last_seen_run_id from before this run.
const LEAD_CONFLICT_SET = {
  name: sql`excluded.name`,
  vertical: sql`excluded.vertical`,
  phone: sql`excluded.phone`,
  address: sql`excluded.address`,
  city: sql`coalesce(excluded.city, ${leads.city})`,
  state: sql`coalesce(excluded.state, ${leads.state})`,
  url: sql`excluded.url`,
  latitude: sql`excluded.latitude`,
  longitude: sql`excluded.longitude`,
  kind: sql`excluded.kind`,
  reviewCount: sql`excluded.review_count`,
  rating: sql`excluded.rating`,
  previousScore: sql`case when ${leads.lastSeenRunId} <> excluded.last_seen_run_id then ${leads.score} else ${leads.previousScore} end`,
  score: sql`excluded.score`,
  pitch: sql`excluded.pitch`,
  signals: sql`excluded.signals`,
  detectedFeatures: sql`excluded.detected_features`,
  notes: sql`excluded.notes`,
  lastSeenRunId: sql`excluded.last_seen_run_id`,
  updatedAt: sql`now()`,
}

const blankToNull = (value: string): string | null =>
  value.trim() === '' ? null : value

// A payload listing a place twice would make one upsert hit the same row twice, which Postgres
// rejects. The last entry wins.
const uniqueByPlaceId = (
  runLeads: DiscoveryRunExportLead[]
): DiscoveryRunExportLead[] => [
  ...new Map(runLeads.map((lead) => [lead.placeId, lead])).values(),
]

const toLeadInsert = (
  lead: DiscoveryRunExportLead,
  payload: DiscoveryRunExport,
  runId: string
): LeadInsert => ({
  placeId: lead.placeId,
  name: lead.name,
  vertical: blankToNull(lead.vertical),
  phone: blankToNull(lead.phone),
  address: blankToNull(lead.address),
  city: blankToNull(payload.city),
  state: blankToNull(payload.state),
  url: lead.url,
  latitude: lead.latitude,
  longitude: lead.longitude,
  kind: lead.kind,
  reviewCount: lead.reviewCount,
  rating: lead.rating,
  score: lead.score,
  pitch: lead.pitch,
  signals: lead.signals,
  detectedFeatures: [
    ...new Set(lead.detectedFeatures.map(({ feature }) => feature)),
  ],
  notes: blankToNull(lead.notes),
  firstSeenRunId: runId,
  lastSeenRunId: runId,
})

const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size))

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Postgres rejects a malformed uuid with a raw 22P02, so check before querying
const isUuid = (value: string): boolean => UUID_PATTERN.test(value)

// One condition per set filter field; an empty status list doesn't filter.
// notVisited means status new, so it only applies when status is unset.
const leadFilterConditions = (filter: LeadFilter): (SQL | undefined)[] => {
  const conditions: (SQL | undefined)[] = []
  if (filter.runId) {
    if (!isUuid(filter.runId)) {
      throw new GraphQLError('Invalid run id', {
        extensions: { code: 'BAD_USER_INPUT' },
      })
    }
    // There is no per-run membership table, so a lead seen only in a middle run isn't matched
    conditions.push(
      or(
        eq(leads.firstSeenRunId, filter.runId),
        eq(leads.lastSeenRunId, filter.runId)
      )
    )
  }
  if (filter.vertical) conditions.push(eq(leads.vertical, filter.vertical))
  if (filter.kind) conditions.push(eq(leads.kind, filter.kind))
  if (filter.scoreMin != null) {
    conditions.push(gte(leads.score, filter.scoreMin))
  }
  if (filter.scoreMax != null) {
    conditions.push(lte(leads.score, filter.scoreMax))
  }
  if (filter.status?.length) {
    conditions.push(inArray(leads.status, filter.status))
  }
  if (filter.notVisited && !filter.status?.length) {
    conditions.push(eq(leads.status, LeadStatus.New))
  }
  return conditions
}

type SetLeadStatusInput = {
  leadId: string
  status: LeadStatus
  note: string | null
  userId: string
  // Only kept with the follow up status; any other status clears it
  followUpAt?: Date | null
}

type SyncFollowUpInput = {
  lead: LeadRecord
  clerkUserId: string
  timeZone: string
}

const ACTIVITY_LIMIT = 50

const notFound = (): GraphQLError =>
  new GraphQLError('Lead not found', { extensions: { code: 'NOT_FOUND' } })

const getAppUrl = (): string =>
  (Env.NEXT_PUBLIC_APP_URL ?? `https://${WEBSITE_URL}`).replace(/\/$/, '')

// Everything needed at the door, so the event works without opening the site
const toFollowUpDescription = (lead: LeadRecord, note: string | null): string =>
  [
    note,
    lead.phone && `Phone: ${lead.phone}`,
    lead.address && `Address: ${lead.address}`,
    lead.url && `Website: ${lead.url}`,
    `Lead: ${getAppUrl()}/dashboard/leads?lead=${lead.id}`,
  ]
    .filter(Boolean)
    .join('\n')

const BEARER_PREFIX = 'Bearer '

export class LeadService {
  constructor(
    private calendarService: GoogleCalendarService = new GoogleCalendarService()
  ) {}

  /**
   * Check an `Authorization: Bearer <token>` header against DISCOVERY_INGEST_TOKEN in constant time.
   * Fails closed: an unset token rejects every request.
   */
  verifyIngestToken(header: string | null): boolean {
    const expected = Env.DISCOVERY_INGEST_TOKEN
    if (!expected || !header?.startsWith(BEARER_PREFIX)) {
      return false
    }
    const provided = Buffer.from(header.slice(BEARER_PREFIX.length).trim())
    const secret = Buffer.from(expected)
    // timingSafeEqual throws on unequal lengths
    if (provided.length !== secret.length) {
      return false
    }
    return timingSafeEqual(provided, secret)
  }

  /**
   * Look up which place ids are already leads, so the-modernizer can skip re-scoring them.
   * Unknown ids are left out of the result.
   */
  async findKnownByPlaceIds(placeIds: string[]): Promise<KnownLead[]> {
    if (placeIds.length === 0) {
      return []
    }
    const rows = await db
      .select({
        placeId: leads.placeId,
        ranAt: schemas.discoveryRuns.ranAt,
        score: leads.score,
        status: leads.status,
      })
      .from(leads)
      .innerJoin(
        schemas.discoveryRuns,
        eq(leads.lastSeenRunId, schemas.discoveryRuns.id)
      )
      .where(inArray(leads.placeId, [...new Set(placeIds)]))

    return rows.map(({ placeId, ranAt, score, status }) => ({
      placeId,
      lastScoredAt: ranAt.toISOString(),
      score,
      status,
    }))
  }

  /**
   * Every lead matching the filter, best prospects (lowest score) first. Not paginated: a city
   * is a few hundred leads and the map needs all of them.
   */
  async getLeads(filter?: LeadFilter | null): Promise<LeadRecord[]> {
    return db
      .select()
      .from(leads)
      .where(and(...leadFilterConditions(filter ?? {})))
      .orderBy(sql`${leads.score} asc nulls last`, asc(leads.name))
  }

  async getDiscoveryRuns(): Promise<DiscoveryRunRecord[]> {
    return db
      .select()
      .from(schemas.discoveryRuns)
      .orderBy(desc(schemas.discoveryRuns.ranAt))
  }

  /**
   * Append a lead_activity row and move leads.status to match, in one transaction.
   */
  async setLeadStatus({
    leadId,
    status,
    note,
    userId,
    followUpAt = null,
  }: SetLeadStatusInput): Promise<LeadRecord> {
    const isFollowUp = status === LeadStatus.FollowUp
    if (!isUuid(leadId)) {
      throw new GraphQLError('Lead not found', {
        extensions: { code: 'NOT_FOUND' },
      })
    }
    return db.transaction(async (tx) => {
      // Lock the row so overlapping changes apply in order and the newest activity matches status
      const [locked] = await tx
        .select({ id: leads.id })
        .from(leads)
        .where(eq(leads.id, leadId))
        .for('update')
      if (!locked) {
        throw new GraphQLError('Lead not found', {
          extensions: { code: 'NOT_FOUND' },
        })
      }
      const [lead] = await tx
        .update(leads)
        .set(
          isFollowUp
            ? // A note saved during follow up keeps the existing date
              { status, ...(followUpAt ? { followUpAt } : {}) }
            : // Moving on drops the date; the calendar event stays where it is
              {
                status,
                followUpAt: null,
                followUpEventId: null,
                followUpEventUrl: null,
              }
        )
        .where(eq(leads.id, leadId))
        .returning()
      if (!lead) {
        throw new GraphQLError('Lead not found', {
          extensions: { code: 'NOT_FOUND' },
        })
      }
      // Taken after the lock, not the transaction's now(), so it orders with the status write
      await tx.insert(schemas.leadActivity).values({
        leadId,
        status,
        note,
        followUpAt: isFollowUp ? followUpAt : null,
        createdBy: userId,
        createdAt: new Date(),
      })
      return lead
    })
  }

  /**
   * Status changes and notes for one lead, newest first.
   */
  async getLeadActivity(leadId: string): Promise<LeadActivityRecord[]> {
    if (!isUuid(leadId)) throw notFound()
    return db
      .select()
      .from(schemas.leadActivity)
      .where(eq(schemas.leadActivity.leadId, leadId))
      .orderBy(desc(schemas.leadActivity.createdAt))
      .limit(ACTIVITY_LIMIT)
  }

  async getLead(leadId: string): Promise<LeadRecord> {
    if (!isUuid(leadId)) throw notFound()
    const [lead] = await db
      .select()
      .from(schemas.leads)
      .where(eq(schemas.leads.id, leadId))
    if (!lead) throw notFound()
    return lead
  }

  /**
   * Put the lead's follow up on the user's Google Calendar, updating the event it already has.
   * Calendar trouble never fails the follow up itself; the status says what happened.
   */
  async syncFollowUpToCalendar({
    lead,
    clerkUserId,
    timeZone,
  }: SyncFollowUpInput): Promise<{
    lead: LeadRecord
    calendarStatus: CalendarSyncStatus
  }> {
    if (!lead.followUpAt) {
      throw new GraphQLError('This lead has no follow up date', {
        extensions: { code: 'NO_FOLLOW_UP' },
      })
    }
    const [latest] = await db
      .select({ note: schemas.leadActivity.note })
      .from(schemas.leadActivity)
      .where(eq(schemas.leadActivity.leadId, lead.id))
      .orderBy(desc(schemas.leadActivity.createdAt))
      .limit(1)

    const result: CalendarEventResult = await this.calendarService.upsertEvent(
      clerkUserId,
      {
        eventId: lead.followUpEventId,
        summary: `Follow up: ${lead.name}`,
        description: toFollowUpDescription(lead, latest?.note ?? null),
        location: lead.address,
        start: lead.followUpAt,
        timeZone,
      }
    )
    if (result.status !== CalendarSyncStatus.Synced) {
      return { lead, calendarStatus: result.status }
    }
    const [updated] = await db
      .update(schemas.leads)
      .set({ followUpEventId: result.eventId, followUpEventUrl: result.url })
      .where(eq(schemas.leads.id, lead.id))
      .returning()
    return { lead: updated ?? lead, calendarStatus: result.status }
  }

  /**
   * Store a discovery run and upsert its leads on Google place_id. Re-pushing a run is a no-op.
   */
  async ingestRun(
    payload: DiscoveryRunExport,
    pushedBy: string | null
  ): Promise<IngestRunResult> {
    const runLeads = uniqueByPlaceId(payload.leads)
    const countKind = (kind: LeadKind): number =>
      runLeads.filter((lead) => lead.kind === kind).length

    const result = await db.transaction(async (tx) => {
      const [run] = await tx
        .insert(schemas.discoveryRuns)
        .values({
          externalRunId: payload.runId,
          city: blankToNull(payload.city),
          state: blankToNull(payload.state),
          area: payload.area,
          ranAt: new Date(payload.ranAt),
          pitchThreshold: Math.round(payload.pitchThreshold),
          maybeThreshold: Math.round(payload.maybeThreshold),
          schemaVersion: payload.version,
          leadCount: runLeads.length,
          pitchCount: payload.coverage.pitchCount,
          maybeCount: payload.coverage.maybeCount,
          // Each kind is counted from the run's leads. The payload's unreachableCount sums dead
          // sites, parked domains, social pages and blocked sites, which are kinds of their own
          greenfieldCount: countKind(LeadKind.Greenfield),
          deadSiteCount: countKind(LeadKind.DeadSite),
          parkedDomainCount: countKind(LeadKind.ParkedDomain),
          socialPageCount: countKind(LeadKind.SocialPage),
          unreachableCount: countKind(LeadKind.Unreachable),
          foundCount: payload.coverage.foundCount,
          filteredCount: payload.coverage.filteredCount,
          skippedKnownCount: payload.coverage.skippedKnownCount,
          truncatedQueries: payload.coverage.truncatedQueries,
          pushedBy,
        })
        .onConflictDoNothing({ target: schemas.discoveryRuns.externalRunId })
        .returning({ id: schemas.discoveryRuns.id })

      if (!run) {
        const [existing] = await tx
          .select({ id: schemas.discoveryRuns.id })
          .from(schemas.discoveryRuns)
          .where(eq(schemas.discoveryRuns.externalRunId, payload.runId))
        if (!existing) {
          throw new Error(`Discovery run ${payload.runId} conflicted but was not found`)
        }
        return {
          runId: existing.id,
          created: 0,
          updated: 0,
          skipped: payload.leads.length,
        }
      }

      let created = 0
      for (const batch of chunk(runLeads, LEAD_CHUNK_SIZE)) {
        const rows = await tx
          .insert(leads)
          .values(batch.map((lead) => toLeadInsert(lead, payload, run.id)))
          .onConflictDoUpdate({ target: leads.placeId, set: LEAD_CONFLICT_SET })
          // xmax is 0 only on a freshly inserted row
          .returning({ inserted: sql<boolean>`(xmax = 0)` })
        created += rows.filter(({ inserted }) => inserted).length
      }

      return {
        runId: run.id,
        created,
        updated: runLeads.length - created,
        skipped: payload.leads.length - runLeads.length,
      }
    })

    logger.info('Ingested discovery run', {
      externalRunId: payload.runId,
      ...result,
    })
    return result
  }
}
