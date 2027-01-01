import { registerEnumType } from 'type-graphql'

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

registerEnumType(SiteEditSource, {
  name: 'SiteEditSource',
  description: 'Where a site edit came from',
})

registerEnumType(SiteEditStatus, {
  name: 'SiteEditStatus',
  description: 'How far a site edit is toward being live',
})
