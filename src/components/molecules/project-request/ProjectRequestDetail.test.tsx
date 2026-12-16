import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useGetProjectRequestById } from '@/apiClients/projectRequestApiClient'
import { useGetMe } from '@/apiClients/userApiClient'
import {
  ProjectFeature,
  ProjectStatus,
  ProjectType,
} from '@/graphql/generated/graphql'
import { createMockProjectRequest } from '@/tests/mocks'

import { ProjectRequestDetail } from './ProjectRequestDetail'

// ProjectRequestActions uses the resend claim email hook
const mockResendClaimEmail = vi.fn()
vi.mock('@/apiClients', () => ({
  useResendProjectRequestClaimEmail: () => [
    mockResendClaimEmail,
    { loading: false },
  ],
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/apiClients/projectRequestApiClient', () => ({
  useGetProjectRequestById: vi.fn(),
  useApproveProjectRequest: () => [vi.fn()],
  useUpdateProjectRequestStatus: () => [vi.fn()],
  useUpdateProjectRequest: () => [vi.fn(), { loading: false }],
}))

vi.mock('@/apiClients/userApiClient', () => ({
  useGetMe: vi.fn(),
}))

vi.mock('./FeatureList', () => ({
  FeatureList: () => <div data-testid='feature-list' />,
}))

const mockUseGetProjectRequestById = vi.mocked(useGetProjectRequestById)
const mockUseGetMe = vi.mocked(useGetMe)

const mockMeWithRole = (role: string): void => {
  mockUseGetMe.mockReturnValue({
    data: { me: { role } },
  } as ReturnType<typeof useGetMe>)
}

const mockRequest = createMockProjectRequest({
  id: '1',
  title: 'My Website',
  projectName: 'my-website',
  description: 'A personal portfolio site',
  projectType: ProjectType.WebApp,
  budget: 2500,
  timeline: '6 weeks',
  additionalInfo: 'Prefer dark theme',
  status: ProjectStatus.InReview,
  features: [ProjectFeature.Database, ProjectFeature.Auth],
  statusUpdates: [
    {
      __typename: 'StatusUpdate',
      id: 'su-1',
      newStatus: ProjectStatus.InReview,
      updateMessage: 'We are reviewing your request',
      createdAt: '2024-02-01T00:00:00Z',
    },
  ],
})

describe('ProjectRequestDetail', () => {
  beforeEach(() => {
    mockMeWithRole('client')
  })

  it('renders loading state', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: undefined,
      loading: true,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText('Loading...')).toBeInTheDocument()
  })

  it('renders error state with back link when request not found', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: undefined,
      loading: false,
      error: new Error('Not found'),
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText(/request not found/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to dashboard/i })).toHaveAttribute(
      'href',
      '/dashboard'
    )
  })

  it('renders error state when data is missing', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: null },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText(/request not found/i)).toBeInTheDocument()
  })

  it('renders project request title and type', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText('My Website')).toBeInTheDocument()
    expect(screen.getByText('WebApp')).toBeInTheDocument()
  })

  it('renders budget and timeline', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText('$2,500')).toBeInTheDocument()
    expect(screen.getByText('6 weeks')).toBeInTheDocument()
  })

  it('renders description', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText('A personal portfolio site')).toBeInTheDocument()
  })

  it('renders features section when features exist', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByTestId('feature-list')).toBeInTheDocument()
  })

  it('renders additional info when present', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText('Prefer dark theme')).toBeInTheDocument()
  })

  it('renders status updates', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(
      screen.getByText('We are reviewing your request')
    ).toBeInTheDocument()
  })

  it('omits additional info section when not present', () => {
    const requestWithoutInfo = createMockProjectRequest({
      ...mockRequest,
      additionalInfo: null,
    })
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: requestWithoutInfo },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.queryByText('Additional Info')).not.toBeInTheDocument()
  })

  it('omits status updates section when empty', () => {
    const requestWithoutUpdates = createMockProjectRequest({
      ...mockRequest,
      statusUpdates: [],
    })
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: requestWithoutUpdates },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.queryByText('Updates')).not.toBeInTheDocument()
  })

  it('falls back to projectName when title is absent', () => {
    const requestWithoutTitle = createMockProjectRequest({
      ...mockRequest,
      title: undefined,
      projectName: 'my-website',
    })
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: requestWithoutTitle },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText('my-website')).toBeInTheDocument()
  })

  it('shows review actions to admins', () => {
    mockMeWithRole('admin')
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(
      screen.getByRole('button', { name: /approve & create project/i })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reject/i })).toBeInTheDocument()
  })

  it.each([
    ['no one has been emailed', null, /no client has been sent this request/i],
    ['a claim is pending', 'owner@example.com', /waiting for owner@example.com/i],
  ])('says the request is unclaimed when %s', (_, contactEmail, message) => {
    mockMeWithRole('admin')
    mockUseGetProjectRequestById.mockReturnValue({
      data: {
        projectRequest: createMockProjectRequest({
          ...mockRequest,
          user: null,
          contactEmail,
        }),
      },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(screen.getByText(message)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /approve & create project/i })
    ).toBeDisabled()
  })

  it('lets admins open and cancel the edit form', () => {
    mockMeWithRole('admin')
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)
    fireEvent.click(screen.getByRole('button', { name: /edit request/i }))

    expect(screen.getByLabelText(/budget/i)).toHaveValue(2500)

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))

    expect(screen.getByText('$2,500')).toBeInTheDocument()
  })

  it.each([
    ['a client', 'client', ProjectStatus.Requested],
    ['an approved request', 'admin', ProjectStatus.Approved],
  ])('does not offer editing for %s', (_, role, status) => {
    mockMeWithRole(role)
    mockUseGetProjectRequestById.mockReturnValue({
      data: {
        projectRequest: createMockProjectRequest({ ...mockRequest, status }),
      },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(
      screen.queryByRole('button', { name: /edit request/i })
    ).not.toBeInTheDocument()
  })

  it('hides review actions from non-admins', () => {
    mockUseGetProjectRequestById.mockReturnValue({
      data: { projectRequest: mockRequest },
      loading: false,
      error: undefined,
    } as ReturnType<typeof useGetProjectRequestById>)

    render(<ProjectRequestDetail id='1' />)

    expect(
      screen.queryByRole('button', { name: /approve & create project/i })
    ).not.toBeInTheDocument()
  })
})
