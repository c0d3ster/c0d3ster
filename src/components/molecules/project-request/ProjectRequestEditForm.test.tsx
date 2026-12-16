import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ProjectFeature, ProjectType } from '@/graphql/generated/graphql'

import { ProjectRequestEditForm } from './ProjectRequestEditForm'

const mockUpdate = vi.fn()
vi.mock('@/apiClients/projectRequestApiClient', () => ({
  useUpdateProjectRequest: () => [mockUpdate, { loading: false }],
}))

const request = {
  id: 'request-1',
  projectName: 'Alpha Plumbing',
  projectType: ProjectType.Website,
  description: 'Website for Alpha Plumbing, a plumber in Winchester.',
  features: [ProjectFeature.Seo],
  budget: 600,
  timeline: '2 weeks',
  additionalInfo: 'Rating: 4.5',
}

const onClose = vi.fn()

const save = (): void => {
  fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
}

const sentInput = (): Record<string, unknown> =>
  mockUpdate.mock.calls[0]?.[0].variables.input

describe('ProjectRequestEditForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUpdate.mockResolvedValue({})
  })

  it('saves the edited scope and closes', async () => {
    render(<ProjectRequestEditForm request={request} onClose={onClose} />)
    fireEvent.click(screen.getByLabelText('Online Booking'))
    fireEvent.change(screen.getByLabelText(/budget/i), {
      target: { value: '850' },
    })
    save()

    await waitFor(() => expect(onClose).toHaveBeenCalled())

    expect(mockUpdate).toHaveBeenCalledWith({
      variables: {
        id: 'request-1',
        input: {
          projectName: 'Alpha Plumbing',
          projectType: ProjectType.Website,
          description: request.description,
          features: [ProjectFeature.Seo, ProjectFeature.OnlineBooking],
          budget: 850,
          timeline: '2 weeks',
          additionalInfo: 'Rating: 4.5',
        },
      },
    })
  })

  it('sends null for cleared fields and an empty list for cleared features', async () => {
    render(<ProjectRequestEditForm request={request} onClose={onClose} />)
    fireEvent.click(screen.getByRole('checkbox', { checked: true }))
    for (const label of [/budget/i, /timeline/i, /additional information/i]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: '' } })
    }
    save()

    await waitFor(() => expect(onClose).toHaveBeenCalled())

    expect(sentInput()).toMatchObject({
      features: [],
      budget: null,
      timeline: null,
      additionalInfo: null,
    })
  })

  it('leaves features null when none were ever picked', async () => {
    render(
      <ProjectRequestEditForm
        request={{ ...request, features: null }}
        onClose={onClose}
      />
    )
    save()

    await waitFor(() => expect(onClose).toHaveBeenCalled())

    expect(sentInput().features).toBeNull()
  })

  it('shows validation errors instead of saving', () => {
    render(<ProjectRequestEditForm request={request} onClose={onClose} />)
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: 'Too short' },
    })
    save()

    expect(screen.getByText(/at least 20 characters/i)).toBeInTheDocument()
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('stays open when saving fails', async () => {
    mockUpdate.mockRejectedValue(new Error('nope'))
    render(<ProjectRequestEditForm request={request} onClose={onClose} />)
    save()

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/budget/i)).toHaveValue(600)
  })
})
