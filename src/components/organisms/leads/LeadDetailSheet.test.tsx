import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  CalendarSyncStatus,
  LeadKind,
  LeadStatus,
} from '@/graphql/generated/graphql'
import { Toast } from '@/libs/Toast'

import type { Lead } from './leadMapUtils'

import { LeadDetailSheet } from './LeadDetailSheet'

const mockSetLeadStatus = vi.hoisted(() => vi.fn())
const mockScheduleFollowUp = vi.hoisted(() => vi.fn())
const mockSyncFollowUp = vi.hoisted(() => vi.fn())
const mockActivity = vi.hoisted(() => ({ entries: [] as unknown[] }))

vi.mock('@/apiClients/leadApiClient', () => ({
  useSetLeadStatus: () => [mockSetLeadStatus, { loading: false }],
  useScheduleLeadFollowUp: () => [mockScheduleFollowUp, { loading: false }],
  useSyncLeadFollowUp: () => [mockSyncFollowUp, { loading: false }],
  useGetLeadActivity: () => ({
    data: { leadActivity: mockActivity.entries },
    dataState: 'complete',
    error: undefined,
  }),
}))

const mockClerk = vi.hoisted(() => ({ user: null as unknown }))

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ user: mockClerk.user }),
  // No reverification needed in tests, so the fetcher runs as is
  useReverification: <T,>(fetcher: T): T => fetcher,
}))

vi.mock('@clerk/nextjs/errors', () => ({
  isClerkAPIResponseError: (error: unknown): boolean =>
    typeof error === 'object' && error !== null && 'clerkError' in error,
  isReverificationCancelledError: (): boolean => false,
}))

