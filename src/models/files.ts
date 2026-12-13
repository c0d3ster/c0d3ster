import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

import { filePlacementEnum } from './enums'
import { projectRequests, projects } from './projects'
import { users } from './users'

// Project files, project request files and lead assets. Approval moves a request's files
// to its project. A file with neither (e.g. a lead's screenshot) is admin-only.
export const files = pgTable(
  'files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').references(() => projects.id, {
      onDelete: 'cascade',
    }),
    projectRequestId: uuid('project_request_id').references(
      () => projectRequests.id,
      { onDelete: 'set null' }
    ),
    fileName: varchar('file_name', { length: 255 }).notNull(),
    originalFileName: varchar('original_file_name', { length: 255 }).notNull(),
    contentType: varchar('content_type', { length: 100 }).notNull(),
    fileSize: integer('file_size'), // in bytes
    filePath: text('file_path').notNull(),
    uploadedBy: uuid('uploaded_by').references(() => users.id),
    isClientVisible: boolean('is_client_visible').default(true),
    description: text('description'),
    caption: text('caption'),
    placement: filePlacementEnum('placement'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    projectIdIdx: index('idx_files_project_id').on(table.projectId),
    projectRequestIdIdx: index('idx_files_project_request_id').on(
      table.projectRequestId
    ),
    uploadedByIdx: index('idx_files_uploaded_by').on(table.uploadedBy),
  })
)

export type FileRecord = typeof files.$inferSelect
