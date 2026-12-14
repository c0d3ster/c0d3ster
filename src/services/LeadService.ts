import type { SQL } from 'drizzle-orm'

import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { Buffer } from 'node:buffer'
import { randomUUID, timingSafeEqual } from 'node:crypto'

import type { LeadFilter } from '@/graphql/schema'
import type {
  DiscoveryRunExport,
  DiscoveryRunExportLead,
  SiteContentPart,
} from '@/libs/discovery'
import type {
  DiscoveryRunRecord,
  FileRecord,
  LeadActivityRecord,
  LeadRecord,
  LeadSiteContent,
  ProjectRequestRecord,
} from '@/models'

import { WEBSITE_URL } from '@/constants'
import {
  CalendarSyncStatus,
  FilePlacement,
  LeadKind,
  LeadStatus,
  ProjectType,
} from '@/graphql/schema'
import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import { schemas } from '@/models'
import { hasSlugConflict } from '@/utils/Project'

import type { CalendarEventResult } from './GoogleCalendarService'

import { FileService } from './FileService'
import { GoogleCalendarService } from './GoogleCalendarService'
import {
  generateClaimToken,
  parseContactEmail,
  ProjectRequestService,
} from './ProjectRequestService'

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

type StoreSiteContentResult = {
  updated: number
  // Place ids this run isn't the latest to have seen (or never saw), left untouched
  missingPlaceIds: string[]
}

type LeadInsert = typeof schemas.leads.$inferInsert

// ~20 params per lead keeps a chunk far below Postgres' 65535 bind parameter limit
const LEAD_CHUNK_SIZE = 500

const { leads } = schemas

// Columns a re-scan refreshes. Never status, activity, screenshot_file_id or project_request_id: those
// belong to the visit history a re-scan must keep. Postgres evaluates every SET expression against
// the old row, so previous_score reads the score and last_seen_run_id from before this run.
const BASE_LEAD_CONFLICT_SET = {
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
  hasLogo: sql`excluded.has_logo`,
  lastSeenRunId: sql`excluded.last_seen_run_id`,
  updatedAt: sql`now()`,
}

// Site content is replaced, not merged: a re-score without it clears the old one. A run pushed with
// its content deferred to parts leaves it alone, since the parts are what fill it in.
const leadConflictSet = (
  siteContentDeferred: boolean
): typeof BASE_LEAD_CONFLICT_SET & { siteContent?: SQL } =>
  siteContentDeferred
    ? BASE_LEAD_CONFLICT_SET
    : { ...BASE_LEAD_CONFLICT_SET, siteContent: sql`excluded.site_content` }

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
  siteContent: lead.siteContent ?? null,
  hasLogo: lead.hasLogo ?? null,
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
  // Leave the lead as it is when it already has one of these statuses (checked under the row
  // lock). Lets an automatic move skip a lead that has since moved on, e.g. to won by a claim
  unlessStatusIn?: LeadStatus[]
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

type LeadImagePick ={ url: string; placement: FilePlacement }

type StoreScreenshotInput = {
  leadId: string
  buffer: Buffer
  contentType: string
  extension: string
}

type ConvertLeadInput = {
  leadId: string
  images: LeadImagePick[]
  userId: string
}

type SendProjectRequestEmailInput = {
  leadId: string
  // Typed in the sheet; falls back to the lead's own email
  email?: string | null
  userId: string
  userRole: string
}

type LeadConversion = {
  lead: LeadRecord
  projectRequest: ProjectRequestRecord
  failedImageUrls: string[]
}

const CONVERSION_PLACEMENTS = new Set<FilePlacement>([
  FilePlacement.Logo,
  FilePlacement.Hero,
  FilePlacement.Gallery,
])

// Suffixes tried after the city on a name collision: -2, -3, ...
const MAX_NAME_SUFFIX = 20

const badInput = (message: string): GraphQLError =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

const alreadyConverted = (): GraphQLError =>
  new GraphQLError('This lead has already been converted', {
    extensions: { code: 'ALREADY_CONVERTED' },
  })

// Every image URL discovery found on the site; conversion downloads nothing else
const siteImageUrls = (content: LeadSiteContent | null): Set<string> =>
  new Set(
    content
      ? [
          content.logoUrl,
          content.faviconUrl,
          ...content.heroCandidates,
          ...content.images.map(({ url }) => url),
        ].filter((url): url is string => Boolean(url))
      : []
  )

