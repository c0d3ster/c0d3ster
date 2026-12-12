import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ClaimProjectRequest } from './ClaimProjectRequest'

const mockReplace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
}))

const mockSignOut = vi.fn()
vi.mock('@clerk/nextjs', () => ({
  useClerk: () => ({ signOut: mockSignOut }),
}))

const mockClaim = vi.fn()
vi.mock('@/apiClients', () => ({
  useClaimProjectRequest: () => [mockClaim],
}))

const claimResult = (result: {
  projectRequestId?: string | null
  errorCode?: string | null
}) => ({ data: { claimProjectRequest: result } })

describe('ClaimProjectRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('claims the request and opens it', async () => {
    mockClaim.mockResolvedValue(claimResult({ projectRequestId: 'req-1' }))

    render(<ClaimProjectRequest token='tok' />)

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/dashboard/project-requests/req-1')
    })

    expect(mockClaim).toHaveBeenCalledWith({ variables: { token: 'tok' } })
  })

  it('offers to switch accounts on an email mismatch', async () => {
    mockClaim.mockResolvedValue(claimResult({ errorCode: 'EMAIL_MISMATCH' }))

    render(<ClaimProjectRequest token='tok' />)

    const button = await screen.findByRole('button', { name: 'SWITCH ACCOUNT' })
    button.click()

    expect(mockSignOut).toHaveBeenCalledWith({
      redirectUrl: '/dashboard/claim/tok',
    })
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('explains an invalid link', async () => {
    mockClaim.mockResolvedValue(
      claimResult({ errorCode: 'PROJECT_REQUEST_NOT_FOUND' })
    )

    render(<ClaimProjectRequest token='tok' />)

    expect(await screen.findByText('This link is not valid.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'SWITCH ACCOUNT' })).toBeNull()
  })

  it('falls back to a generic message when the request fails', async () => {
    mockClaim.mockRejectedValue(new Error('network'))

    render(<ClaimProjectRequest token='tok' />)

    expect(
      await screen.findByText(/Something went wrong/)
    ).toBeInTheDocument()
  })
})
