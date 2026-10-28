import { GraphQLError } from 'graphql'

import { db } from '@/libs/DB'

import { hasSlugConflict } from './Project'

// Unique index on the generated slug, see uq_projects_slug in src/models/projects.ts
const SLUG_INDEX = 'uq_projects_slug'

type DriverErrorLike = { code?: unknown; constraint?: unknown; cause?: unknown }

const isDriverErrorLike = (error: unknown): error is DriverErrorLike =>
  typeof error === 'object' && error !== null

const duplicateSlugError = (): GraphQLError =>
  new GraphQLError('A project with this name already exists', {
    extensions: { code: 'DUPLICATE_SLUG' },
  })

/**
 * True when an insert or update failed on the slug unique index. This is what
 * two requests racing past `assertProjectNameAvailable` end up as. Drizzle
 * wraps the driver error, so the cause chain is followed too.
 */
const isSlugConflict = (error: unknown): boolean => {
  if (!isDriverErrorLike(error)) return false
  if (error.code === '23505' && error.constraint === SLUG_INDEX) return true

  return isSlugConflict(error.cause)
}

/**
 * **Server-only** (imports the database, so it is not in the `@/utils` barrel).
 *
 * Throws `DUPLICATE_SLUG` when another project already uses this name's slug.
 * Slugs are derived from project names and double as the project URL and the
 * provisioned repo name, so two projects must never share one.
 *
 * @param projectName - The name about to be used
 * @param excludeProjectId - A project to ignore, for renaming a project to its own slug
 */
export const assertProjectNameAvailable = async (
  projectName: string,
  excludeProjectId?: string
): Promise<void> => {
  const existingProjects = await db.query.projects.findMany({
    columns: { id: true, projectName: true },
  })

  if (!hasSlugConflict(projectName, existingProjects, excludeProjectId)) return

  throw duplicateSlugError()
}

/**
 * Runs a write and turns a slug unique-index violation into `DUPLICATE_SLUG`,
 * for the case where two requests pass `assertProjectNameAvailable` together.
 */
export const mapSlugConflict = async <T>(operation: Promise<T>): Promise<T> => {
  try {
    return await operation
  } catch (error) {
    throw isSlugConflict(error) ? duplicateSlugError() : error
  }
}
