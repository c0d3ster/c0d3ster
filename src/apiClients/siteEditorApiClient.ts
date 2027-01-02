import { useMutation, useQuery } from '@apollo/client/react'
import { gql } from 'graphql-tag'

import type {
  DiscardSiteEditMutation,
  DiscardSiteEditMutationVariables,
  GetSiteEditorQuery,
  GetSiteEditorQueryVariables,
  GetSiteEditQuery,
  GetSiteEditQueryVariables,
  GetSiteEditsQuery,
  GetSiteEditsQueryVariables,
  PublishSiteEditMutation,
  PublishSiteEditMutationVariables,
  RevertSiteEditMutation,
  RevertSiteEditMutationVariables,
  SaveSiteDraftMutation,
  SaveSiteDraftMutationVariables,
} from '@/graphql/generated/graphql'

const SITE_EDIT_FRAGMENT = gql`
  fragment SiteEditFields on SiteEdit {
    id
    projectId
    createdBy
    source
    status
    changes {
      slotId
      kind
      before
      after
    }
    prNumber
    mergedSha
    error
    publishStartedAt
    publishedAt
    createdAt
    updatedAt
  }
`

export const GET_SITE_EDITOR = gql`
  query GetSiteEditor($projectId: ID!) {
    siteEditor(projectId: $projectId) {
      access {
        canOpen
        canEditText
        canReplacePhoto
        canEditGallery
        canRequestAiChange
        canRequestQuote
      }
      setup {
        bridgeInstalled
        imageHostAllowed
        aiWorkflowPresent
      }
      manifest {
        commitSha
        indexedAt
        slots {
          id
          kind
          value
          context
        }
      }
      draft {
        ...SiteEditFields
      }
      staleSlotIds
      inProgress {
        ...SiteEditFields
      }
      latestFailed {
        ...SiteEditFields
      }
    }
  }
  ${SITE_EDIT_FRAGMENT}
`

export const GET_SITE_EDIT = gql`
  query GetSiteEdit($id: ID!) {
    siteEdit(id: $id) {
      ...SiteEditFields
    }
  }
  ${SITE_EDIT_FRAGMENT}
`

export const GET_SITE_EDITS = gql`
  query GetSiteEdits($projectId: ID!) {
    siteEdits(projectId: $projectId) {
      ...SiteEditFields
    }
  }
  ${SITE_EDIT_FRAGMENT}
`

export const SAVE_SITE_DRAFT = gql`
  mutation SaveSiteDraft(
    $projectId: ID!
    $changes: [SiteChangeInput!]!
    $commitSha: String!
    $draftUpdatedAt: String
  ) {
    saveSiteDraft(
      projectId: $projectId
      changes: $changes
      commitSha: $commitSha
      draftUpdatedAt: $draftUpdatedAt
    ) {
      ...SiteEditFields
    }
  }
  ${SITE_EDIT_FRAGMENT}
`

export const PUBLISH_SITE_EDIT = gql`
  mutation PublishSiteEdit($id: ID!) {
    publishSiteEdit(id: $id) {
      ...SiteEditFields
    }
  }
  ${SITE_EDIT_FRAGMENT}
`

export const DISCARD_SITE_EDIT = gql`
  mutation DiscardSiteEdit($id: ID!) {
    discardSiteEdit(id: $id) {
      ...SiteEditFields
    }
  }
  ${SITE_EDIT_FRAGMENT}
`

export const REVERT_SITE_EDIT = gql`
  mutation RevertSiteEdit($id: ID!) {
    revertSiteEdit(id: $id) {
      ...SiteEditFields
    }
  }
  ${SITE_EDIT_FRAGMENT}
`

export const useGetSiteEditor = (projectId: string) =>
  useQuery<GetSiteEditorQuery, GetSiteEditorQueryVariables>(GET_SITE_EDITOR, {
    variables: { projectId },
    fetchPolicy: 'cache-and-network',
  })

// Asking is what moves a publishing edit along, so pass `pollInterval` until it finishes
export const useGetSiteEdit = (id: string, pollInterval = 0, skip = false) =>
  useQuery<GetSiteEditQuery, GetSiteEditQueryVariables>(GET_SITE_EDIT, {
    variables: { id },
    pollInterval,
    skip,
    fetchPolicy: 'network-only',
  })

export const useGetSiteEdits = (projectId: string) =>
  useQuery<GetSiteEditsQuery, GetSiteEditsQueryVariables>(GET_SITE_EDITS, {
    variables: { projectId },
    fetchPolicy: 'cache-and-network',
  })

export const useSaveSiteDraft = () =>
  useMutation<SaveSiteDraftMutation, SaveSiteDraftMutationVariables>(
    SAVE_SITE_DRAFT
  )

export const usePublishSiteEdit = () =>
  useMutation<PublishSiteEditMutation, PublishSiteEditMutationVariables>(
    PUBLISH_SITE_EDIT
  )

export const useDiscardSiteEdit = () =>
  useMutation<DiscardSiteEditMutation, DiscardSiteEditMutationVariables>(
    DISCARD_SITE_EDIT
  )

export const useRevertSiteEdit = () =>
  useMutation<RevertSiteEditMutation, RevertSiteEditMutationVariables>(
    REVERT_SITE_EDIT
  )
