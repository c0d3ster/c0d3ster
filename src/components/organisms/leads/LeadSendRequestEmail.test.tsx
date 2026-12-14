import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { LeadStatus } from '@/graphql/generated/graphql'

import { LeadSendRequestEmail } from './LeadSendRequestEmail'

vi.mock('@/apiClients/leadApiClient', () => ({
  useSendProjectRequestEmail: () => [vi.fn(), { loading: false }],
}))

const warning = /stops working once this sends/

describe('LeadSendRequestEmail', () => {
  it('warns that a resend to a new address replaces the earlier link', () => {
    render(
      <LeadSendRequestEmail
        lead={{ id: 'lead-1', email: 'old@shop.com', status: LeadStatus.RequestSent }}
      />
    )

    expect(screen.queryByText(warning)).toBeNull()

    fireEvent.change(screen.getByLabelText('Send request to'), {
      target: { value: 'new@shop.com' },
    })

    expect(screen.getByText(warning)).toHaveTextContent('old@shop.com')
  })

  it('does not warn on a resend to the same address', () => {
    render(
      <LeadSendRequestEmail
        lead={{ id: 'lead-1', email: 'old@shop.com', status: LeadStatus.RequestSent }}
      />
    )

    fireEvent.change(screen.getByLabelText('Send request to'), {
      target: { value: ' Old@Shop.com ' },
    })

    expect(screen.queryByText(warning)).toBeNull()
  })

  it('does not warn before the first send', () => {
    render(
      <LeadSendRequestEmail
        lead={{ id: 'lead-1', email: 'old@shop.com', status: LeadStatus.Pitched }}
      />
    )

    fireEvent.change(screen.getByLabelText('Send request to'), {
      target: { value: 'new@shop.com' },
    })

    expect(screen.queryByText(warning)).toBeNull()
  })
})
