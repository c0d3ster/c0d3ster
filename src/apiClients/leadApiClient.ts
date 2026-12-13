import { useMutation, useQuery } from '@apollo/client/react'
import { gql } from 'graphql-tag'

import type {
  ConvertLeadToProjectRequestMutation,
  ConvertLeadToProjectRequestMutationVariables,
  GetDiscoveryRunsQuery,
  GetLeadActivityQuery,
  GetLeadActivityQueryVariables,
  GetLeadSiteContentQuery,
  GetLeadSiteContentQueryVariables,
  GetLeadsQuery,
  GetLeadsQueryVariables,
  ScheduleLeadFollowUpMutation,
  ScheduleLeadFollowUpMutationVariables,
  SendProjectRequestEmailMutation,
  SendProjectRequestEmailMutationVariables,
  SetLeadStatusMutation,
  SetLeadStatusMutationVariables,
  SyncLeadFollowUpMutation,
  SyncLeadFollowUpMutationVariables,
} from '@/graphql/generated/graphql'

// Admin only. Not paginated: a city's leads all go on the map at once.

export const GET_LEADS = gql`
  query GetLeads($filter: LeadFilter) {
    leads(filter: $filter) {
      id
      placeId
      name
      vertical
      phone
      address
      city
      state
      email
      url
      latitude
      longitude
      kind
      reviewCount
      rating
      score
      previousScore
      pitch
      signals {
        visual
        staticV2
        code
        seo
        accessibility
        bestPractices
        performance
      }
      detectedFeatures
      notes
      hasLogo
      status
      lastSeenRunId
      projectRequestId
      followUpAt
      followUpEventUrl
      updatedAt
    }
  }
`

export const GET_DISCOVERY_RUNS = gql`
  query GetDiscoveryRuns {
    discoveryRuns {
      id
      externalRunId
      city
      state
      ranAt
      pitchThreshold
      leadCount
      pitchCount
      maybeThreshold
      maybeCount
      greenfieldCount
      deadSiteCount
      parkedDomainCount
      socialPageCount
      unreachableCount
      foundCount
      truncatedQueries
      costUsd
    }
  }
`

export const SET_LEAD_STATUS = gql`
  mutation SetLeadStatus($leadId: ID!, $status: LeadStatus!, $note: String) {
    setLeadStatus(leadId: $leadId, status: $status, note: $note) {
      id
      status
      followUpAt
      followUpEventUrl
      updatedAt
    }
  }
`

export const GET_LEAD_ACTIVITY = gql`
  query GetLeadActivity($leadId: ID!) {
    leadActivity(leadId: $leadId) {
      id
      status
      note
      followUpAt
      createdAt
    }
  }
`

export const SCHEDULE_LEAD_FOLLOW_UP = gql`
  mutation ScheduleLeadFollowUp(
    $leadId: ID!
    $followUpAt: String!
    $timeZone: String!
    $note: String
  ) {
    scheduleLeadFollowUp(
      leadId: $leadId
      followUpAt: $followUpAt
      timeZone: $timeZone
      note: $note
    ) {
      calendarStatus
      lead {
        id
        status
        followUpAt
        followUpEventUrl
        updatedAt
      }
    }
  }
`

export const SYNC_LEAD_FOLLOW_UP = gql`
  mutation SyncLeadFollowUp($leadId: ID!, $timeZone: String!) {
    syncLeadFollowUp(leadId: $leadId, timeZone: $timeZone) {
      calendarStatus
      lead {
        id
        status
        followUpAt
        followUpEventUrl
        updatedAt
      }
    }
  }
`

// What the detail sheet's site panel and the Convert dialog show; the list query leaves it out
export const GET_LEAD_SITE_CONTENT = gql`
  query GetLeadSiteContent($leadId: ID!) {
    lead(leadId: $leadId) {
      id
      hasLogo
      screenshotUrl
      siteContent {
        siteName
        tagline
        headline
        about
        logoUrl
        heroCandidates
        images {
          url
          alt
          kind
        }
        brandColors {
          primary
          secondary
          accent
          background
          text
        }
        socials {
          platform
          url
        }
        hours
      }
    }
  }
`

