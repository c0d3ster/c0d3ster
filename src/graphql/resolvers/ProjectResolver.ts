import { and, asc, eq, or } from 'drizzle-orm'
import {
  Arg,
  FieldResolver,
  ID,
  Mutation,
  Query,
  Resolver,
  Root,
} from 'type-graphql'

import type { ProjectRecord } from '@/models'
import type { FileService, ProjectService, UserService } from '@/services'

import { SUPPORT_EMAIL } from '@/constants'
import {
  Project,
  ProjectCollaborator,
  ProjectFilter,
  ProjectRequest,
  StatusUpdate,
  UpdateProjectInput,
  User,
} from '@/graphql/schema'
import { db } from '@/libs/DB'
import { logger } from '@/libs/Logger'
import { schemas } from '@/models'
import { isAdminRole, isDeveloperOrHigherRole } from '@/utils'
import { toPublicUser } from '@/utils/publicUser'

@Resolver(() => Project)
export class ProjectResolver {
  constructor(
    private projectService: ProjectService,
    private userService: UserService,
    private fileService: FileService
  ) {}

  /** Project pages are public, so prices and contact details are only for staff and the people on the project */
  private async canSeePrivateDetails(project: ProjectRecord): Promise<boolean> {
    try {
      const viewer = await this.userService.getCurrentUserWithAuth()
      return (
        isDeveloperOrHigherRole(viewer.role) ||
        viewer.id === project.clientId ||
        viewer.id === project.developerId
      )
    } catch {
      // Signed out
      return false
    }
  }

  private async getProjectUser(project: ProjectRecord, userId: string) {
    const user = await this.userService.getUserById(userId)
    if (!user || (await this.canSeePrivateDetails(project))) return user
    return toPublicUser(user)
  }

  @Query(() => [Project])
  async projects(
    @Arg('filter', () => ProjectFilter, { nullable: true })
    filter?: ProjectFilter,
    @Arg('userEmail', () => String, { nullable: true }) userEmail?: string
  ) {
    // Allow public access for SUPPORT_EMAIL without authentication
    if (userEmail === SUPPORT_EMAIL) {
      const owner = await this.userService.getUserByEmail(SUPPORT_EMAIL)
      if (!owner) return []
      const projects = await this.projectService.getProjects(filter)
      // The same projects whose pages are public in getProjectBySlug
      return projects.filter(
        ({ clientId, developerId }) =>
          clientId === owner.id || developerId === owner.id
      )
    }

    // For other users, require authentication
    const currentUser = await this.userService.getCurrentUserWithAuth()

    if (userEmail) {
      const user = await this.userService.getUserByEmail(userEmail)
      if (user) {
        return await this.projectService.getProjects(filter, user.id, user.role)
      }
    }
    return await this.projectService.getProjects(
      filter,
      currentUser.id,
      currentUser.role
    )
  }