const lead: Lead = {
  id: 'lead-1',
  placeId: 'place-1',
  name: 'Alpha Plumbing',
  vertical: 'plumber',
  phone: '(757) 555-0100',
  kind: LeadKind.Scored,
  reviewCount: 40,
  score: 32.4,
  latitude: 36.85,
  longitude: -75.98,
  notes: 'no_ssl',
  signals: { visual: 20, seo: 40 },
  status: LeadStatus.Visited,
  lastSeenRunId: 'run',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

const renderSheet = (overrides: Partial<Lead> = {}): { onClose: () => void } => {
  const onClose = vi.fn()
  render(<LeadDetailSheet lead={{ ...lead, ...overrides }} onClose={onClose} />)
  return { onClose }
}

describe('LeadDetailSheet', () => {
  beforeEach(() => {
    mockSetLeadStatus.mockResolvedValue({ data: {} })
    mockScheduleFollowUp.mockReset()
    mockSyncFollowUp.mockReset()
    mockActivity.entries = []
  })

  it('asks for a date when follow up is picked and saves it with the note', async () => {
    mockScheduleFollowUp.mockResolvedValue({
      data: {
        scheduleLeadFollowUp: {
          calendarStatus: CalendarSyncStatus.Synced,
          lead: { id: 'lead-1' },
        },
      },
    })
    renderSheet()

    fireEvent.change(screen.getByLabelText('Note'), {
      target: { value: 'Call back after lunch' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'follow up' }))

    // Picking follow up opens the picker instead of saving
    expect(mockSetLeadStatus).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Follow up on'), {
      target: { value: '2026-12-15' },
    })
    fireEvent.change(screen.getByLabelText('At'), {
      target: { value: '14:30' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save follow up' }))

    await waitFor(() => expect(mockScheduleFollowUp).toHaveBeenCalledTimes(1))
    const { variables } = mockScheduleFollowUp.mock.calls[0]?.[0] ?? {}

    expect(variables).toMatchObject({
      leadId: 'lead-1',
      note: 'Call back after lunch',
      timeZone: expect.any(String),
    })
    expect(new Date(variables.followUpAt).getTime()).toBe(
      new Date('2026-12-15T14:30').getTime()
    )

    await waitFor(() =>
      expect(Toast.success).toHaveBeenCalledWith(
        'Follow up saved to your Google Calendar'
      ))
  })

  it('offers calendar access when Google has not granted it', async () => {
    mockSyncFollowUp.mockResolvedValue({
      data: {
        syncLeadFollowUp: {
          calendarStatus: CalendarSyncStatus.NeedsAccess,
          lead: { id: 'lead-1' },
        },
      },
    })
    renderSheet({
      status: LeadStatus.FollowUp,
      followUpAt: '2026-12-15T19:30:00.000Z',
      followUpEventUrl: null,
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Add to Google Calendar' })
    )

    expect(
      await screen.findByRole('button', { name: 'Allow calendar access' })
    ).toBeTruthy()
    expect(
      screen.getByRole('link', { name: /Add it by hand/ }).getAttribute('href')
    ).toContain('https://calendar.google.com/calendar/render?action=TEMPLATE')
  })

  it('offers to reconnect Google when the calendar call fails', async () => {
    mockSyncFollowUp.mockResolvedValue({
      data: {
        syncLeadFollowUp: {
          calendarStatus: CalendarSyncStatus.Failed,
          lead: { id: 'lead-1' },
        },
      },
    })
    renderSheet({
      status: LeadStatus.FollowUp,
      followUpAt: '2026-12-15T19:30:00.000Z',
      followUpEventUrl: null,
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Add to Google Calendar' })
    )

    expect(
      await screen.findByRole('button', { name: 'Reconnect Google' })
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Add to Google Calendar' })
    ).toBeTruthy()
  })

  it('shows why Clerk refused to open Google', async () => {
    mockClerk.user = {
      externalAccounts: [
        {
          provider: 'google',
          reauthorize: vi.fn().mockRejectedValue({
            clerkError: true,
            errors: [
              {
                code: 'invalid_redirect_url',
                message: 'bad url',
                longMessage: 'The redirect URL is not allowed',
              },
            ],
          }),
        },
      ],
    }
    mockSyncFollowUp.mockResolvedValue({
      data: {
        syncLeadFollowUp: {
          calendarStatus: CalendarSyncStatus.NeedsAccess,
          lead: { id: 'lead-1' },
        },
      },
    })
    renderSheet({
      status: LeadStatus.FollowUp,
      followUpAt: '2026-12-15T19:30:00.000Z',
      followUpEventUrl: null,
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'Add to Google Calendar' })
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Allow calendar access' })
    )

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Clerk: The redirect URL is not allowed (invalid_redirect_url)'
    )

    mockClerk.user = null
  })

  it('links the synced calendar event', () => {
    renderSheet({
      status: LeadStatus.FollowUp,
      followUpAt: '2026-12-15T19:30:00.000Z',
      followUpEventUrl: 'https://calendar.google.com/event?eid=1',
    })

    expect(
      screen
        .getByRole('link', { name: /In your Google Calendar/ })
        .getAttribute('href')
    ).toBe('https://calendar.google.com/event?eid=1')
  })

  it('shows the history with notes', () => {
    mockActivity.entries = [
      {
        id: 'a1',
        status: LeadStatus.Pitched,
        note: 'Owner wants a quote',
        followUpAt: null,
        createdAt: '2026-12-08T18:00:00.000Z',
      },
    ]
    renderSheet()

    const history = screen.getByRole('region', { name: 'History' })

    expect(history.textContent).toContain('pitched')
    expect(history.textContent).toContain('Owner wants a quote')
  })

  it('links the name to the website in a new tab', () => {
    renderSheet({ url: 'alpha.com' })

    const link = screen.getByRole('link', { name: /Alpha Plumbing/ })

    expect(link.getAttribute('href')).toBe('https://alpha.com/')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('leaves the name as plain text without a website', () => {
    renderSheet({ url: null })

    expect(screen.queryByRole('link', { name: /Alpha Plumbing/ })).toBeNull()
  })

  it('shows the name, score, top problems, call and directions', () => {
    renderSheet()

    expect(screen.getByRole('heading', { name: 'Alpha Plumbing' })).toBeTruthy()
    expect(screen.getByLabelText('Score').textContent).toBe('32')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'No secure connection (browsers warn "Not secure")',
      'Dated design',
      'Hard to find on Google',
    ])
    expect(screen.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:7575550100')
    expect(screen.getByRole('link', { name: 'Directions' }).getAttribute('href')).toContain(
      'https://www.google.com/maps/dir/'
    )
  })

  it('hides the call link for do not contact', () => {
    renderSheet({ status: LeadStatus.DoNotContact })

    expect(screen.queryByRole('link', { name: 'Call' })).toBeNull()
    expect(screen.queryByText(/tel:/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Directions' })).toBeTruthy()
  })

  it('saves the note with a status change', async () => {
    renderSheet()

    fireEvent.change(screen.getByLabelText('Note'), { target: { value: ' Owner wants a quote ' } })
    fireEvent.click(screen.getByRole('button', { name: 'pitched' }))

    await waitFor(() => expect(Toast.success).toHaveBeenCalledWith('Note saved'))

    expect(mockSetLeadStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: { leadId: 'lead-1', status: LeadStatus.Pitched, note: 'Owner wants a quote' },
        optimisticResponse: {
          setLeadStatus: expect.objectContaining({ id: 'lead-1', status: LeadStatus.Pitched }),
        },
      })
    )
    expect(screen.getByLabelText('Note')).toHaveProperty('value', '')
  })

  it('saves a note alone with the current status', async () => {
    renderSheet()

    expect(screen.getByRole('button', { name: 'Save note' })).toHaveProperty('disabled', true)

    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Closed on Mondays' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => expect(mockSetLeadStatus).toHaveBeenCalledTimes(1))

    expect(mockSetLeadStatus.mock.calls[0]?.[0].variables).toEqual({
      leadId: 'lead-1',
      status: LeadStatus.Visited,
      note: 'Closed on Mondays',
    })
  })

  it('sends a null note for a bare status change', async () => {
    renderSheet()

    fireEvent.click(screen.getByRole('button', { name: 'won' }))

    await waitFor(() => expect(Toast.success).toHaveBeenCalledWith('Status updated'))

    expect(mockSetLeadStatus.mock.calls[0]?.[0].variables.note).toBeNull()
  })

  it('keeps the note when saving fails', async () => {
    mockSetLeadStatus.mockRejectedValue(new Error('forbidden'))
    renderSheet()

    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Call back' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() => expect(Toast.error).toHaveBeenCalled())

    expect(screen.getByLabelText('Note')).toHaveProperty('value', 'Call back')
  })

  it('closes on the close button and Escape', () => {
    const { onClose } = renderSheet()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
