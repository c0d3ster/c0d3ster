import { registerEnumType } from 'type-graphql'

export enum LeadKind {
  Scored = 'scored',
  Greenfield = 'greenfield',
  Unreachable = 'unreachable',
}

// request_sent: converted and the project request email went out; becomes
// won once the owner signs up and claims the request
export enum LeadStatus {
  New = 'new',
  Visited = 'visited',
  Pitched = 'pitched',
  FollowUp = 'follow_up',
  RequestSent = 'request_sent',
  Won = 'won',
  NotInterested = 'not_interested',
  DoNotContact = 'do_not_contact',
}

registerEnumType(LeadKind, {
  name: 'LeadKind',
  description: 'How a discovered lead was classified by its latest run',
})

registerEnumType(LeadStatus, {
  name: 'LeadStatus',
  description: 'Outreach status of a lead',
})