  @Query(() => Project, { nullable: true })
  async project(@Arg('id', () => ID) id: string) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    return await this.projectService.getProjectById(
      id,
      currentUser.id,
      currentUser.role
    )
  }

  @Query(() => Project, { nullable: true })
  async projectBySlug(@Arg('slug', () => String) slug: string) {
    // Try to get current user if authenticated, but don't require it for public access
    let currentUserId: string | undefined
    let currentUserRole: string | undefined

    try {
      const currentUser = await this.userService.getCurrentUserWithAuth()
      currentUserId = currentUser.id
      currentUserRole = currentUser.role
    } catch {
      // No auth - allow public access to c0d3ster projects only
    }

    return await this.projectService.getProjectBySlug(
      slug,
      currentUserId,
      currentUserRole
    )
  }

  @Query(() => [Project])
  async featuredProjects(
    @Arg('userEmail', () => String, { nullable: true }) userEmail?: string
  ) {
    // Allow public access for SUPPORT_EMAIL without authentication
    if (userEmail === SUPPORT_EMAIL) {
      return await this.projectService.getFeaturedProjects()
    }

    // For other users, require authentication
    await this.userService.getCurrentUserWithAuth()

    if (userEmail) {
      const user = await this.userService.getUserByEmail(userEmail)
      if (user) {
        return await this.projectService.getFeaturedProjects(user.id)
      }
    }
    return await this.projectService.getFeaturedProjects()
  }

  @Mutation(() => Project)
  async updateProject(
    @Arg('id', () => ID) id: string,
    @Arg('input', () => UpdateProjectInput) input: UpdateProjectInput
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    return await this.projectService.updateProject(
      id,
      input,
      currentUser.id,
      currentUser.role
    )
  }

  @Mutation(() => Project)
  async assignProject(
    @Arg('projectId', () => ID) projectId: string,
    @Arg('developerId', () => ID) developerId: string
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    return await this.projectService.assignProject(
      projectId,
      developerId,
      currentUser.id,
      currentUser.role
    )
  }

  @Mutation(() => StatusUpdate)
  async updateProjectStatus(
    @Arg('id', () => ID) id: string,
    @Arg('status', () => String) status: string,
    @Arg('progressPercentage', () => Number, { nullable: true }) progressPercentage?: number,
    @Arg('updateMessage', () => String, { nullable: true }) updateMessage?: string,
    @Arg('isClientVisible', () => Boolean, { nullable: true }) isClientVisible?: boolean
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    const trimmedMessage = updateMessage?.trim()
    const resolvedMessage =
      trimmedMessage ||
      `Status updated to ${status}`
    return await this.projectService.updateProjectStatus(
      id,
      {
        newStatus: status,
        progressPercentage,
        updateMessage: resolvedMessage,
        isClientVisible: isClientVisible ?? true,
      },
      currentUser.id,
      currentUser.role
    )
  }

  @Mutation(() => Project)
  async provisionProjectRepo(@Arg('projectId', () => ID) projectId: string) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    return await this.projectService.provisionProjectRepo(
      projectId,
      currentUser.id,
      currentUser.role
    )
  }

  @FieldResolver(() => String, { nullable: true })
  requestId(@Root() parent: ProjectRecord) {
    return parent.requestId || null
  }

  @FieldResolver(() => User, { nullable: true })
  async client(@Root() parent: ProjectRecord) {
    if (!parent.clientId) return null
    return await this.getProjectUser(parent, parent.clientId)
  }

  @FieldResolver(() => User, { nullable: true })
  async developer(@Root() parent: ProjectRecord) {
    if (!parent.developerId) return null
    return await this.getProjectUser(parent, parent.developerId)
  }

  @FieldResolver(() => ProjectRequest, { nullable: true })
  async projectRequest(@Root() parent: ProjectRecord) {
    if (!parent.requestId || !(await this.canSeePrivateDetails(parent)))
      return null
    return await this.projectService.getProjectRequestById(parent.requestId)
  }

  @FieldResolver(() => [StatusUpdate], { nullable: true })
  async statusUpdates(@Root() parent: ProjectRecord) {
    let currentUserRole: string | undefined
    try {
      const currentUser = await this.userService.getCurrentUserWithAuth()
      currentUserRole = currentUser.role
    } catch {
      // No auth - will filter to client-visible only
    }

    // Get all status updates for both project and request
    const whereConditions = [eq(schemas.statusUpdates.entityId, parent.id)]
    if (parent.requestId) {
      whereConditions.push(eq(schemas.statusUpdates.entityId, parent.requestId))
    }

    const baseWhere = or(...whereConditions)
    const whereClause = isAdminRole(currentUserRole)
      ? baseWhere
      : and(baseWhere, eq(schemas.statusUpdates.isClientVisible, true))

    const updates = await db.query.statusUpdates.findMany({
      where: whereClause,
      orderBy: [asc(schemas.statusUpdates.createdAt)],
    })

    return updates
  }

  @FieldResolver(() => [ProjectCollaborator], { nullable: true })
  async collaborators(@Root() _parent: ProjectRecord) {
    // TODO: Implement collaborators functionality
    // For now, always return empty array
    return []
  }

  @FieldResolver(() => Number, { nullable: true })
  async budget(@Root() parent: ProjectRecord) {
    if (parent.budget === null) return null
    return (await this.canSeePrivateDetails(parent)) ? parent.budget : null
  }

  @FieldResolver(() => String, { nullable: true })
  async internalNotes(@Root() parent: ProjectRecord) {
    if (!parent.internalNotes) return null
    try {
      const currentUser = await this.userService.getCurrentUserWithAuth()
      return isDeveloperOrHigherRole(currentUser.role)
        ? parent.internalNotes
        : null
    } catch {
      // No auth - never expose internal notes
      return null
    }
  }

  @FieldResolver(() => String, { nullable: true })
  createdAt(@Root() parent: ProjectRecord) {
    if (!parent.createdAt) return null
    try {
      return new Date(parent.createdAt).toISOString()
    } catch (error) {
      logger.error('Error formatting createdAt', {
        error: String(error),
        value: parent.createdAt,
      })
      return null
    }
  }

  @FieldResolver(() => String, { nullable: true })
  updatedAt(@Root() parent: ProjectRecord) {
    if (!parent.updatedAt) return null
    try {
      return new Date(parent.updatedAt).toISOString()
    } catch (error) {
      logger.error('Error formatting updatedAt', {
        error: String(error),
        value: parent.updatedAt,
      })
      return null
    }
  }

  @FieldResolver(() => String, { nullable: true })
  startDate(@Root() parent: ProjectRecord) {
    if (!parent.startDate) return null
    try {
      return new Date(parent.startDate).toISOString()
    } catch (error) {
      logger.error('Error formatting startDate', {
        error: String(error),
        value: parent.startDate,
      })
      return null
    }
  }

  @FieldResolver(() => String, { nullable: true })
  estimatedCompletionDate(@Root() parent: ProjectRecord) {
    if (!parent.estimatedCompletionDate) return null
    try {
      return new Date(parent.estimatedCompletionDate).toISOString()
    } catch (error) {
      logger.error('Error formatting estimatedCompletionDate', {
        error: String(error),
        value: parent.estimatedCompletionDate,
      })
      return null
    }
  }

  @FieldResolver(() => String, { nullable: true })
  actualCompletionDate(@Root() parent: ProjectRecord) {
    if (!parent.actualCompletionDate) return null
    try {
      return new Date(parent.actualCompletionDate).toISOString()
    } catch (error) {
      logger.error('Error formatting actualCompletionDate', {
        error: String(error),
        value: parent.actualCompletionDate,
      })
      return null
    }
  }

  @FieldResolver(() => [String], { nullable: true })
  techStack(@Root() parent: ProjectRecord) {
    if (!parent.techStack) return null
    try {
      return Array.isArray(parent.techStack)
        ? parent.techStack
        : JSON.parse(parent.techStack)
    } catch (error) {
      logger.error('Error parsing techStack', {
        value: parent.techStack,
        error,
      })
      return null
    }
  }

  @FieldResolver(() => String, { nullable: true })
  sitePreviewUrl(@Root() parent: ProjectRecord): Promise<string | undefined> {
    return this.fileService.getSitePreviewUrl(parent.id)
  }

  @FieldResolver(() => String, { nullable: true })
  logo(@Root() parent: ProjectRecord): Promise<string | undefined> {
    return this.fileService.getLogoUrl(parent.logo)
  }
}
