import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useGetProjectFiles } from '@/apiClients'

import { ProjectFilesPanel } from './ProjectFilesPanel'

vi.mock('@/apiClients', () => ({
  uploadProjectFile: vi.fn(),
  uploadProjectLogo: vi.fn(),
  useGetProjectFiles: vi.fn(),
}))

const mockUseGetProjectFiles = vi.mocked(useGetProjectFiles)

const openFiles = (): void => {
  render(<ProjectFilesPanel projectId='project-1' onChangedAction={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /files & photos/i }))
}

describe('ProjectFilesPanel', () => {
  it('renders loading state', () => {
    mockUseGetProjectFiles.mockReturnValue({
      data: undefined,
      loading: true,
      error: undefined,
      refetch: vi.fn(),
    } as any)

    openFiles()

    expect(screen.getByText('Loading files...')).toBeInTheDocument()
  })

  it('renders error state', () => {
    mockUseGetProjectFiles.mockReturnValue({
      data: undefined,
      loading: false,
      error: new Error('failed'),
      refetch: vi.fn(),
    } as any)

    openFiles()

    expect(screen.getByText('Failed to load files.')).toBeInTheDocument()
  })

  it('renders the files list once loaded', () => {
    mockUseGetProjectFiles.mockReturnValue({
      data: {
        projectFiles: [
          {
            id: 'file-1',
            fileName: 'brief.pdf',
            originalFileName: 'brief.pdf',
            fileSize: 1024,
            contentType: 'application/pdf',
            caption: null,
            placement: null,
            uploadedAt: '2024-01-01T00:00:00.000Z',
            downloadUrl: null,
          },
        ],
      },
      loading: false,
      error: undefined,
      refetch: vi.fn(),
    } as any)

    openFiles()

    expect(
      screen.getByRole('button', { name: 'brief.pdf' })
    ).toBeInTheDocument()
  })

  it('opens the upload modal with a single header when the add tile is clicked', () => {
    mockUseGetProjectFiles.mockReturnValue({
      data: { projectFiles: [] },
      loading: false,
      error: undefined,
      refetch: vi.fn(),
    } as any)

    openFiles()

    fireEvent.click(screen.getByRole('button', { name: 'Upload file' }))

    expect(screen.getAllByText('UPLOAD FILE')).toHaveLength(1)
  })
})
