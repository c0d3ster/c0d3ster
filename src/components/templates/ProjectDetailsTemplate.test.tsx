import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ProjectStatus, UserRole } from '@/graphql/generated/graphql'
import { createMockFullProject } from '@/tests/mocks'

import { ProjectDetailsTemplate } from './ProjectDetailsTemplate'

// Mock only the API clients that ProjectDetailsTemplate actually uses
const mockGetMe = vi.fn()
const mockUseResolvedFileUrl = vi.fn()
const mockGetProjectFiles = vi.fn()
const mockGetProjectInvoices = vi.fn()

// Mock the specific functions we need, let the rest use real implementations
const mockProvisionProjectRepo = vi.fn()

vi.mock('@/apiClients', async () => {
  const actual = await vi.importActual('@/apiClients')
  return {
    ...actual,
    useGetMe: () => mockGetMe(),
    useResolvedFileUrl: (key?: string | null) => mockUseResolvedFileUrl(key),
    useProvisionProjectRepo: () => [mockProvisionProjectRepo, { loading: false }],
    useUpdateProject: () => [vi.fn(), { loading: false }],
    useUpdateProjectStatus: () => [vi.fn(), { loading: false }],
    useAssignProject: () => [vi.fn(), { loading: false }],
    useGetProjectFiles: () => mockGetProjectFiles(),
    useGetProjectInvoices: () => mockGetProjectInvoices(),
  }
})

