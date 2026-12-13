import { GraphQLError } from 'graphql'
import {
  Arg,
  FieldResolver,
  ID,
  Mutation,
  Query,
  Resolver,
  Root,
} from 'type-graphql'

import type {
  DiscoveryRunRecord,
  LeadActivityRecord,
  LeadRecord,
  UserRecord,
} from '@/models'
import type { LeadService, UserService } from '@/services'

import {
  DiscoveryRun,
  Lead,
  LeadActivityEntry,
  LeadConversionImageInput,
  LeadConversionResult,
  LeadFilter,
  LeadFollowUpResult,
  LeadStatus,
  UserRole,
} from '@/graphql/schema'

// Dates are exposed as ISO strings, matching the rest of the schema
const toLead = ({
  createdAt,
  updatedAt,
  followUpAt,
  followUpEventId: _followUpEventId,
  ...lead
}: LeadRecord): Lead => ({
  ...lead,
  followUpAt: followUpAt?.toISOString() ?? null,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString(),
})

const toActivityEntry = ({
  id,
  status,
  note,
  followUpAt,
  createdAt,
}: LeadActivityRecord): LeadActivityEntry => ({
  id,
  status,
  note,
  followUpAt: followUpAt?.toISOString() ?? null,
  createdAt: createdAt.toISOString(),
})

const badInput = (message: string): GraphQLError =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

const parseFollowUpAt = (value: string): Date => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw badInput('Invalid follow up date')
  return date
}

// The event is written in the phone's time zone, so it must be one Google knows
const parseTimeZone = (value: string): string => {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone
  } catch {
    throw badInput('Invalid time zone')
  }
}

const toDiscoveryRun = ({
  ranAt,
  createdAt,
  ...run
}: DiscoveryRunRecord): DiscoveryRun => ({
  ...run,
  ranAt: ranAt.toISOString(),
  createdAt: createdAt.toISOString(),
})

// Admin only: leads are prospects, never shown to clients
@Resolver(() => Lead)
export class LeadResolver {
  constructor(
    private leadService: LeadService,
    private userService: UserService
  ) {}

  @Query(() => [Lead])
  async leads(
    @Arg('filter', () => LeadFilter, { nullable: true }) filter?: LeadFilter | null
  ): Promise<Lead[]> {
    await this.requireAdmin()
    const leads = await this.leadService.getLeads(filter)
    return leads.map(toLead)
  }

  @Query(() => [DiscoveryRun])
  async discoveryRuns(): Promise<DiscoveryRun[]> {
    await this.requireAdmin()
    const runs = await this.leadService.getDiscoveryRuns()
    return runs.map(toDiscoveryRun)
  }

  @Mutation(() => Lead)
  async setLeadStatus(
    @Arg('leadId', () => ID) leadId: string,
    @Arg('status', () => LeadStatus) status: LeadStatus,
    @Arg('note', () => String, { nullable: true }) note?: string
  ): Promise<Lead> {
    const currentUser = await this.requireAdmin()
    const lead = await this.leadService.setLeadStatus({
      leadId,
      status,
      note: note?.trim() || null,
      userId: currentUser.id,
    })
    return toLead(lead)
  }

  // Every query and mutation returning a Lead is admin-only, so this needs no check of its own
  @FieldResolver(() => String, { nullable: true })
  async screenshotUrl(@Root() lead: Lead): Promise<string | null> {
    return this.leadService.getScreenshotUrl(lead.screenshotFileId)
  }

  // One lead with its site content, which the list query leaves out
  @Query(() => Lead)
  async lead(@Arg('leadId', () => ID) leadId: string): Promise<Lead> {
    await this.requireAdmin()
    return toLead(await this.leadService.getLead(leadId))
  }

  @Mutation(() => LeadConversionResult)
  async convertLeadToProjectRequest(
    @Arg('leadId', () => ID) leadId: string,
    @Arg('images', () => [LeadConversionImageInput])
    images: LeadConversionImageInput[]
  ): Promise<LeadConversionResult> {
    const currentUser = await this.requireAdmin()
    const result = await this.leadService.convertLeadToProjectRequest({
      leadId,
      images,
      userId: currentUser.id,
    })
    return { lead: toLead(result.lead), failedImageUrls: result.failedImageUrls }
  }

  // Retryable: a failed send leaves the status alone and can be sent again
  @Mutation(() => Lead)
  async sendProjectRequestEmail(
    @Arg('leadId', () => ID) leadId: string,
    @Arg('email', () => String, { nullable: true }) email?: string | null
  ): Promise<Lead> {
    const currentUser = await this.requireAdmin()
    const lead = await this.leadService.sendProjectRequestEmail({
      leadId,
      email,
      userId: currentUser.id,
      userRole: currentUser.role,
    })
    return toLead(lead)
  }

  @Query(() => [LeadActivityEntry])
  async leadActivity(
    @Arg('leadId', () => ID) leadId: string
  ): Promise<LeadActivityEntry[]> {
    await this.requireAdmin()
    const activity = await this.leadService.getLeadActivity(leadId)
    return activity.map(toActivityEntry)
  }

  // Sets the follow up status and date, then tries Google Calendar
  @Mutation(() => LeadFollowUpResult)
  async scheduleLeadFollowUp(
    @Arg('leadId', () => ID) leadId: string,
    @Arg('followUpAt', () => String) followUpAt: string,
    @Arg('timeZone', () => String) timeZone: string,
    @Arg('note', () => String, { nullable: true }) note?: string
  ): Promise<LeadFollowUpResult> {
    const currentUser = await this.requireAdmin()
    const date = parseFollowUpAt(followUpAt)
    const zone = parseTimeZone(timeZone)
    const lead = await this.leadService.setLeadStatus({
      leadId,
      status: LeadStatus.FollowUp,
      note: note?.trim() || null,
      userId: currentUser.id,
      followUpAt: date,
    })
    return this.syncToCalendar(lead, currentUser, zone)
  }

  // Retries the calendar for a follow up already saved, e.g. after granting access
  @Mutation(() => LeadFollowUpResult)
  async syncLeadFollowUp(
    @Arg('leadId', () => ID) leadId: string,
    @Arg('timeZone', () => String) timeZone: string
  ): Promise<LeadFollowUpResult> {
    const currentUser = await this.requireAdmin()
    const zone = parseTimeZone(timeZone)
    const lead = await this.leadService.getLead(leadId)
    return this.syncToCalendar(lead, currentUser, zone)
  }

  private async syncToCalendar(
    lead: LeadRecord,
    currentUser: UserRecord,
    timeZone: string
  ): Promise<LeadFollowUpResult> {
    const result = await this.leadService.syncFollowUpToCalendar({
      lead,
      clerkUserId: currentUser.clerkId,
      timeZone,
    })
    return { lead: toLead(result.lead), calendarStatus: result.calendarStatus }
  }

  private async requireAdmin(): Promise<UserRecord> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return currentUser
  }
}
