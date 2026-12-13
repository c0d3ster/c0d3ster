import {
  boolean,
  decimal,
  doublePrecision,
  index,
  integer,
  json,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

import type { ProjectFeature } from '@/graphql/schema'

import { LeadStatus } from '@/graphql/schema'

import { leadKindEnum, leadStatusEnum } from './enums'
import { files } from './files'
import { projectRequests } from './projects'
import { users } from './users'

// the-modernizer's SearchArea: the area a discovery run searched
type SearchArea =
  | { kind: 'city'; city: string; state: string }
  | { kind: 'zips'; zips: string[] }
  | {
      kind: 'circle'
      center: { latitude: number; longitude: number }
      radiusMeters: number
    }
  | { kind: 'boundary'; type: 'place' | 'zcta'; geoid: string; name: string }

// Latest per-signal score breakdown from a run
type LeadSignals = Partial<
  Record<
    | 'visual'
    | 'staticV2'
    | 'code'
    | 'seo'
    | 'accessibility'
    | 'bestPractices'
    | 'performance',
    number | null
  >
>

type SiteImage = {
  url: string
  alt?: string
  width?: number
  height?: number
  kind: 'logo' | 'icon' | 'photo'
  pageUrl: string
  // Order on its page, from the top
  order: number
}

type NavItem = {
  label: string
  url: string
  children?: NavItem[]
}

// the-modernizer's LeadSiteContent (#20): what inspection found on the business's own site.
// Image URLs are the originals; conversion copies the picked ones into R2.
export type LeadSiteContent = {
  capturedAt: string
  siteName: string
  tagline?: string
  description?: string
  headline?: string
  about?: string
  logoUrl?: string
  faviconUrl?: string
  heroCandidates: string[]
  images: SiteImage[]
  brandColors?: {
    primary: string
    secondary?: string
    accent?: string
    background?: string
    text?: string
  }
  fonts: string[]
  nav: NavItem[]
  footer?: { phone?: string; email?: string; address?: string }
  socials: { platform: string; url: string }[]
  hours?: string
}

const score = (name: string) =>
  decimal(name, { precision: 5, scale: 2, mode: 'number' })

export const discoveryRuns = pgTable(
  'discovery_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // the-modernizer runId; makes re-pushing a run idempotent
    externalRunId: varchar('external_run_id', { length: 255 }).notNull(),
    city: varchar('city', { length: 255 }),
    state: varchar('state', { length: 100 }),
    area: json('area').$type<SearchArea>().notNull(),
    // FK to scan_requests is added with that table (C0D-18)
    scanRequestId: uuid('scan_request_id'),
    ranAt: timestamp('ran_at').notNull(),
    // Stored per run so old scores keep their meaning
    pitchThreshold: integer('pitch_threshold').notNull(),
    // Composites from pitchThreshold up to this are maybes
    maybeThreshold: integer('maybe_threshold').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    leadCount: integer('lead_count').notNull().default(0),
    pitchCount: integer('pitch_count').notNull().default(0),
    maybeCount: integer('maybe_count').notNull().default(0),
    greenfieldCount: integer('greenfield_count').notNull().default(0),
    // Leads whose listed site needs replacing, by kind
    deadSiteCount: integer('dead_site_count').notNull().default(0),
    parkedDomainCount: integer('parked_domain_count').notNull().default(0),
    socialPageCount: integer('social_page_count').notNull().default(0),
    // Unreachable-kind leads only: a bot check answered, so the site may be fine
    unreachableCount: integer('unreachable_count').notNull().default(0),
    foundCount: integer('found_count').notNull().default(0),
    filteredCount: integer('filtered_count').notNull().default(0),
    skippedKnownCount: integer('skipped_known_count').notNull().default(0),
    // Queries that hit the Places 60-result cap
    truncatedQueries: json('truncated_queries')
      .$type<string[]>()
      .notNull()
      .default([]),
    costUsd: decimal('cost_usd', { precision: 10, scale: 2, mode: 'number' }),
    // Null in v1: one admin and no token-to-user mapping
    pushedBy: uuid('pushed_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    externalRunIdUnique: unique('uq_discovery_runs_external_run_id').on(
      table.externalRunId
    ),
  })
)

export const leads = pgTable(
  'leads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Google Places id; the upsert key
    placeId: varchar('place_id', { length: 255 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    vertical: varchar('vertical', { length: 100 }),
    phone: varchar('phone', { length: 50 }),
    address: varchar('address', { length: 500 }),
    city: varchar('city', { length: 255 }),
    state: varchar('state', { length: 100 }),
    email: varchar('email', { length: 255 }),
    // Null for greenfield leads
    url: text('url'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    kind: leadKindEnum('kind').notNull(),
    reviewCount: integer('review_count').notNull().default(0),
    rating: decimal('rating', { precision: 2, scale: 1, mode: 'number' }),
    score: score('score'),
    // Composite from the prior run that saw this lead
    previousScore: score('previous_score'),
    pitch: boolean('pitch'),
    signals: json('signals').$type<LeadSignals>(),
    detectedFeatures: json('detected_features').$type<ProjectFeature[]>(),
    // Machine notes from the run, e.g. no_ssl
    notes: text('notes'),
    screenshotFileId: uuid('screenshot_file_id').references(() => files.id),
    // Null until a run pushes it (C0D-17) and for leads with no site
    siteContent: json('site_content').$type<LeadSiteContent>(),
    // Null when not inspected
    hasLogo: boolean('has_logo'),
    // Denormalized from the latest lead_activity row
    status: leadStatusEnum('status').notNull().default(LeadStatus.New),
    firstSeenRunId: uuid('first_seen_run_id')
      .notNull()
      .references(() => discoveryRuns.id),
    lastSeenRunId: uuid('last_seen_run_id')
      .notNull()
      .references(() => discoveryRuns.id),
    // Set on conversion
    projectRequestId: uuid('project_request_id').references(
      () => projectRequests.id
    ),
    // Set while the status is follow up, cleared when it moves on
    followUpAt: timestamp('follow_up_at'),
    // Google Calendar event, so a changed date updates it instead of adding another
    followUpEventId: varchar('follow_up_event_id', { length: 255 }),
    followUpEventUrl: text('follow_up_event_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => ({
    placeIdUnique: unique('uq_leads_place_id').on(table.placeId),
    locationIdx: index('idx_leads_location').on(
      table.latitude,
      table.longitude
    ),
    statusIdx: index('idx_leads_status').on(table.status),
    lastSeenRunIdIdx: index('idx_leads_last_seen_run_id').on(
      table.lastSeenRunId
    ),
  })
)

// Append only; the latest row sets leads.status
export const leadActivity = pgTable(
  'lead_activity',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    status: leadStatusEnum('status').notNull(),
    note: text('note'),
    followUpAt: timestamp('follow_up_at'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    leadIdIdx: index('idx_lead_activity_lead_id').on(table.leadId),
  })
)

export type DiscoveryRunRecord = typeof discoveryRuns.$inferSelect
export type LeadRecord = typeof leads.$inferSelect
export type LeadActivityRecord = typeof leadActivity.$inferSelect