export const CONVERT_LEAD_TO_PROJECT_REQUEST = gql`
  mutation ConvertLeadToProjectRequest(
    $leadId: ID!
    $images: [LeadConversionImageInput!]!
  ) {
    convertLeadToProjectRequest(leadId: $leadId, images: $images) {
      failedImageUrls
      lead {
        id
        projectRequestId
        updatedAt
      }
    }
  }
`

export const SEND_PROJECT_REQUEST_EMAIL = gql`
  mutation SendProjectRequestEmail($leadId: ID!, $email: String) {
    sendProjectRequestEmail(leadId: $leadId, email: $email) {
      id
      email
      status
      followUpAt
      followUpEventUrl
      updatedAt
    }
  }
`

// Retryable: a failed send leaves the status alone
export const useSendProjectRequestEmail = (): useMutation.ResultTuple<
  SendProjectRequestEmailMutation,
  SendProjectRequestEmailMutationVariables
> =>
  useMutation<
    SendProjectRequestEmailMutation,
    SendProjectRequestEmailMutationVariables
  >(SEND_PROJECT_REQUEST_EMAIL, {
    refetchQueries: [GET_LEADS, GET_LEAD_ACTIVITY],
  })

export const useGetLeadSiteContent = (
  leadId: string
): useQuery.Result<GetLeadSiteContentQuery, GetLeadSiteContentQueryVariables> =>
  useQuery<GetLeadSiteContentQuery, GetLeadSiteContentQueryVariables>(
    GET_LEAD_SITE_CONTENT,
    // Not cache-first: screenshotUrl is presigned and expires
    { variables: { leadId }, fetchPolicy: 'cache-and-network' }
  )

export const useConvertLeadToProjectRequest = (): useMutation.ResultTuple<
  ConvertLeadToProjectRequestMutation,
  ConvertLeadToProjectRequestMutationVariables
> =>
  useMutation<
    ConvertLeadToProjectRequestMutation,
    ConvertLeadToProjectRequestMutationVariables
  >(CONVERT_LEAD_TO_PROJECT_REQUEST)

export const useGetLeads = (
  filter?: GetLeadsQueryVariables['filter']
): useQuery.Result<GetLeadsQuery, GetLeadsQueryVariables> =>
  useQuery<GetLeadsQuery, GetLeadsQueryVariables>(GET_LEADS, {
    variables: { filter },
    fetchPolicy: 'cache-and-network',
  })

export const useGetDiscoveryRuns = (): useQuery.Result<GetDiscoveryRunsQuery> =>
  useQuery<GetDiscoveryRunsQuery>(GET_DISCOVERY_RUNS, {
    fetchPolicy: 'cache-and-network',
  })

// Refetch the lists so filtered views drop leads that no longer match
export const useSetLeadStatus = (): useMutation.ResultTuple<
  SetLeadStatusMutation,
  SetLeadStatusMutationVariables
> =>
  useMutation<SetLeadStatusMutation, SetLeadStatusMutationVariables>(
    SET_LEAD_STATUS,
    { refetchQueries: [GET_LEADS, GET_LEAD_ACTIVITY] }
  )

export const useGetLeadActivity = (
  leadId: string
): useQuery.Result<GetLeadActivityQuery, GetLeadActivityQueryVariables> =>
  useQuery<GetLeadActivityQuery, GetLeadActivityQueryVariables>(
    GET_LEAD_ACTIVITY,
    { variables: { leadId }, fetchPolicy: 'cache-and-network' }
  )

export const useScheduleLeadFollowUp = (): useMutation.ResultTuple<
  ScheduleLeadFollowUpMutation,
  ScheduleLeadFollowUpMutationVariables
> =>
  useMutation<
    ScheduleLeadFollowUpMutation,
    ScheduleLeadFollowUpMutationVariables
  >(SCHEDULE_LEAD_FOLLOW_UP, {
    refetchQueries: [GET_LEADS, GET_LEAD_ACTIVITY],
  })

export const useSyncLeadFollowUp = (): useMutation.ResultTuple<
  SyncLeadFollowUpMutation,
  SyncLeadFollowUpMutationVariables
> =>
  useMutation<SyncLeadFollowUpMutation, SyncLeadFollowUpMutationVariables>(
    SYNC_LEAD_FOLLOW_UP
  )
