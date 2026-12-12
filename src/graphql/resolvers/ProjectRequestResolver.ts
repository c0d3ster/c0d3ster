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
  ProjectInferenceService,
  ProjectRequestService,
  UserService,
} from '@/services'

import {
  ApproveProjectRequestInput,
  ClaimProjectRequestResult,
  CreateProjectRequestInput,
  CreateProjectRequestOnBehalfInput,
  ProjectInferenceInput,
  ProjectInferenceSuggestion,
  ProjectRequest,
  ProjectRequestFilter,
  StatusUpdate,
  User,
  UserRole,
} from '@/graphql/schema'
import { logger } from '@/libs/Logger'

const CLAIM_ERROR_CODES = new Set([
  'PROJECT_REQUEST_NOT_FOUND',
  'ALREADY_CLAIMED',
  'EMAIL_MISMATCH',
])

@Resolver(() => ProjectRequest)
export class ProjectRequestResolver {
  constructor(
    private projectRequestService: ProjectRequestService,
    private userService: UserService,
    private projectInferenceService: ProjectInferenceService
  ) {}

  @Query(() => [ProjectRequest])
  async projectRequests(
    @Arg('filter', () => ProjectRequestFilter, { nullable: true })
    filter?: ProjectRequestFilter
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)

    const results = await this.projectRequestService.getProjectRequests(filter)
    return results
  }

  @Query(() => ProjectRequest, { nullable: true })
  async projectRequest(@Arg('id', () => ID) id: string) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    return await this.projectRequestService.getProjectRequestById(
      id,
      currentUser.id,
      currentUser.role
    )
  }

  @Mutation(() => ProjectRequest)
  async createProjectRequest(
    @Arg('input', () => CreateProjectRequestInput)
    input: CreateProjectRequestInput
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Client)

    return await this.projectRequestService.createProjectRequest(
      input,
      currentUser.id
    )
  }

  @Mutation(() => ProjectRequest)
  async createProjectRequestOnBehalf(
    @Arg('input', () => CreateProjectRequestOnBehalfInput)
    input: CreateProjectRequestOnBehalfInput
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)

    const { clientEmail, ...requestInput } = input
    return await this.projectRequestService.createProjectRequestOnBehalf(
      requestInput,
      clientEmail,
      currentUser.id,
      currentUser.role
    )
  }

  @Mutation(() => Boolean)
  async resendProjectRequestClaimEmail(@Arg('id', () => ID) id: string) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)

    return await this.projectRequestService.resendProjectRequestClaimEmail(
      id,
      currentUser.role
    )
  }

  @Mutation(() => ClaimProjectRequestResult)
  async claimProjectRequest(
    @Arg('token', () => String) token: string
  ): Promise<ClaimProjectRequestResult> {
    const { user, verifiedEmails } =
      await this.userService.getCurrentUserWithVerifiedEmails()

    try {
      const request = await this.projectRequestService.claimProjectRequest(
        token,
        user.id,
        verifiedEmails
      )
      return { projectRequestId: request.id }
    } catch (error) {
      const code =
        error instanceof GraphQLError ? error.extensions.code : undefined
      if (typeof code === 'string' && CLAIM_ERROR_CODES.has(code)) {
        return { errorCode: code }
      }
      throw error
    }
  }

  @Mutation(() => ProjectRequest)
  async updateProjectRequest(
    @Arg('id', () => ID) id: string,
    @Arg('input', () => CreateProjectRequestInput)
    input: CreateProjectRequestInput
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    return await this.projectRequestService.updateProjectRequest(
      id,
      input,
      currentUser.id,
      currentUser.role
    )
  }

  @Mutation(() => ProjectRequest)
  async updateProjectRequestStatus(
    @Arg('id', () => ID) id: string,
    @Arg('status', () => String) status: string
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return await this.projectRequestService.updateProjectRequest(
      id,
      { status },
      currentUser.id,
      currentUser.role
    )
  }

  @Mutation(() => String)
  async approveProjectRequest(
    @Arg('id', () => ID) id: string,
    @Arg('input', () => ApproveProjectRequestInput, { nullable: true })
    input?: ApproveProjectRequestInput
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)

    const project = await this.projectRequestService.approveProjectRequest(
      id,
      currentUser.id,
      currentUser.role,
      input
    )
    return project.id
  }

  @Mutation(() => ProjectInferenceSuggestion)
  async inferProjectDetails(
    @Arg('input', () => ProjectInferenceInput)
    input: ProjectInferenceInput
  ) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Client)

    return await this.projectInferenceService.inferProjectDetails(input)
  }

  @Mutation(() => String)
  async rejectProjectRequest(@Arg('id', () => ID) id: string) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)

    const updated = await this.projectRequestService.rejectProjectRequest(
      id,
      currentUser.id
    )
    return updated.id
  }

  @FieldResolver(() => User, { nullable: true })
  async user(@Root() parent: ProjectRequest) {
    if (!parent.userId) return null
    const user = await this.userService.getUserById(parent.userId)
    if (!user) return null

    return user
  }

  @FieldResolver(() => User, { nullable: true })
  async reviewer(@Root() parent: ProjectRequest) {
    if (!parent.reviewerId) return null
    const user = await this.userService.getUserById(parent.reviewerId)
    if (!user) return null

    return user
  }

  @FieldResolver(() => String, { nullable: true })
  createdAt(@Root() parent: ProjectRequest) {
    if (!parent.createdAt) {
      return null
    }
    try {
      const date = new Date(parent.createdAt)
      if (Number.isNaN(date.getTime())) {
        logger.error('Invalid date value', { value: parent.createdAt })
        return null
      }
      return date.toISOString()
    } catch (error) {
      logger.error('Error formatting createdAt', {
        error: String(error),
        value: parent.createdAt,
      })
      return null
    }
  }

  @FieldResolver(() => String, { nullable: true })
  claimedAt(@Root() parent: ProjectRequest) {
    if (!parent.claimedAt) return null
    return new Date(parent.claimedAt).toISOString()
  }

  @FieldResolver(() => String, { nullable: true })
  updatedAt(@Root() parent: ProjectRequest) {
    if (!parent.updatedAt) return null
    try {
      const date = new Date(parent.updatedAt)
      if (Number.isNaN(date.getTime())) {
        logger.error('Invalid date value', { value: parent.updatedAt })
        return null
      }
      return date.toISOString()
    } catch (error) {
      logger.error('Error formatting updatedAt', {
        error: String(error),
        value: parent.updatedAt,
      })
      return null
    }
  }

  @FieldResolver(() => [StatusUpdate])
  async statusUpdates(@Root() parent: ProjectRequest) {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    return await this.projectRequestService.getProjectRequestStatusUpdates(
      parent.id,
      currentUser.role
    )
  }
}
