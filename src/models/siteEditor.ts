import { sql } from 'drizzle-orm'
import {
  index,
  integer,
  json,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

import type { SiteSlotKind } from '@/graphql/schema'

import { SiteEditStatus } from '@/graphql/schema'

import { siteEditSourceEnum, siteEditStatusEnum } from './enums'
import { projects } from './projects'
import { users } from './users'

export type { SiteSlotKind }

// How a slot's value is written in source, which decides how a new value is escaped.
// JSX attributes are separate from quoted strings because they take entities, not backslashes.
export type SiteSlotSyntax =
  | 'jsx_text'
  | 'jsx_attribute'
  | 'single_quoted'
  | 'double_quoted'
  | 'template_literal'
  | 'array'

// A place in the client repo's source that may be editable
export type SiteSlot = {
  id: string
  kind: SiteSlotKind
  // Path from the repo root
  file: string
  // JS string indices into the file at the manifest's commit. Quotes are inside the range; the
  // whitespace around JSX text is outside it.
  start: number
  end: number
  // The text as rendered, with entities and escapes decoded
  value: string
  syntax: SiteSlotSyntax
  // Nearby text that tells apart slots with the same value
  context: string
}

// What the client repo has in place for the editor
export type SiteSetup = {
  bridgeInstalled: boolean
  imageHostAllowed: boolean
  aiWorkflowPresent: boolean
}

// What a manifest stores: the setup, and what the index was built with. Only the setup is sent to
// the client.
export type SiteManifestSetup = SiteSetup & {
  // Missing on manifests saved before these were recorded
  indexVersion?: number
  mediaHost?: string
}

export type SiteChange = {
  slotId: string
  kind: SiteSlotKind
  before: string
  after: string
}

// Points at a slot in one version of the source. An id alone can move to another copy of the same
// text when copies come and go, so the rest is there to notice that.
export type SiteSlotRef = {
  slotId: string
  context: string
  // How many slots in the file held the same value
  copies: number
}

// A change as saved on an edit
export type SavedSiteChange = SiteChange &
  SiteSlotRef & {
    // Where the new value sits once published, which is what an undo changes back. Missing when
    // it can't be told apart in the new source.
    published?: SiteSlotRef
  }

// The latest index of a project's repo, replaced when its default branch moves
export const siteManifests = pgTable('site_manifests', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: 'cascade' }),
  commitSha: varchar('commit_sha', { length: 40 }).notNull(),
  slots: json('slots').$type<SiteSlot[]>().notNull(),
  setup: json('setup').$type<SiteManifestSetup>().notNull(),
  indexedAt: timestamp('indexed_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'date' })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
})

export const siteEdits = pgTable(
  'site_edits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    source: siteEditSourceEnum('source').notNull(),
    status: siteEditStatusEnum('status')
      .notNull()
      .default(SiteEditStatus.Draft),
    changes: json('changes').$type<SavedSiteChange[]>().notNull().default([]),
    // AI edits only
    prompt: text('prompt'),
    // When each AI run was dispatched, as ISO strings; retries count toward the monthly quota
    dispatches: json('dispatches').$type<string[]>().notNull().default([]),
    baseSha: varchar('base_sha', { length: 40 }),
    branch: varchar('branch', { length: 255 }),
    prNumber: integer('pr_number'),
    // The only commit that may be merged
    headSha: varchar('head_sha', { length: 40 }),
    mergedSha: varchar('merged_sha', { length: 40 }),
    previewUrl: text('preview_url'),
    error: text('error'),
    publishStartedAt: timestamp('publish_started_at'),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => ({
    projectIdIdx: index('idx_site_edits_project_id').on(table.projectId),
    // One open draft per project
    openDraftUnique: uniqueIndex('uq_site_edits_open_draft')
      .on(table.projectId)
      .where(sql`${table.status} = 'draft'`),
  })
)

export type SiteManifestRecord = typeof siteManifests.$inferSelect
export type SiteEditRecord = typeof siteEdits.$inferSelect
