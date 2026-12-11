import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GOOGLE_CALENDAR_EVENTS_SCOPE } from '@/constants'
import { CalendarSyncStatus } from '@/graphql/schema'

import { GoogleCalendarService } from './GoogleCalendarService'

const getUserOauthAccessToken = vi.hoisted(() => vi.fn())

vi.mock('@clerk/nextjs/server', () => ({
  clerkClient: async () => ({ users: { getUserOauthAccessToken } }),
}))

const input = {
  eventId: null,
  summary: 'Follow up: Alpha Plumbing',
  description: 'Phone: (757) 555-0100',
  location: '1 Good St',
  start: new Date('2026-12-15T14:00:00.000Z'),
  timeZone: 'America/New_York',
}

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status })

describe('GoogleCalendarService.upsertEvent', () => {
  const service = new GoogleCalendarService()
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    getUserOauthAccessToken.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    getUserOauthAccessToken.mockResolvedValue({
      data: [{ token: 'tok', scopes: ['openid', GOOGLE_CALENDAR_EVENTS_SCOPE] }],
    })
  })

  it('creates a 30 minute event on the primary calendar', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { id: 'evt-1', htmlLink: 'https://cal/1' })
    )

    await expect(service.upsertEvent('user_1', input)).resolves.toEqual({
      status: CalendarSyncStatus.Synced,
      eventId: 'evt-1',
      url: 'https://cal/1',
    })

    const [url, init] = fetchMock.mock.calls[0] ?? []

    expect(url).toBe(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events'
    )
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer tok')
    expect(JSON.parse(init.body)).toMatchObject({
      summary: 'Follow up: Alpha Plumbing',
      location: '1 Good St',
      start: { dateTime: '2026-12-15T14:00:00.000Z', timeZone: 'America/New_York' },
      end: { dateTime: '2026-12-15T14:30:00.000Z', timeZone: 'America/New_York' },
    })
  })

  it('updates an existing event in place', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { id: 'evt-1' }))

    await service.upsertEvent('user_1', { ...input, eventId: 'evt-1' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/events\/evt-1$/)
    expect(fetchMock.mock.calls[0]?.[1].method).toBe('PATCH')
  })

  it('makes a new event when the old one was deleted', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(410, {}))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'evt-2' }))

    await expect(
      service.upsertEvent('user_1', { ...input, eventId: 'evt-1' })
    ).resolves.toMatchObject({ eventId: 'evt-2' })
    expect(fetchMock.mock.calls[1]?.[1].method).toBe('POST')
  })

  it('reports needs access without calling Google when the scope is missing', async () => {
    getUserOauthAccessToken.mockResolvedValue({
      data: [{ token: 'tok', scopes: ['openid', 'email'] }],
    })

    await expect(service.upsertEvent('user_1', input)).resolves.toEqual({
      status: CalendarSyncStatus.NeedsAccess,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports not connected without a Google account', async () => {
    getUserOauthAccessToken.mockResolvedValue({ data: [] })

    await expect(service.upsertEvent('user_1', input)).resolves.toEqual({
      status: CalendarSyncStatus.NotConnected,
    })
  })

  it('asks for access again when Clerk cannot hand over the token', async () => {
    const error = Object.assign(new Error('Unprocessable Entity'), {
      status: 422,
      errors: [{ code: 'oauth_token_retrieval_error', message: 'refresh failed' }],
    })
    getUserOauthAccessToken.mockRejectedValue(error)

    await expect(service.upsertEvent('user_1', input)).resolves.toEqual({
      status: CalendarSyncStatus.NeedsAccess,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('maps an expired grant to needs access and other errors to failed', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { error: 'invalid' }))

    await expect(service.upsertEvent('user_1', input)).resolves.toEqual({
      status: CalendarSyncStatus.NeedsAccess,
    })

    fetchMock.mockResolvedValueOnce(jsonResponse(403, { error: 'API disabled' }))

    await expect(service.upsertEvent('user_1', input)).resolves.toEqual({
      status: CalendarSyncStatus.Failed,
    })
  })
})
