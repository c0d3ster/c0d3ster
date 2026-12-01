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
import { projects } from './projects'
import { users } from './users'

// Project files and lead assets. A file with no project_id (e.g. a lead's
// screenshot, logo or hero) is admin-only.
export const files = pgTable(
  'files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').references(() => projects.id, {
      onDelete: 'cascade',
    }),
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
    uploadedByIdx: index('idx_files_uploaded_by').on(table.uploadedBy),
  })
)

export type FileRecord = typeof files.$inferSelect
