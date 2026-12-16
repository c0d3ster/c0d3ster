import { useMutation, useQuery } from '@apollo/client/react'
import { gql } from 'graphql-tag'

import type {
  ApproveProjectRequestInput,
  ApproveProjectRequestMutation,
  ApproveProjectRequestMutationVariables,
  CreateProjectRequestMutation,
  CreateProjectRequestMutationVariables,
  GetProjectRequestByIdQuery,
  GetProjectRequestByIdQueryVariables,
  GetProjectRequestsQuery,
  InferProjectDetailsMutation,
  InferProjectDetailsMutationVariables,
} from '@/graphql/generated/graphql'

import {
  CreateProjectRequestDocument,
  GetProjectRequestsDocument,
  useApproveProjectRequestMutation,
  useClaimProjectRequestMutation,
  useCreateProjectRequestMutation,
  useCreateProjectRequestOnBehalfMutation,
  useGetProjectRequestsQuery,
  useResendProjectRequestClaimEmailMutation,
  useUpdateProjectRequestMutation,
} from '@/graphql/generated/graphql'
import { apolloClient } from '@/libs/ApolloClient'

import { PROJECT_REQUEST_DISPLAY_FRAGMENT } from './fragments'

// GraphQL Operations
export const GET_PROJECT_REQUESTS = gql`
  query GetProjectRequests {
    projectRequests {
      ...ProjectRequestDisplay
    }
  }
  ${PROJECT_REQUEST_DISPLAY_FRAGMENT}
`

export const GET_PROJECT_REQUEST_BY_ID = gql`
  query GetProjectRequestById($id: ID!) {
    projectRequest(id: $id) {
      ...ProjectRequestDisplay
    }
  }
  ${PROJECT_REQUEST_DISPLAY_FRAGMENT}
`

export const CREATE_PROJECT_REQUEST = gql`
  mutation CreateProjectRequest($input: CreateProjectRequestInput!) {
    createProjectRequest(input: $input) {
      id
      projectName
      title
      overview
      description
      projectType
      budget
      timeline
      features
      contactPreference
      additionalInfo
      status
      createdAt
      updatedAt
    }
  }
`

export const CREATE_PROJECT_REQUEST_ON_BEHALF = gql`
  mutation CreateProjectRequestOnBehalf(
    $input: CreateProjectRequestOnBehalfInput!
  ) {
    createProjectRequestOnBehalf(input: $input) {
      id
      projectName
      contactEmail
      status
    }
  }
`

export const RESEND_PROJECT_REQUEST_CLAIM_EMAIL = gql`
  mutation ResendProjectRequestClaimEmail($id: ID!) {
    resendProjectRequestClaimEmail(id: $id)
  }
`

export const CLAIM_PROJECT_REQUEST = gql`
  mutation ClaimProjectRequest($token: String!) {
    claimProjectRequest(token: $token) {
      projectRequestId
      errorCode
    }
  }
`

export const INFER_PROJECT_DETAILS = gql`
  mutation InferProjectDetails($input: ProjectInferenceInput!) {
    inferProjectDetails(input: $input) {
      projectType
      features
      title
      overview
    }
  }
`

export const APPROVE_PROJECT_REQUEST = gql`
  mutation ApproveProjectRequest(
    $id: ID!
    $input: ApproveProjectRequestInput
  ) {
    approveProjectRequest(id: $id, input: $input)
  }
`

export const UPDATE_PROJECT_REQUEST = gql`
  mutation UpdateProjectRequest($id: ID!, $input: CreateProjectRequestInput!) {
    updateProjectRequest(id: $id, input: $input) {
      id
      description
      budget
      timeline
      features
      additionalInfo
      updatedAt
    }
  }
`

export const UPDATE_PROJECT_REQUEST_STATUS = gql`
  mutation UpdateProjectRequestStatus($id: ID!, $status: String!) {
    updateProjectRequestStatus(id: $id, status: $status) {
      id
      status
      updatedAt
    }
  }
`

// Hooks for components
export const useGetProjectRequests = () => useGetProjectRequestsQuery()
export const useGetProjectRequestById = (id: string) =>
  useQuery<GetProjectRequestByIdQuery, GetProjectRequestByIdQueryVariables>(
    GET_PROJECT_REQUEST_BY_ID,
    { variables: { id } }
  )
export const useCreateProjectRequest = () => useCreateProjectRequestMutation()
export const useCreateProjectRequestOnBehalf = () =>
  useCreateProjectRequestOnBehalfMutation()
export const useResendProjectRequestClaimEmail = () =>
  useResendProjectRequestClaimEmailMutation()
export const useClaimProjectRequest = () => useClaimProjectRequestMutation()
export const useInferProjectDetails = () =>
  useMutation<InferProjectDetailsMutation, InferProjectDetailsMutationVariables>(
    INFER_PROJECT_DETAILS
  )
export const useApproveProjectRequest = () =>
  useApproveProjectRequestMutation()
export const useUpdateProjectRequest = () => useUpdateProjectRequestMutation()
export const useUpdateProjectRequestStatus = () =>
  useMutation(UPDATE_PROJECT_REQUEST_STATUS)

// Async functions for SSR / non-hook usage
export const getProjectRequests = async () => {
  const result = await apolloClient.query<GetProjectRequestsQuery>({
    query: GetProjectRequestsDocument,
  })
  if (!result.data)
    throw new Error('No data returned from GetProjectRequests query')
  return result.data.projectRequests
}

export const createProjectRequest = async (
  input: CreateProjectRequestMutationVariables['input']
) => {
  const result = await apolloClient.mutate<
    CreateProjectRequestMutation,
    CreateProjectRequestMutationVariables
  >({
    mutation: CreateProjectRequestDocument,
    variables: { input },
  })
  if (!result.data)
    throw new Error('No data returned from CreateProjectRequest mutation')
  return result.data.createProjectRequest
}

export const approveProjectRequest = async (
  id: string,
  input?: ApproveProjectRequestInput
) => {
  const result = await apolloClient.mutate<
    ApproveProjectRequestMutation,
    ApproveProjectRequestMutationVariables
  >({
    mutation: APPROVE_PROJECT_REQUEST,
    variables: { id, input },
  })
  if (!result.data?.approveProjectRequest)
    throw new Error('No data returned from ApproveProjectRequest mutation')
  return result.data.approveProjectRequest
}