// Mock next/navigation
vi.mock('next/navigation', () => ({
  __esModule: true,
  default: {},

  useRouter: () => ({
    back: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}))

// Use global mocks from test setup

const mockProject = createMockFullProject({
  status: ProjectStatus.Completed,
  projectName: 'TestProject',
  description: 'This is a detailed description of the test project.',
  featured: true,
  progressPercentage: 100,
  actualCompletionDate: '2024-02-28',
  client: {
    id: 'client1',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john@example.com',
  },
  developer: {
    id: 'dev1',
    firstName: 'Jane',
    lastName: 'Smith',
    email: 'jane@example.com',
  },
})

describe('ProjectDetailsTemplate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Set up default mock behavior
    mockGetMe.mockReturnValue({
      data: { me: null },
      loading: false,
    })
    mockUseResolvedFileUrl.mockImplementation((key?: string | null) => ({
      url: key ?? undefined,
      loading: false,
    }))
    mockGetProjectInvoices.mockReturnValue({
      data: { getProjectInvoices: [] },
      loading: false,
    })
    mockGetProjectFiles.mockReturnValue({
      data: { projectFiles: [] },
      loading: false,
      error: undefined,
      refetch: vi.fn(),
    })
  })

  it('renders project header with correct information', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(screen.getByText('TestProject')).toBeInTheDocument()
    expect(screen.getByText('Test Project')).toBeInTheDocument()
    expect(screen.getByText('A test project overview')).toBeInTheDocument()
  })

  it('renders project header with projectName when title is not available', () => {
    const projectWithoutTitle = { ...mockProject, title: undefined }
    render(<ProjectDetailsTemplate project={projectWithoutTitle} />)

    // Check that projectName appears in the h1 heading
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'TestProject'
    )
    // Check that projectName appears in the subtitle paragraph (there are 2 elements with this text)
    expect(screen.getAllByText('TestProject')).toHaveLength(2)
    expect(screen.getByText('A test project overview')).toBeInTheDocument()
  })

  it('renders project logo when available', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    const logo = screen.getByTestId('next-image')

    expect(logo).toBeInTheDocument()
    expect(logo).toHaveAttribute('data-src', '/test-logo.png')
  })

  it('shows the site preview instead of the logo once there is one', () => {
    render(
      <ProjectDetailsTemplate
        project={{ ...mockProject, sitePreviewUrl: 'https://r2.test/preview' }}
      />
    )

    expect(screen.getByTestId('next-image')).toHaveAttribute(
      'data-src',
      'https://r2.test/preview'
    )
  })

  it('renders status badge with correct styling', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    const statusBadge = screen.getByText('COMPLETED')

    expect(statusBadge).toBeInTheDocument()
    expect(statusBadge).toHaveClass(
      'border-green-400/40',
      'bg-green-400/20',
      'text-green-400'
    )
  })

  it('renders completion progress when progressPercentage is set and below 100', () => {
    const inProgressProject = { ...mockProject, progressPercentage: 75 }
    render(<ProjectDetailsTemplate project={inProgressProject} />)

    expect(screen.getByText('PROGRESS')).toBeInTheDocument()
    expect(screen.getByText('75%')).toBeInTheDocument()
  })

  it('does not render progress block when progressPercentage is null', () => {
    const noProgress = { ...mockProject, progressPercentage: null }
    render(<ProjectDetailsTemplate project={noProgress} />)

    expect(screen.queryByText('PROGRESS')).not.toBeInTheDocument()
  })

  it('does not render progress block when progressPercentage is 100', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(screen.queryByText('PROGRESS')).not.toBeInTheDocument()
  })

  it('renders a LIVE bar instead of a percentage for a live project', () => {
    const liveProject = {
      ...mockProject,
      status: ProjectStatus.Live,
      progressPercentage: 70,
    }
    render(<ProjectDetailsTemplate project={liveProject} />)

    expect(screen.getByText('PROGRESS')).toBeInTheDocument()
    expect(screen.getAllByText('LIVE').length).toBeGreaterThan(0)
    expect(screen.queryByText('70%')).not.toBeInTheDocument()
  })

  it('renders the LIVE bar even when no progress is stored', () => {
    const liveProject = {
      ...mockProject,
      status: ProjectStatus.Live,
      progressPercentage: null,
    }
    render(<ProjectDetailsTemplate project={liveProject} />)

    expect(screen.getByText('PROGRESS')).toBeInTheDocument()
  })

  it('renders technologies used section', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(screen.getByText('TECHNOLOGIES USED')).toBeInTheDocument()
    expect(screen.getByText('React')).toBeInTheDocument()
    expect(screen.getByText('TypeScript')).toBeInTheDocument()
    expect(screen.getByText('Tailwind')).toBeInTheDocument()
  })

  it('renders project details section', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(screen.getByText('PROJECT DETAILS')).toBeInTheDocument()
    expect(
      screen.getByText('This is a detailed description of the test project.')
    ).toBeInTheDocument()
  })

  it('renders access project button when liveUrl is available', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    const accessButton = screen.getByRole('link', { name: 'ACCESS PROJECT' })

    expect(accessButton).toBeInTheDocument()
    expect(accessButton).toHaveAttribute('href', 'https://testproject.com')
    expect(accessButton).toHaveAttribute('target', '_blank')
    expect(accessButton).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('does not render access project button when liveUrl is not available', () => {
    const projectWithoutUrl = { ...mockProject, liveUrl: undefined }
    render(<ProjectDetailsTemplate project={projectWithoutUrl} />)

    expect(
      screen.queryByRole('link', { name: 'ACCESS PROJECT' })
    ).not.toBeInTheDocument()
  })

  it('renders back button with correct link', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    const backButton = screen.getByRole('link', { name: 'BACK' })

    expect(backButton).toBeInTheDocument()
    expect(backButton).toHaveAttribute('href', '#')
  })

  it('does not render the additional files panel for unauthenticated visitors', () => {
    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(
      screen.queryByRole('button', { name: /files & photos/i })
    ).not.toBeInTheDocument()
  })

  it('renders the additional files panel for the project client', () => {
    mockGetMe.mockReturnValue({
      data: { me: { id: mockProject.clientId, role: UserRole.Client } },
      loading: false,
    })

    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(
      screen.getByRole('button', { name: /files & photos/i })
    ).toBeInTheDocument()
  })

  it('renders the additional files panel for an admin who is not the client or developer', () => {
    mockGetMe.mockReturnValue({
      data: { me: { id: 'some-other-admin-id', role: UserRole.Admin } },
      loading: false,
    })

    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(
      screen.getByRole('button', { name: /files & photos/i })
    ).toBeInTheDocument()
  })

  it('shows the invoices panel to admins only', () => {
    mockGetMe.mockReturnValue({
      data: { me: { id: 'some-other-admin-id', role: UserRole.Admin } },
      loading: false,
    })
    const { unmount } = render(<ProjectDetailsTemplate project={mockProject} />)

    expect(screen.getByRole('tab', { name: 'INVOICES' })).toBeInTheDocument()

    unmount()

    mockGetMe.mockReturnValue({
      data: { me: { id: mockProject.clientId, role: UserRole.Client } },
      loading: false,
    })
    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(screen.queryByRole('tab', { name: 'INVOICES' })).not.toBeInTheDocument()
  })

  describe('assign banner', () => {
    const unassignedApproved = {
      ...mockProject,
      status: ProjectStatus.Approved,
      developerId: null,
      developer: null,
    }

    it('shows for a developer when the project is approved and unassigned', () => {
      mockGetMe.mockReturnValue({
        data: { me: { id: 'dev2', role: UserRole.Developer } },
        loading: false,
      })
      render(<ProjectDetailsTemplate project={unassignedApproved} />)

      expect(
        screen.getByRole('button', { name: 'ASSIGN TO ME' })
      ).toBeInTheDocument()
    })

    it('does not show once a developer is assigned', () => {
      mockGetMe.mockReturnValue({
        data: { me: { id: 'dev2', role: UserRole.Developer } },
        loading: false,
      })
      render(
        <ProjectDetailsTemplate
          project={{ ...unassignedApproved, developerId: 'dev1' }}
        />
      )

      expect(
        screen.queryByRole('button', { name: 'ASSIGN TO ME' })
      ).not.toBeInTheDocument()
    })

    it('does not show for clients', () => {
      mockGetMe.mockReturnValue({
        data: { me: { id: mockProject.clientId, role: UserRole.Client } },
        loading: false,
      })
      render(<ProjectDetailsTemplate project={unassignedApproved} />)

      expect(
        screen.queryByRole('button', { name: 'ASSIGN TO ME' })
      ).not.toBeInTheDocument()
    })
  })

  describe('staff panel', () => {
    it('shows the update and internal tabs to an admin', () => {
      mockGetMe.mockReturnValue({
        data: { me: { id: 'some-other-admin-id', role: UserRole.Admin } },
        loading: false,
      })
      render(<ProjectDetailsTemplate project={mockProject} />)

      expect(screen.getByRole('tab', { name: 'UPDATE' })).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: 'NOTES' })).toBeInTheDocument()
    })

    it('opens a tab on click and collapses when it is clicked again', () => {
      mockGetMe.mockReturnValue({
        data: { me: { id: 'some-other-admin-id', role: UserRole.Admin } },
        loading: false,
      })
      render(<ProjectDetailsTemplate project={mockProject} />)
      const notesTab = screen.getByRole('tab', { name: 'NOTES' })

      expect(notesTab).toHaveAttribute('aria-selected', 'false')

      fireEvent.click(notesTab)

      expect(notesTab).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByText('Internal notes')).toBeVisible()

      fireEvent.click(notesTab)

      expect(notesTab).toHaveAttribute('aria-selected', 'false')
      expect(screen.getByText('Internal notes')).not.toBeVisible()
    })

    describe('default open tab', () => {
      const adminProject = (
        status: ProjectStatus,
        developerId: string | null
      ) => ({ ...mockProject, status, developerId })

      beforeEach(() => {
        mockGetMe.mockReturnValue({
          data: { me: { id: 'some-other-admin-id', role: UserRole.Admin } },
          loading: false,
        })
      })

      it.each([
        [ProjectStatus.Approved, null, 'NOTES'],
        [ProjectStatus.Approved, 'dev1', 'INVOICES'],
        [ProjectStatus.InProgress, 'dev1', 'UPDATE'],
        [ProjectStatus.InTesting, 'dev1', 'UPDATE'],
        [ProjectStatus.ReadyForLaunch, 'dev1', 'INVOICES'],
      ])('%s with developer %s opens %s', (status, developerId, tabName) => {
        render(
          <ProjectDetailsTemplate project={adminProject(status, developerId)} />
        )

        expect(screen.getByRole('tab', { name: tabName })).toHaveAttribute(
          'aria-selected',
          'true'
        )
      })

      it.each([ProjectStatus.Completed, ProjectStatus.Cancelled])(
        'stays collapsed when %s',
        (status) => {
          render(
            <ProjectDetailsTemplate project={adminProject(status, 'dev1')} />
          )

          screen
            .getAllByRole('tab')
            .forEach((tab) =>
              expect(tab).toHaveAttribute('aria-selected', 'false')
            )
        }
      )

      it('falls back to collapsed when the wanted tab is admin-only', () => {
        mockGetMe.mockReturnValue({
          data: { me: { id: 'dev1', role: UserRole.Developer } },
          loading: false,
        })
        render(
          <ProjectDetailsTemplate
            project={adminProject(ProjectStatus.ReadyForLaunch, 'dev1')}
          />
        )

        screen
          .getAllByRole('tab')
          .forEach((tab) =>
            expect(tab).toHaveAttribute('aria-selected', 'false')
          )
      })
    })

    it('hides the staff panel from the project client', () => {
      mockGetMe.mockReturnValue({
        data: { me: { id: mockProject.clientId, role: UserRole.Client } },
        loading: false,
      })
      render(<ProjectDetailsTemplate project={mockProject} />)

      expect(screen.queryByRole('tab', { name: 'UPDATE' })).not.toBeInTheDocument()
    })
  })

  it('renders project without logo gracefully', () => {
    const projectWithoutLogo = { ...mockProject, logo: undefined }
    render(<ProjectDetailsTemplate project={projectWithoutLogo} />)

    expect(screen.queryByAltText('Test Project logo')).not.toBeInTheDocument()
  })

  it('shows a loading state instead of the no-logo fallback while the logo URL resolves', () => {
    mockUseResolvedFileUrl.mockReturnValue({ url: undefined, loading: true })

    render(<ProjectDetailsTemplate project={mockProject} />)

    expect(screen.getByText('Loading logo...')).toBeInTheDocument()
    expect(screen.queryByAltText('Test Project logo')).not.toBeInTheDocument()
  })

  it('renders project without description with fallback text', () => {
    const projectWithoutDescription = { ...mockProject, description: '' }
    render(<ProjectDetailsTemplate project={projectWithoutDescription} />)

    expect(
      screen.getByText('Project details coming soon...')
    ).toBeInTheDocument()
  })

  it('renders in-progress status with correct styling', () => {
    const inProgressProject = {
      ...mockProject,
      status: ProjectStatus.InProgress,
    }
    render(<ProjectDetailsTemplate project={inProgressProject} />)

    const statusBadge = screen.getByText('IN PROGRESS')

    expect(statusBadge).toHaveClass(
      'border-yellow-400/40',
      'bg-yellow-400/20',
      'text-yellow-400'
    )
  })
})