const validateImagePicks = (
  lead: LeadRecord,
  images: LeadImagePick[]
): LeadImagePick[] => {
  const allowed = siteImageUrls(lead.siteContent)
  const picks = [...new Map(images.map((image) => [image.url, image])).values()]
  for (const { url, placement } of picks) {
    if (!CONVERSION_PLACEMENTS.has(placement)) {
      throw badInput('Images can only be placed as logo, hero or gallery')
    }
    if (!allowed.has(url)) {
      throw badInput(`Not an image from this lead's site: ${url}`)
    }
    if (!/^https?:\/\//i.test(url)) {
      throw badInput(`Only http and https images can be copied: ${url}`)
    }
  }
  return picks
}

const nameCandidates = ({ name, city }: LeadRecord): string[] => {
  const withCity = city ? `${name} ${city}` : name
  const suffixed = Array.from(
    { length: MAX_NAME_SUFFIX - 1 },
    (_, index) => `${withCity}-${index + 2}`
  )
  return [...new Set([name, withCity, ...suffixed])]
}

const formatLocation = ({ city, state }: LeadRecord): string =>
  [city, state].filter(Boolean).join(', ')

// The site's own words first, then what discovery knows about the business
const toRequestDescription = (lead: LeadRecord): string => {
  const location = formatLocation(lead)
  const template = [
    `Website for ${lead.name}${lead.vertical ? `, a ${lead.vertical}` : ''}${location ? ` in ${location}` : ''}.`,
    lead.url ? `Current site: ${lead.url}` : 'No current website.',
  ].join(' ')
  const content = lead.siteContent
  return [content?.headline, content?.description, content?.about, template]
    .filter(Boolean)
    .join('\n\n')
}

const formatSignals = (lead: LeadRecord): string | null => {
  const entries = Object.entries(lead.signals ?? {}).filter(
    ([, value]) => value != null
  )
  if (entries.length === 0) return null
  return `Signals: ${entries.map(([key, value]) => `${key} ${value}`).join(', ')}`
}

const toAdditionalInfo = (lead: LeadRecord): string => {
  const content = lead.siteContent
  const colors = content?.brandColors
  const scoreLine =
    lead.score == null
      ? null
      : `Score: ${lead.score}${lead.previousScore == null ? '' : ` (was ${lead.previousScore})`}${lead.pitch ? ', pitch' : ''}`
  return [
    'From lead discovery',
    scoreLine,
    `Kind: ${lead.kind}`,
    lead.rating == null
      ? null
      : `Rating: ${lead.rating} (${lead.reviewCount} reviews)`,
    formatSignals(lead),
    content?.hours && `Hours: ${content.hours}`,
    (content?.footer?.phone ?? lead.phone) &&
      `Phone: ${content?.footer?.phone ?? lead.phone}`,
    (content?.footer?.address ?? lead.address) &&
      `Address: ${content?.footer?.address ?? lead.address}`,
    content?.socials.length &&
      `Socials: ${content.socials.map(({ platform, url }) => `${platform} ${url}`).join(', ')}`,
    colors &&
      `Brand colors: ${Object.entries(colors)
        .filter(([, value]) => value)
        .map(([key, value]) => `${key} ${value}`)
        .join(', ')}`,
    content?.fonts.length && `Fonts: ${content.fonts.join(', ')}`,
  ]
    .filter(Boolean)
    .join('\n')
}

export class LeadService {
  constructor(
    private calendarService: GoogleCalendarService = new GoogleCalendarService(),
    // Lazy: FileService throws without R2 env vars, and only images and screenshots need it
    private getFileService: () => FileService = () => new FileService(),
    private projectRequestService: ProjectRequestService = new ProjectRequestService()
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
    unlessStatusIn = [],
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
        .select()
        .from(leads)
        .where(eq(leads.id, leadId))
        .for('update')
      if (!locked) {
        throw new GraphQLError('Lead not found', {
          extensions: { code: 'NOT_FOUND' },
        })
      }
      if (unlessStatusIn.includes(locked.status)) return locked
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
   * Admin only (checked by the resolver). Create an unowned project request pre-filled from the
   * lead, link it on the lead, then copy the picked site images into R2 as the request's files.
   * A failed image doesn't undo the conversion; its URL comes back in failedImageUrls.
   */
  async convertLeadToProjectRequest({
    leadId,
    images,
    userId,
  }: ConvertLeadInput): Promise<LeadConversion> {
    const lead = await this.getLead(leadId)
    if (lead.projectRequestId) throw alreadyConverted()
    const picks = validateImagePicks(lead, images)
    const projectName = await this.pickProjectName(lead)

    const { projectRequest, linkedLead } = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(schemas.projectRequests)
        .values({
          userId: null,
          contactEmail: null,
          claimToken: generateClaimToken(),
          createdBy: userId,
          projectName,
          title: projectName,
          description: toRequestDescription(lead),
          projectType: ProjectType.Website,
          features: lead.detectedFeatures ?? [],
          additionalInfo: toAdditionalInfo(lead),
        })
        .returning()
      if (!created) {
        throw new GraphQLError('Failed to create project request', {
          extensions: { code: 'CREATION_FAILED' },
        })
      }
      // Conditional, so a double submit rolls back its request instead of making a second one
      const [linked] = await tx
        .update(leads)
        .set({ projectRequestId: created.id })
        .where(and(eq(leads.id, leadId), isNull(leads.projectRequestId)))
        .returning()
      if (!linked) throw alreadyConverted()
      return { projectRequest: created, linkedLead: linked }
    })

