import { useMutation, useQuery } from '@apollo/client/react'
import { gql } from 'graphql-tag'

import type {
  GetDiscoveryRunsQuery,
  GetLeadsQuery,
  GetLeadsQueryVariables,
  SetLeadStatusMutation,
  SetLeadStatusMutationVariables,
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
      greenfieldCount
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
      updatedAt
    }
  }
`

export const useGetLeads = (filter?: GetLeadsQueryVariables['filter']) =>
  useQuery<GetLeadsQuery, GetLeadsQueryVariables>(GET_LEADS, {
    variables: { filter },
    fetchPolicy: 'cache-and-network',
  })

export const useGetDiscoveryRuns = () =>
  useQuery<GetDiscoveryRunsQuery>(GET_DISCOVERY_RUNS, {
    fetchPolicy: 'cache-and-network',
  })

export const useSetLeadStatus = () =>
  useMutation<SetLeadStatusMutation, SetLeadStatusMutationVariables>(
    SET_LEAD_STATUS
  )
