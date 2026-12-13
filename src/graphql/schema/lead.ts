import {
  Field,
  Float,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from 'type-graphql'

import { FilePlacement } from './files'
import { ProjectFeature } from './project'

// Matches the-modernizer's LEAD_KINDS. dead_site: the listed site doesn't load (DNS, connection,
// TLS or an error status). parked_domain: the domain resolves to a parking or for-sale page.
// social_page: the listed website is a social profile. unreachable: a bot check or rate limit
// answered, so the site may be fine.
export enum LeadKind {
  Scored = 'scored',
  Greenfield = 'greenfield',
  DeadSite = 'dead_site',
  ParkedDomain = 'parked_domain',
  SocialPage = 'social_page',
  Unreachable = 'unreachable',
}

// request_sent: converted and the project request email went out; becomes
// won once the owner signs up and claims the request
export enum LeadStatus {
  New = 'new',
  Visited = 'visited',
  Pitched = 'pitched',
  FollowUp = 'follow_up',
  RequestSent = 'request_sent',
  Won = 'won',
  NotInterested = 'not_interested',
  DoNotContact = 'do_not_contact',
  // Closed, a duplicate, or part of another business: not a real prospect
  Invalid = 'invalid',
  // A real business the admin judged not worth pitching
  Pass = 'pass',
}

// What happened when a follow up was sent to Google Calendar
export enum CalendarSyncStatus {
  Synced = 'synced',
  // Signed in with Google, but calendar access has not been granted yet
  NeedsAccess = 'needs_access',
  // No Google account on this user
  NotConnected = 'not_connected',
  Failed = 'failed',
}

registerEnumType(LeadKind, {
  name: 'LeadKind',
  description: 'How a discovered lead was classified by its latest run',
})

registerEnumType(LeadStatus, {
  name: 'LeadStatus',
  description: 'Outreach status of a lead',
})

registerEnumType(CalendarSyncStatus, {
  name: 'CalendarSyncStatus',
  description: 'Result of sending a lead follow up to Google Calendar',
})

// Latest per-signal score breakdown; a signal the run could not measure is null
@ObjectType('LeadSignals')
export class LeadSignals {
  @Field(() => Float, { nullable: true })
  visual?: number | null

  @Field(() => Float, { nullable: true })
  staticV2?: number | null

  @Field(() => Float, { nullable: true })
  code?: number | null

  @Field(() => Float, { nullable: true })
  seo?: number | null

  @Field(() => Float, { nullable: true })
  accessibility?: number | null

  @Field(() => Float, { nullable: true })
  bestPractices?: number | null

  @Field(() => Float, { nullable: true })
  performance?: number | null
}

@ObjectType('LeadSiteImage')
export class LeadSiteImage {
  @Field(() => String)
  url!: string

  @Field(() => String, { nullable: true })
  alt?: string | null

  // logo, icon or photo
  @Field(() => String)
  kind!: string
}

@ObjectType('LeadSiteSocial')
export class LeadSiteSocial {
  @Field(() => String)
  platform!: string

  @Field(() => String)
  url!: string
}

// CSS colors as the site declared them
@ObjectType('LeadBrandColors')
export class LeadBrandColors {
  @Field(() => String)
  primary!: string

  @Field(() => String, { nullable: true })
  secondary?: string | null

  @Field(() => String, { nullable: true })
  accent?: string | null

  @Field(() => String, { nullable: true })
  background?: string | null

  @Field(() => String, { nullable: true })
  text?: string | null
}

// The parts of the-modernizer's LeadSiteContent the UI reads; the column holds all of it
@ObjectType('LeadSiteContent')
export class LeadSiteContent {
  @Field(() => String)
  siteName!: string

  @Field(() => String, { nullable: true })
  tagline?: string | null

  @Field(() => String, { nullable: true })
  headline?: string | null

  @Field(() => String, { nullable: true })
  description?: string | null

  @Field(() => String, { nullable: true })
  about?: string | null

  @Field(() => String, { nullable: true })
  logoUrl?: string | null

  @Field(() => [String])
  heroCandidates!: string[]

  @Field(() => [LeadSiteImage])
  images!: LeadSiteImage[]

  @Field(() => LeadBrandColors, { nullable: true })
  brandColors?: LeadBrandColors | null

  @Field(() => [LeadSiteSocial])
  socials!: LeadSiteSocial[]

  @Field(() => String, { nullable: true })
  hours?: string | null
}

@ObjectType('Lead')
export class Lead {
  @Field(() => ID)
  id!: string

  @Field(() => String)
  placeId!: string

  @Field(() => String)
  name!: string

  @Field(() => String, { nullable: true })
  vertical?: string | null

  @Field(() => String, { nullable: true })
  phone?: string | null

  @Field(() => String, { nullable: true })
  address?: string | null

  @Field(() => String, { nullable: true })
  city?: string | null

  @Field(() => String, { nullable: true })
  state?: string | null

  @Field(() => String, { nullable: true })
  email?: string | null

  // Null for greenfield leads
  @Field(() => String, { nullable: true })
  url?: string | null

  @Field(() => Float, { nullable: true })
  latitude?: number | null

  @Field(() => Float, { nullable: true })
  longitude?: number | null

  @Field(() => LeadKind)
  kind!: LeadKind

  @Field(() => Int)
  reviewCount!: number

  @Field(() => Float, { nullable: true })
  rating?: number | null

  // 0 to 100, lower is a better prospect
  @Field(() => Float, { nullable: true })
  score?: number | null

  @Field(() => Float, { nullable: true })
  previousScore?: number | null

  @Field(() => Boolean, { nullable: true })
  pitch?: boolean | null

  @Field(() => LeadSignals, { nullable: true })
  signals?: LeadSignals | null

  @Field(() => [ProjectFeature], { nullable: true })
  detectedFeatures?: ProjectFeature[] | null

  @Field(() => String, { nullable: true })
  notes?: string | null

  @Field(() => Boolean, { nullable: true })
  hasLogo?: boolean | null

  // Up to 32KB each, so the list query leaves it out
  @Field(() => LeadSiteContent, { nullable: true })
  siteContent?: LeadSiteContent | null

  // Admin-only file; the lead query resolves screenshotUrl from it
  @Field(() => ID, { nullable: true })
  screenshotFileId?: string | null

  // Presigned R2 URL, valid for an hour. Resolved per lead, so the list query leaves it out
  @Field(() => String, { nullable: true })
  screenshotUrl?: string | null

  @Field(() => LeadStatus)
  status!: LeadStatus

  @Field(() => ID)
  firstSeenRunId!: string

  @Field(() => ID)
  lastSeenRunId!: string

  @Field(() => ID, { nullable: true })
  projectRequestId?: string | null

  // Set while the status is follow up
  @Field(() => String, { nullable: true })
  followUpAt?: string | null

  // Google Calendar event for the follow up, once synced
  @Field(() => String, { nullable: true })
  followUpEventUrl?: string | null

  @Field(() => String)
  createdAt!: string

  @Field(() => String)
  updatedAt!: string
}

// One status change or note, newest first
@ObjectType('LeadActivityEntry')
export class LeadActivityEntry {
  @Field(() => ID)
  id!: string

  @Field(() => LeadStatus)
  status!: LeadStatus

  @Field(() => String, { nullable: true })
  note?: string | null

  @Field(() => String, { nullable: true })
  followUpAt?: string | null

  @Field(() => String)
  createdAt!: string
}

// An image to copy into R2 when converting, picked from the lead's site content
@InputType('LeadConversionImageInput')
export class LeadConversionImageInput {
  @Field(() => String)
  url!: string

  // logo, hero or gallery
  @Field(() => FilePlacement)
  placement!: FilePlacement
}

@ObjectType('LeadConversionResult')
export class LeadConversionResult {
  // projectRequestId is set on it
  @Field(() => Lead)
  lead!: Lead

  // Picked images that couldn't be downloaded; the request exists without them
  @Field(() => [String])
  failedImageUrls!: string[]
}

@ObjectType('LeadFollowUpResult')
export class LeadFollowUpResult {
  @Field(() => Lead)
  lead!: Lead

  @Field(() => CalendarSyncStatus)
  calendarStatus!: CalendarSyncStatus
}

@ObjectType('DiscoveryRun')
export class DiscoveryRun {
  @Field(() => ID)
  id!: string

  // the-modernizer runId
  @Field(() => String)
  externalRunId!: string

  @Field(() => String, { nullable: true })
  city?: string | null

  @Field(() => String, { nullable: true })
  state?: string | null

  @Field(() => String)
  ranAt!: string

  @Field(() => Int)
  pitchThreshold!: number

  @Field(() => Int)
  schemaVersion!: number

  @Field(() => Int)
  leadCount!: number

  @Field(() => Int)
  pitchCount!: number

  // Composites from pitchThreshold up to this are maybes
  @Field(() => Int)
  maybeThreshold!: number

  @Field(() => Int)
  maybeCount!: number

  @Field(() => Int)
  greenfieldCount!: number

  @Field(() => Int)
  deadSiteCount!: number

  @Field(() => Int)
  parkedDomainCount!: number

  @Field(() => Int)
  socialPageCount!: number

  // Blocked by a bot check, so the site may be fine
  @Field(() => Int)
  unreachableCount!: number

  @Field(() => Int)
  foundCount!: number

  @Field(() => Int)
  filteredCount!: number

  @Field(() => Int)
  skippedKnownCount!: number

  // Queries that hit the Places 60-result cap
  @Field(() => [String])
  truncatedQueries!: string[]

  @Field(() => Float, { nullable: true })
  costUsd?: number | null

  @Field(() => String)
  createdAt!: string
}

// Every set field narrows the result; unset fields don't filter
@InputType('LeadFilter')
export class LeadFilter {
  // Leads first or last seen in this run. Leads seen only in a run between those two aren't
  // matched: there is no per-run membership table.
  @Field(() => ID, { nullable: true })
  runId?: string

  @Field(() => String, { nullable: true })
  vertical?: string

  @Field(() => LeadKind, { nullable: true })
  kind?: LeadKind

  @Field(() => Float, { nullable: true })
  scoreMin?: number

  @Field(() => Float, { nullable: true })
  scoreMax?: number

  @Field(() => [LeadStatus], { nullable: true })
  status?: LeadStatus[]

  // Shorthand for status new; ignored when status is set
  @Field(() => Boolean, { nullable: true })
  notVisited?: boolean
}