    const failedImageUrls = await this.copyImages(projectRequest.id, picks, userId)
    logger.info('Converted lead to project request', {
      leadId,
      projectRequestId: projectRequest.id,
      images: picks.length,
      failedImages: failedImageUrls.length,
    })
    return { lead: linkedLead, projectRequest, failedImageUrls }
  }

  /**
   * Admin only. Email the converted lead's project request to the typed address or the lead's
   * own, then move the lead to request_sent. A typed address is saved on the lead before
   * sending, so it is kept for a retry; the status only moves once the email went out.
   */
  async sendProjectRequestEmail({
    leadId,
    email,
    userId,
    userRole,
  }: SendProjectRequestEmailInput): Promise<LeadRecord> {
    const lead = await this.getLead(leadId)
    if (!lead.projectRequestId) {
      throw new GraphQLError('Convert this lead before sending its request', {
        extensions: { code: 'NOT_CONVERTED' },
      })
    }
    const typed = email?.trim() ? parseContactEmail(email) : null
    const to = typed ?? lead.email
    if (!to) {
      throw new GraphQLError('Add an email address to send the request to', {
        extensions: { code: 'NO_EMAIL' },
      })
    }
    if (typed && typed !== lead.email) {
      await db.update(leads).set({ email: typed }).where(eq(leads.id, leadId))
    }

    await this.projectRequestService.sendClaimEmailToContact(
      lead.projectRequestId,
      to,
      userRole
    )
    // The owner may claim straight from the email before this runs; a won lead stays won
    return this.setLeadStatus({
      leadId,
      status: LeadStatus.RequestSent,
      note: `Project request emailed to ${to}`,
      userId,
      unlessStatusIn: [LeadStatus.Won],
    })
  }

  private async pickProjectName(lead: LeadRecord): Promise<string> {
    const existing = await db.query.projects.findMany({
      columns: { id: true, projectName: true },
    })
    const name = nameCandidates(lead).find(
      (candidate) => !hasSlugConflict(candidate, existing)
    )
    if (!name) {
      throw new GraphQLError('A project with this name already exists', {
        extensions: { code: 'DUPLICATE_SLUG' },
      })
    }
    return name
  }

  private async copyImages(
    projectRequestId: string,
    picks: LeadImagePick[],
    userId: string
  ): Promise<string[]> {
    if (picks.length === 0) return []
    const fileService = this.getFileService()
    const results = await Promise.allSettled(
      picks.map(({ url, placement }) =>
        fileService.storeProjectRequestImage({
          projectRequestId,
          url,
          placement,
          uploadedBy: userId,
        }))
    )
    return picks.flatMap(({ url }, index) => {
      const result = results[index]
      if (result?.status !== 'rejected') return []
      logger.warn('Lead image copy failed', {
        projectRequestId,
        url,
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      })
      return [url]
    })
  }

  /**
   * A run by our id or the-modernizer's runId (push-run knows its own), or null.
   */
  async findRun(runRef: string): Promise<DiscoveryRunRecord | null> {
    const { discoveryRuns } = schemas
    const [run] = await db
      .select()
      .from(discoveryRuns)
      .where(
        isUuid(runRef)
          ? or(eq(discoveryRuns.id, runRef), eq(discoveryRuns.externalRunId, runRef))
          : eq(discoveryRuns.externalRunId, runRef)
      )
      .limit(1)
    return run ?? null
  }

  /**
   * The lead with this place id if this run is the last to have seen it, or null. Only the latest
   * run counts, so re-pushing an older run's assets can't overwrite a newer screenshot.
   */
  async findLeadInRun(runId: string, placeId: string): Promise<LeadRecord | null> {
    const [lead] = await db
      .select()
      .from(leads)
      .where(and(eq(leads.placeId, placeId), eq(leads.lastSeenRunId, runId)))
      .limit(1)
    return lead ?? null
  }

  /**
   * Upload a lead's homepage screenshot to R2 as an admin-only file and link it on the lead,
   * replacing (and deleting) the one it had. A failed delete of the old object is logged and thrown, not
   * swallowed; the new screenshot is already linked by then.
   */
  async storeLeadScreenshot({
    leadId,
    buffer,
    contentType,
    extension,
  }: StoreScreenshotInput): Promise<FileRecord> {
    const fileService = this.getFileService()
    const fileName = `screenshot.${extension}`
    const key = `leads/${leadId}/screenshot-${randomUUID()}.${extension}`
    await fileService.uploadFile(key, buffer, contentType, { leadId })

    const { file, replaced } = await db
      .transaction(async (tx) => {
        // Lock the lead so two uploads at once can't both replace the same old file
        const [locked] = await tx
          .select({ screenshotFileId: leads.screenshotFileId })
          .from(leads)
          .where(eq(leads.id, leadId))
          .for('update')
        if (!locked) throw notFound()
        const [created] = await tx
          .insert(schemas.files)
          .values({
            projectId: null,
            fileName,
            originalFileName: fileName,
            contentType,
            fileSize: buffer.length,
            filePath: key,
            uploadedBy: null,
            isClientVisible: false,
            description: 'Lead homepage screenshot',
            placement: FilePlacement.Other,
          })
          .returning()
        if (!created) throw new Error('Failed to save the screenshot file record')
        await tx
          .update(leads)
          .set({ screenshotFileId: created.id })
          .where(eq(leads.id, leadId))
        const [old] = locked.screenshotFileId
          ? await tx
              .delete(schemas.files)
              .where(eq(schemas.files.id, locked.screenshotFileId))
              .returning()
          : []
        return { file: created, replaced: old ?? null }
      })
      .catch(async (error: unknown) => {
        // No row points at the new object, so remove it rather than leave an orphan
        await fileService.deleteFile(key).catch((deleteError: unknown) =>
          logger.error('Failed to delete an orphaned lead screenshot', {
            error: deleteError,
            key,
          }))
        throw error
      })

    // After the commit, so the lead never points at a deleted object
    if (replaced) {
      await fileService.deleteFile(replaced.filePath).catch((deleteError: unknown) => {
        // The old row is already gone, so log the key to make the orphan recoverable
        logger.error('Failed to delete a replaced lead screenshot', {
          error: deleteError,
          key: replaced.filePath,
          leadId,
        })
        throw deleteError
      })
    }
    logger.info('Stored lead screenshot', { leadId, key, replaced: Boolean(replaced) })
    return file
  }

  /**
   * A presigned download URL for the lead's screenshot, or null when it has none.
   */
  async getScreenshotUrl(screenshotFileId: string | null | undefined): Promise<string | null> {
    if (!screenshotFileId) return null
    const file = await db.query.files.findFirst({
      where: eq(schemas.files.id, screenshotFileId),
    })
    if (!file) return null
    return this.getFileService().generatePresignedDownloadUrl(file.filePath)
  }

  /**
   * Store site content sent apart from the run push, for runs too big for one request. Each entry
   * replaces the lead's site_content, but only on leads this run is the latest to have seen, so
   * re-pushing an older run can't overwrite newer content. Re-sending a part just writes it again.
   */
  async storeSiteContent(
    runId: string,
    part: SiteContentPart
  ): Promise<StoreSiteContentResult> {
    // A place listed twice keeps its last entry, like the run push
    const entries = [
      ...new Map(part.leads.map((entry) => [entry.placeId, entry])).values(),
    ]
    const updatedPlaceIds = await db.transaction(async (tx) => {
      const found = new Set<string>()
      for (const { placeId, siteContent } of entries) {
        const rows = await tx
          .update(leads)
          .set({ siteContent, updatedAt: new Date() })
          .where(and(eq(leads.placeId, placeId), eq(leads.lastSeenRunId, runId)))
          .returning({ placeId: leads.placeId })
        if (rows.length > 0) found.add(placeId)
      }
      return found
    })
    const missingPlaceIds = entries
      .map(({ placeId }) => placeId)
      .filter((placeId) => !updatedPlaceIds.has(placeId))
    logger.info('Stored discovery site content', {
      runId,
      updated: updatedPlaceIds.size,
      missing: missingPlaceIds.length,
    })
    return { updated: updatedPlaceIds.size, missingPlaceIds }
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
          .onConflictDoUpdate({ target: leads.placeId, set: leadConflictSet(payload.siteContentDeferred === true),
          })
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
