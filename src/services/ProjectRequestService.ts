import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import { GraphQLError } from 'graphql'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'

import type {
  ApproveProjectRequestInput,
  CreateProjectRequestInput,
  ProjectRequestFilter,
} from '@/graphql/schema'
import type { ProjectRequestRecord } from '@/models'

import { sendProjectRequestClaimEmail } from '@/emails'
import { LeadStatus, ProjectStatus } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { logger } from '@/libs/Logger'
import { getDefaultFeatures } from '@/libs/projectTypeFeatures'
import { schemas } from '@/models'
import { isAdminRole } from '@/utils'
import { getBaseUrl } from '@/utils/Env'
import {
  assertProjectNameAvailable,
  mapSlugConflict,
} from '@/utils/ProjectName'
import { normalizeProjectStatusInput } from '@/utils/ProjectStatus'

const normalizeEmail = (email: string): string => email.trim().toLowerCase()

export const generateClaimToken = (): string => randomBytes(32).toString('base64url')

const getClaimUrl = (token: string): string =>
  `${getBaseUrl().replace(/\/$/, '')}/dashboard/claim/${token}`

export const parseContactEmail = (email: string): string => {
  const result = z.email().safeParse(normalizeEmail(email))
  if (!result.success) {
    throw new GraphQLError('A valid client email is required', {
      extensions: { code: 'INVALID_EMAIL' },
    })
  }
  return result.data
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

type ClaimedRequest = { id: string; createdBy: string | null }

// A lead converted into a claimed request is won. Runs in the claim's transaction so the
// lead never lags behind its request. The activity is credited to the admin who created the
// request, not the client who claimed it, so the client's account can still be deleted later
// (lead_activity.created_by has no on-delete rule). The claimant is only a fallback for a
// request whose creator was already removed.
const markLeadsWon = async (
  tx: Transaction,
  requests: ClaimedRequest[],
  claimantId: string
): Promise<void> => {
  if (requests.length === 0) return
  const creatorByRequest = new Map(
    requests.map(({ id, createdBy }) => [id, createdBy ?? claimantId])
  )
  const won = await tx
    .update(schemas.leads)
    .set({
      status: LeadStatus.Won,
      followUpAt: null,
      followUpEventId: null,
      followUpEventUrl: null,
    })
    .where(
      and(
        inArray(
          schemas.leads.projectRequestId,
          requests.map(({ id }) => id)
        ),
        ne(schemas.leads.status, LeadStatus.Won)
      )
    )
    .returning({
      id: schemas.leads.id,
      projectRequestId: schemas.leads.projectRequestId,
    })
  if (won.length === 0) return
  const createdAt = new Date()
  await tx.insert(schemas.leadActivity).values(
    won.map(({ id, projectRequestId }) => ({
      leadId: id,
      status: LeadStatus.Won,
      note: 'Project request claimed',
      followUpAt: null,
      createdBy:
        (projectRequestId && creatorByRequest.get(projectRequestId)) ||
        claimantId,
      createdAt,
    }))
  )
}

const assertAdmin = (role?: string): void => {
  if (isAdminRole(role)) return
  throw new GraphQLError('Access denied', {
    extensions: { code: 'FORBIDDEN' },
  })
}

export class ProjectRequestService {
  async getProjectRequests(
    filter?: ProjectRequestFilter
  ): Promise<ProjectRequestRecord[]> {
    let whereClause
    if (filter) {
      const conditions = []
      if (filter.status) {
        conditions.push(
          eq(schemas.projectRequests.status, filter.status as ProjectStatus)
        )
      }
      if (filter.projectType) {
        conditions.push(
          eq(schemas.projectRequests.projectType, filter.projectType)
        )
      }
      if (filter.userId) {
        conditions.push(eq(schemas.projectRequests.userId, filter.userId))
      }
      if (conditions.length > 0) {
        whereClause =
          conditions.length === 1
            ? conditions[0]
            : conditions
                .slice(1)
                .reduce((acc, condition) => and(acc, condition), conditions[0])
      }
    }

    const results = await db.query.projectRequests.findMany({
      where: whereClause,
      orderBy: [desc(schemas.projectRequests.createdAt)],
    })

    return results
  }

  async getProjectRequestById(
    id: string,
    currentUserId?: string,
    currentUserRole?: string
  ): Promise<ProjectRequestRecord> {
    const request = await db.query.projectRequests.findFirst({
      where: eq(schemas.projectRequests.id, id),
    })

    if (!request) {
      throw new GraphQLError('Project request not found', {
        extensions: { code: 'PROJECT_REQUEST_NOT_FOUND' },
      })
    }

    // Check access permissions - allow if it's your own request OR you're an admin/super_admin
    if (request.userId !== currentUserId && !isAdminRole(currentUserRole)) {
      throw new GraphQLError('Access denied', {
        extensions: { code: 'FORBIDDEN' },
      })
    }

    return request
  }

  async getMyProjectRequests(
    currentUserId: string,
    currentUserRole: string
  ): Promise<ProjectRequestRecord[]> {
    // Admins can see all project requests, others see only their own
    if (isAdminRole(currentUserRole)) {
      return await this.getProjectRequests()
    }

    return await db.query.projectRequests.findMany({
      where: eq(schemas.projectRequests.userId, currentUserId),
      orderBy: [desc(schemas.projectRequests.createdAt)],
    })
  }

  async getProjectRequestsByUserId(
    userId: string
  ): Promise<ProjectRequestRecord[]> {
    // Get project requests for a specific user
    return await db.query.projectRequests.findMany({
      where: eq(schemas.projectRequests.userId, userId),
      orderBy: [desc(schemas.projectRequests.createdAt)],
    })
  }

  async createProjectRequest(
    input: CreateProjectRequestInput,
    currentUserId: string
  ): Promise<ProjectRequestRecord> {
    // Fail early: this name would end up as an existing project's slug
    await assertProjectNameAvailable(input.projectName)

    const [request] = await db
      .insert(schemas.projectRequests)
      .values({
        userId: currentUserId,
        projectName: input.projectName,
        title: input.title ?? input.projectName,
        overview: input.overview || null,
        description: input.description,
        projectType: input.projectType,
        budget: input.budget,
        timeline: input.timeline,
        features: input.features,
        contactPreference: input.contactPreference,
        additionalInfo: input.additionalInfo,
      })
      .returning()

    if (!request) {
      throw new GraphQLError('Failed to create project request', {
        extensions: { code: 'CREATION_FAILED' },
      })
    }

    return request
  }

  async updateProjectRequest(
    id: string,
    input: { status?: string; [key: string]: any },
    currentUserId?: string,
    currentUserRole?: string
  ): Promise<ProjectRequestRecord> {
    const request = await db.query.projectRequests.findFirst({
      where: eq(schemas.projectRequests.id, id),
    })

    if (!request) {
      throw new GraphQLError('Project request not found', {
        extensions: { code: 'PROJECT_REQUEST_NOT_FOUND' },
      })
    }

    // Check permissions - allow if it's your own request OR you're an admin/super_admin
    if (request.userId !== currentUserId && !isAdminRole(currentUserRole)) {
      throw new GraphQLError('Access denied', {
        extensions: { code: 'FORBIDDEN' },
      })
    }

    let normalizedStatus: ProjectStatus | undefined
    if (input.status !== undefined) {
      try {
        normalizedStatus = normalizeProjectStatusInput(input.status)
      } catch {
        throw new GraphQLError(`Invalid status: ${input.status}`, {
          extensions: { code: 'INVALID_STATUS' },
        })
      }
    }

    const inputWithStatus = {
      ...input,
      ...(normalizedStatus !== undefined ? { status: normalizedStatus } : {}),
    }

    // Block setting Approved via updateProjectRequest to prevent bypassing the atomic approval flow
    if (inputWithStatus.status === ProjectStatus.Approved) {
      throw new GraphQLError(
        'Use approveProjectRequest() for approvals to ensure atomic project creation and logging',
        { extensions: { code: 'INVALID_STATUS_TRANSITION' } }
      )
    }

    // Whitelist allowed fields to prevent mass assignment
    const allowedFields = [
      'title',
      'overview',
      'description',
      'projectType',
      'budget',
      'timeline',
      'features',
      'contactPreference',
      'additionalInfo',
      'status',
    ] as const

    const sanitizedInput = Object.fromEntries(
      Object.entries(inputWithStatus).filter(([key]) =>
        allowedFields.includes(key as (typeof allowedFields)[number])
      )
    )

    // Check if status is being changed
    const isStatusChange =
      inputWithStatus.status && inputWithStatus.status !== request.status

    const [updatedRequest] = await db
      .update(schemas.projectRequests)
      .set({
        ...sanitizedInput,
        updatedAt: new Date(),
      })
      .where(eq(schemas.projectRequests.id, id))
      .returning()

    if (!updatedRequest) {
      throw new GraphQLError('Failed to update project request', {
        extensions: { code: 'UPDATE_FAILED' },
      })
    }

    // Create status update record if status was changed
    if (isStatusChange && currentUserId) {
      await db.insert(schemas.statusUpdates).values({
        entityType: 'project_request',
        entityId: id,
        oldStatus: request.status,
        newStatus: inputWithStatus.status! as ProjectStatus,
        updateMessage: `Status updated to ${inputWithStatus.status}`,
        isClientVisible: true,
        updatedBy: currentUserId,
      })
    }

    return updatedRequest
  }

  async approveProjectRequest(
    id: string,
    currentUserId?: string,
    currentUserRole?: string,
    approval?: ApproveProjectRequestInput
  ): Promise<any> {
    // Optional: enforce at service layer as defense-in-depth
    if (!isAdminRole(currentUserRole)) {
      throw new GraphQLError('Access denied', {
        extensions: { code: 'FORBIDDEN' },
      })
    }

    const request = await db.query.projectRequests.findFirst({
      where: eq(schemas.projectRequests.id, id),
    })

    if (!request) {
      throw new GraphQLError('Project request not found', {
        extensions: { code: 'PROJECT_REQUEST_NOT_FOUND' },
      })
    }

    // A project needs a client, so a request made on someone's behalf has to be claimed first
    const clientId = request.userId
    if (!clientId) {
      throw new GraphQLError(
        'The client has not claimed this project request yet',
        { extensions: { code: 'PROJECT_REQUEST_UNCLAIMED' } }
      )
    }

    // Align with route: require 'in_review' (or agree on a single status)
    if (request.status !== ProjectStatus.InReview) {
      throw new GraphQLError('Project request must be in review to approve', {
        extensions: { code: 'INVALID_STATUS' },
      })
    }

    // Another project may have taken this slug since the request was made
    await assertProjectNameAvailable(request.projectName)

    // Atomic transition + project creation + status update
    const project = await db.transaction(async (tx) => {
      const updated = await tx
        .update(schemas.projectRequests)
        .set({
          status: ProjectStatus.Approved,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(schemas.projectRequests.id, id),
            eq(schemas.projectRequests.status, ProjectStatus.InReview)
          )
        )
        .returning({ id: schemas.projectRequests.id })

      if (updated.length === 0) {
        throw new GraphQLError('Request not in approvable state', {
          extensions: { code: 'CONFLICT' },
        })
      }

      const [created] = await mapSlugConflict(
        tx
          .insert(schemas.projects)
          .values({
            clientId,
            requestId: id, // Link the project to its original request
            projectName: request.projectName,
            title: request.title ?? request.projectName,
            overview: request.overview,
            description: request.description,
            projectType: request.projectType,
            budget: approval?.budget ?? request.budget,
            internalNotes: approval?.internalNotes || null,
            priority: approval?.priority,
            techStack: approval?.techStack?.length ? approval.techStack : null,
            startDate: approval?.startDate
              ? new Date(approval.startDate)
              : null,
            estimatedCompletionDate: approval?.estimatedCompletionDate
              ? new Date(approval.estimatedCompletionDate)
              : null,
            // An explicit empty array means the client cleared all features; only
            // missing/null (no selection made) falls back to the type defaults.
            features:
              request.features ?? getDefaultFeatures(request.projectType),
            status: ProjectStatus.Approved,
            featured: false,
          })
          .returning()
      )

      if (!created) {
        throw new GraphQLError('Failed to create project from request', {
          extensions: { code: 'PROJECT_CREATION_FAILED' },
        })
      }

      // The request's files (e.g. images copied from a lead's site) become project files
      await tx
        .update(schemas.files)
        .set({ projectId: created.id })
        .where(eq(schemas.files.projectRequestId, id))

      // Create status update record for the approval
      if (currentUserId) {
        await tx.insert(schemas.statusUpdates).values({
          entityType: 'project_request',
          entityId: id,
          oldStatus: request.status,
          newStatus: ProjectStatus.Approved,
          updateMessage: 'Project request approved and converted to project',
          isClientVisible: true,
          updatedBy: currentUserId,
        })
      }

      return created
    })

    return project
  }

  async rejectProjectRequest(
    id: string,
    currentUserId?: string
  ): Promise<ProjectRequestRecord> {
    const existingRequest = await db.query.projectRequests.findFirst({
      where: eq(schemas.projectRequests.id, id),
    })

    if (!existingRequest) {
      throw new GraphQLError('Project request not found', {
        extensions: { code: 'PROJECT_REQUEST_NOT_FOUND' },
      })
    }

    const [request] = await db
      .update(schemas.projectRequests)
      .set({
        status: ProjectStatus.Cancelled,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schemas.projectRequests.id, id))
      .returning()

    if (!request) {
      throw new GraphQLError('Failed to reject project request', {
        extensions: { code: 'REJECTION_FAILED' },
      })
    }

    // Create status update record for the rejection
    if (currentUserId) {
      await db.insert(schemas.statusUpdates).values({
        entityType: 'project_request',
        entityId: id,
        oldStatus: existingRequest.status,
        newStatus: ProjectStatus.Cancelled,
        updateMessage: 'Project request rejected',
        isClientVisible: true,
        updatedBy: currentUserId,
      })
    }

    return request
  }

  // Admin creates a request with no owner yet and emails the client a link to claim it
  async createProjectRequestOnBehalf(
    input: CreateProjectRequestInput,
    clientEmail: string,
    currentUserId: string,
    currentUserRole: string
  ): Promise<ProjectRequestRecord> {
    assertAdmin(currentUserRole)
    const contactEmail = parseContactEmail(clientEmail)
    await assertProjectNameAvailable(input.projectName)

    const [request] = await db
      .insert(schemas.projectRequests)
      .values({
        userId: null,
        contactEmail,
        claimToken: generateClaimToken(),
        createdBy: currentUserId,
        projectName: input.projectName,
        title: input.title ?? input.projectName,
        overview: input.overview || null,
        description: input.description,
        projectType: input.projectType,
        budget: input.budget,
        timeline: input.timeline,
        features: input.features,
        contactPreference: input.contactPreference,
        additionalInfo: input.additionalInfo,
      })
      .returning()

    if (!request) {
      throw new GraphQLError('Failed to create project request', {
        extensions: { code: 'CREATION_FAILED' },
      })
    }

    try {
      await this.sendClaimEmail(request)
    } catch (error) {
      // Don't leave behind a request the client was never told about
      await db
        .delete(schemas.projectRequests)
        .where(eq(schemas.projectRequests.id, request.id))
      throw error
    }

    return request
  }

  // Resends the original link, so every email the client has received keeps working
  async resendProjectRequestClaimEmail(
    id: string,
    currentUserRole: string
  ): Promise<boolean> {
    assertAdmin(currentUserRole)

    const request = await db.query.projectRequests.findFirst({
      where: eq(schemas.projectRequests.id, id),
    })

    if (!request) {
      throw new GraphQLError('Project request not found', {
        extensions: { code: 'PROJECT_REQUEST_NOT_FOUND' },
      })
    }

    if (request.userId) {
      throw new GraphQLError('Project request has already been claimed', {
        extensions: { code: 'ALREADY_CLAIMED' },
      })
    }

    await this.sendClaimEmail(request)
    return true
  }

  // verifiedEmails are the signed-in user's verified Clerk addresses. The request only
  // moves to their account when one of them matches the address it was sent to.
  async claimProjectRequest(
    token: string,
    currentUserId: string,
    verifiedEmails: string[]
  ): Promise<ProjectRequestRecord> {
    const request = await db.query.projectRequests.findFirst({
      where: eq(schemas.projectRequests.claimToken, token),
    })

    if (!request) {
      throw new GraphQLError('This link is not valid', {
        extensions: { code: 'PROJECT_REQUEST_NOT_FOUND' },
      })
    }

    // Opening the link again after claiming (or after auto-claim on sign up) just works
    if (request.userId === currentUserId) return request

    if (request.userId) {
      throw new GraphQLError('This project request has already been claimed', {
        extensions: { code: 'ALREADY_CLAIMED' },
      })
    }

    const emails = verifiedEmails.map(normalizeEmail)
    if (!request.contactEmail || !emails.includes(request.contactEmail)) {
      throw new GraphQLError(
        'Sign in with the email address this invite was sent to',
        { extensions: { code: 'EMAIL_MISMATCH' } }
      )
    }

    return db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(schemas.projectRequests)
        .set({ userId: currentUserId, claimedAt: new Date() })
        .where(
          and(
            eq(schemas.projectRequests.id, request.id),
            isNull(schemas.projectRequests.userId)
          )
        )
        .returning()

      if (!claimed) {
        throw new GraphQLError('This project request has already been claimed', {
          extensions: { code: 'ALREADY_CLAIMED' },
        })
      }

      await markLeadsWon(tx, [claimed], currentUserId)
      return claimed
    })
  }

  // Runs when an account is created, so a client who signs up without the link still gets
  // every request made for their verified email
  async claimPendingProjectRequestsForUser(
    userId: string,
    verifiedEmails: string[]
  ): Promise<number> {
    const emails = [...new Set(verifiedEmails.map(normalizeEmail))]
    if (emails.length === 0) return 0

    const claimed = await db.transaction(async (tx) => {
      const rows = await tx
        .update(schemas.projectRequests)
        .set({ userId, claimedAt: new Date() })
        .where(
          and(
            isNull(schemas.projectRequests.userId),
            inArray(sql`lower(${schemas.projectRequests.contactEmail})`, emails)
          )
        )
        .returning({
          id: schemas.projectRequests.id,
          createdBy: schemas.projectRequests.createdBy,
        })
      await markLeadsWon(tx, rows, userId)
      return rows
    })

    if (claimed.length > 0) {
      logger.info('Auto-claimed project requests', {
        userId,
        count: claimed.length,
      })
    }

    return claimed.length
  }

  // Sends the claim link for an unclaimed request to a client email, then points the request
  // at that email. Used when a converted lead's request goes out; a failed send can be retried
  // with the same call. contactEmail only moves once the email went out, so a failed send (or a
  // typo that bounces at the provider) never breaks a link already sent to the old address.
  async sendClaimEmailToContact(
    id: string,
    clientEmail: string,
    currentUserRole: string
  ): Promise<ProjectRequestRecord> {
    assertAdmin(currentUserRole)
    const contactEmail = parseContactEmail(clientEmail)
    const unclaimed = and(
      eq(schemas.projectRequests.id, id),
      isNull(schemas.projectRequests.userId)
    )
    const alreadyClaimed = (): GraphQLError =>
      new GraphQLError('Project request is missing or already claimed', {
        extensions: { code: 'ALREADY_CLAIMED' },
      })

    const [existing] = await db
      .select()
      .from(schemas.projectRequests)
      .where(unclaimed)
    if (!existing) throw alreadyClaimed()

    await this.sendClaimEmail({ ...existing, contactEmail })

    const [request] = await db
      .update(schemas.projectRequests)
      .set({ contactEmail })
      .where(unclaimed)
      .returning()
    // Claimed between the send and this write: the claim stands and the email is moot
    if (!request) throw alreadyClaimed()
    return request
  }

  private async sendClaimEmail(request: ProjectRequestRecord): Promise<void> {
    if (!request.contactEmail || !request.claimToken) {
      throw new GraphQLError('Project request has no client email to send to', {
        extensions: { code: 'NOT_CLAIMABLE' },
      })
    }

    try {
      await sendProjectRequestClaimEmail({
        projectName: request.projectName,
        contactEmail: request.contactEmail,
        claimUrl: getClaimUrl(request.claimToken),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      logger.error('Project request claim email failed', {
        projectRequestId: request.id,
        message,
      })
      throw new GraphQLError(`Failed to send claim email: ${message}`, {
        extensions: { code: 'CLAIM_EMAIL_ERROR' },
      })
    }
  }

  async getProjectRequestStatusUpdates(
    projectRequestId: string,
    currentUserRole?: string
  ) {
    const baseWhere = and(
      eq(schemas.statusUpdates.entityType, 'project_request'),
      eq(schemas.statusUpdates.entityId, projectRequestId)
    )

    const whereClause = isAdminRole(currentUserRole)
      ? baseWhere
      : and(baseWhere, eq(schemas.statusUpdates.isClientVisible, true))

    return await db.query.statusUpdates.findMany({
      where: whereClause,
      orderBy: [asc(schemas.statusUpdates.createdAt)],
    })
  }
}
