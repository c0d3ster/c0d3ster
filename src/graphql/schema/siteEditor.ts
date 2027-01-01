import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from 'type-graphql'

export enum SiteEditSource {
  Manual = 'manual',
  Ai = 'ai',
  Revert = 'revert',
}

export enum SiteEditStatus {
  Draft = 'draft',
  // The AI workflow is running on the client repo; nothing merges from here
  Generating = 'generating',
  // Merges as soon as the checks pass
  Publishing = 'publishing',
  AwaitingApproval = 'awaiting_approval',
  Published = 'published',
  Failed = 'failed',
  // The diff touches more than content, so only an admin can release it
  Held = 'held',
  Discarded = 'discarded',
}

// An object, not an enum, so the plain strings stored in a manifest have the same type
const SiteSlotKinds = {
  Text: 'text',
  Image: 'image',
  List: 'list',
} as const

export type SiteSlotKind = (typeof SiteSlotKinds)[keyof typeof SiteSlotKinds]

registerEnumType(SiteEditSource, {
  name: 'SiteEditSource',
  description: 'Where a site edit came from',
})

registerEnumType(SiteEditStatus, {
  name: 'SiteEditStatus',
  description: 'How far a site edit is toward being live',
})

registerEnumType(SiteSlotKinds, {
  name: 'SiteSlotKind',
  description: 'What an editable place on a site holds',
})

@ObjectType('SiteEditorAccess')
export class SiteEditorAccess {
  @Field(() => Boolean)
  canOpen!: boolean

  @Field(() => Boolean)
  canEditText!: boolean

  @Field(() => Boolean)
  canReplacePhoto!: boolean

  @Field(() => Boolean)
  canEditGallery!: boolean

  @Field(() => Boolean)
  canRequestAiChange!: boolean

  @Field(() => Boolean)
  canRequestQuote!: boolean
}

@ObjectType('SiteSetup')
export class SiteSetup {
  @Field(() => Boolean)
  bridgeInstalled!: boolean

  @Field(() => Boolean)
  imageHostAllowed!: boolean

  @Field(() => Boolean)
  aiWorkflowPresent!: boolean
}

// A place on the site that may be editable. Where it sits in the source stays on the server.
@ObjectType('SiteSlot')
export class SiteSlot {
  @Field(() => ID)
  id!: string

  @Field(() => SiteSlotKinds)
  kind!: SiteSlotKind

  @Field(() => String)
  value!: string

  // Nearby text that tells apart slots with the same value
  @Field(() => String)
  context!: string
}

@ObjectType('SiteManifest')
export class SiteManifest {
  @Field(() => String)
  commitSha!: string

  @Field(() => String)
  indexedAt!: string

  @Field(() => [SiteSlot])
  slots!: SiteSlot[]
}

@ObjectType('SiteChange')
export class SiteChange {
  @Field(() => ID)
  slotId!: string

  @Field(() => SiteSlotKinds)
  kind!: SiteSlotKind

  @Field(() => String)
  before!: string

  @Field(() => String)
  after!: string
}

@ObjectType('SiteEdit')
export class SiteEdit {
  @Field(() => ID)
  id!: string

  @Field(() => ID)
  projectId!: string

  @Field(() => ID)
  createdBy!: string

  @Field(() => SiteEditSource)
  source!: SiteEditSource

  @Field(() => SiteEditStatus)
  status!: SiteEditStatus

  @Field(() => [SiteChange])
  changes!: SiteChange[]

  @Field(() => Int, { nullable: true })
  prNumber?: number

  // Set once the change is on the site's main branch, even if the deploy then failed
  @Field(() => String, { nullable: true })
  mergedSha?: string

  // Why it failed
  @Field(() => String, { nullable: true })
  error?: string

  @Field(() => String, { nullable: true })
  publishStartedAt?: string

  @Field(() => String, { nullable: true })
  publishedAt?: string

  @Field(() => String)
  createdAt!: string

  @Field(() => String)
  updatedAt!: string
}

@ObjectType('SiteEditor')
export class SiteEditor {
  @Field(() => SiteEditorAccess)
  access!: SiteEditorAccess

  // Setup and manifest are missing when the plan can't open the editor
  @Field(() => SiteSetup, { nullable: true })
  setup?: SiteSetup

  @Field(() => SiteManifest, { nullable: true })
  manifest?: SiteManifest

  @Field(() => SiteEdit, { nullable: true })
  draft?: SiteEdit

  // Slots of draft changes that no longer match the site. They must go before publishing.
  @Field(() => [ID])
  staleSlotIds!: string[]

  @Field(() => SiteEdit, { nullable: true })
  inProgress?: SiteEdit

  @Field(() => SiteEdit, { nullable: true })
  latestFailed?: SiteEdit
}

@InputType('SiteChangeInput')
export class SiteChangeInput {
  @Field(() => ID)
  slotId!: string

  // The new text, or the public address of the new photo
  @Field(() => String)
  after!: string
}
