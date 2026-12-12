import { Field, ID, InputType, ObjectType } from 'type-graphql'

import {
  ProjectFeature,
  ProjectPriority,
  ProjectStatus,
  ProjectType,
} from './project'
import { User } from './user'

@ObjectType('ProjectRequest')
export class ProjectRequest {
  @Field(() => ID)
  id!: string

  @Field(() => String)
  projectName!: string

  @Field(() => String, { nullable: true })
  title?: string

  @Field(() => String, { nullable: true })
  overview?: string

  @Field(() => String)
  description!: string

  @Field(() => ProjectType)
  projectType!: ProjectType

  @Field(() => Number, { nullable: true })
  budget?: number

  @Field(() => String, { nullable: true })
  timeline?: string

  @Field(() => [ProjectFeature], { nullable: true })
  features?: ProjectFeature[]

  @Field(() => String, { nullable: true })
  contactPreference?: string

  @Field(() => String, { nullable: true })
  additionalInfo?: string

  @Field(() => ProjectStatus)
  status!: ProjectStatus

  @Field(() => String)
  createdAt!: string

  @Field(() => String)
  updatedAt!: string

  @Field(() => ID, { nullable: true })
  userId?: string

  @Field(() => ID, { nullable: true })
  reviewerId?: string

  // Where the claim email went, for requests an admin created on someone's behalf
  @Field(() => String, { nullable: true })
  contactEmail?: string

  @Field(() => String, { nullable: true })
  claimedAt?: string

  // These will be resolved by field resolvers
  @Field(() => User, { nullable: true })
  user?: User

  @Field(() => User, { nullable: true })
  reviewer?: User
}

@InputType('CreateProjectRequestInput')
export class CreateProjectRequestInput {
  @Field(() => String)
  projectName!: string

  @Field(() => String, { nullable: true })
  title?: string

  @Field(() => String, { nullable: true })
  overview?: string

  @Field(() => String)
  description!: string

  @Field(() => ProjectType)
  projectType!: ProjectType

  @Field(() => Number, { nullable: true })
  budget?: number

  @Field(() => String, { nullable: true })
  timeline?: string

  @Field(() => [ProjectFeature], { nullable: true })
  features?: ProjectFeature[]

  @Field(() => String, { nullable: true })
  contactPreference?: string

  @Field(() => String, { nullable: true })
  additionalInfo?: string
}

@InputType('CreateProjectRequestOnBehalfInput')
export class CreateProjectRequestOnBehalfInput extends CreateProjectRequestInput {
  @Field(() => String)
  clientEmail!: string
}

// Claim failures are returned rather than thrown because production masks GraphQL errors,
// and the claim page needs to tell an email mismatch apart from a bad link
@ObjectType('ClaimProjectRequestResult')
export class ClaimProjectRequestResult {
  @Field(() => ID, { nullable: true })
  projectRequestId?: string

  @Field(() => String, { nullable: true })
  errorCode?: string
}

@InputType('ProjectInferenceInput')
export class ProjectInferenceInput {
  @Field(() => String)
  projectName!: string

  @Field(() => String)
  description!: string
}

@ObjectType('ProjectInferenceSuggestion')
export class ProjectInferenceSuggestion {
  @Field(() => ProjectType)
  projectType!: ProjectType

  @Field(() => [ProjectFeature])
  features!: ProjectFeature[]

  @Field(() => String)
  title!: string

  @Field(() => String)
  overview!: string
}

@InputType('ProjectRequestFilter')
export class ProjectRequestFilter {
  @Field(() => String, { nullable: true })
  status?: string

  @Field(() => ProjectType, { nullable: true })
  projectType?: ProjectType

  @Field(() => String, { nullable: true })
  userId?: string

  @Field(() => String, { nullable: true })
  reviewerId?: string

  @Field(() => String, { nullable: true })
  projectName?: string
}

@InputType('ApproveProjectRequestInput')
export class ApproveProjectRequestInput {
  @Field(() => String, { nullable: true })
  internalNotes?: string

  @Field(() => ProjectPriority, { nullable: true })
  priority?: ProjectPriority

  @Field(() => [String], { nullable: true })
  techStack?: string[]

  @Field(() => Number, { nullable: true })
  budget?: number

  @Field(() => String, { nullable: true })
  startDate?: string

  @Field(() => String, { nullable: true })
  estimatedCompletionDate?: string
}
