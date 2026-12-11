import { clerkClient } from '@clerk/nextjs/server'

import { GOOGLE_CALENDAR_EVENTS_SCOPE } from '@/constants'
import { CalendarSyncStatus } from '@/graphql/schema'
import { logger } from '@/libs/Logger'

const EVENTS_URL =
  'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const EVENT_MINUTES = 30
const REMINDER_MINUTES = 30

type CalendarEventInput = {
  // Set when the follow up already has an event, so it is updated in place
  eventId: string | null
  summary: string
  description: string
  location: string | null
  start: Date
  timeZone: string
}

export type CalendarEventResult =
  | { status: CalendarSyncStatus.Synced; eventId: string; url: string | null }
  | {
      status: Exclude<CalendarSyncStatus, CalendarSyncStatus.Synced>
    }

type TokenResult =
  | { token: string }
  | { status: Exclude<CalendarSyncStatus, CalendarSyncStatus.Synced> }

type GoogleEvent = { id: string; htmlLink?: string }

type ClerkErrorDetail = { code?: string; message?: string; longMessage?: string }

// Error objects log as {} in JSON, so pull out what Clerk and fetch report
const describeError = (error: unknown): Record<string, unknown> => {
  if (!(error instanceof Error)) return { value: String(error) }
  const { errors, status } = error as Error & {
    errors?: ClerkErrorDetail[]
    status?: number
  }
  return {
    name: error.name,
    message: error.message,
    ...(status ? { status } : {}),
    ...(errors
      ? {
          errors: errors.map(({ code, message, longMessage }) => ({
            code,
            message: longMessage ?? message,
          })),
        }
      : {}),
  }
}

// Writes follow ups to the signed-in user's primary Google Calendar with the
// Google token Clerk holds from their sign in
export class GoogleCalendarService {
  async upsertEvent(
    clerkUserId: string,
    input: CalendarEventInput
  ): Promise<CalendarEventResult> {
    const tokenResult = await this.getAccessToken(clerkUserId)
    if ('status' in tokenResult) return tokenResult

    const body = JSON.stringify(this.toGoogleEvent(input))
    const headers = {
      Authorization: `Bearer ${tokenResult.token}`,
      'Content-Type': 'application/json',
    }

    try {
      if (input.eventId) {
        const res = await fetch(
          `${EVENTS_URL}/${encodeURIComponent(input.eventId)}`,
          { method: 'PATCH', headers, body }
        )
        // A deleted event comes back as 404 or 410, so make a new one
        if (res.status !== 404 && res.status !== 410) {
          return await this.toResult(res)
        }
      }
      const res = await fetch(EVENTS_URL, { method: 'POST', headers, body })
      return await this.toResult(res)
    } catch (error) {
      logger.error('Google Calendar request failed', {
        error: describeError(error),
      })
      return { status: CalendarSyncStatus.Failed }
    }
  }

  private async getAccessToken(clerkUserId: string): Promise<TokenResult> {
    try {
      const client = await clerkClient()
      const { data } = await client.users.getUserOauthAccessToken(
        clerkUserId,
        'google'
      )
      const [account] = data
      if (!account?.token) return { status: CalendarSyncStatus.NotConnected }
      if (!account.scopes?.includes(GOOGLE_CALENDAR_EVENTS_SCOPE)) {
        return { status: CalendarSyncStatus.NeedsAccess }
      }
      return { token: account.token }
    } catch (error) {
      // Clerk throws when it can't refresh an expired Google token, e.g. no
      // refresh token from the original sign in. A fresh Google consent fixes
      // that, so offer it instead of a dead end
      logger.error('Could not read the Google token from Clerk', {
        error: describeError(error),
      })
      return { status: CalendarSyncStatus.NeedsAccess }
    }
  }

  private async toResult(res: Response): Promise<CalendarEventResult> {
    if (res.ok) {
      const event = (await res.json()) as GoogleEvent
      return {
        status: CalendarSyncStatus.Synced,
        eventId: event.id,
        url: event.htmlLink ?? null,
      }
    }
    const text = await res.text()
    logger.error('Google Calendar rejected the event', {
      status: res.status,
      body: text,
    })
    // 401 is an expired or revoked grant; 403 with a scope error is missing access
    if (res.status === 401 || /insufficient.*scope/i.test(text)) {
      return { status: CalendarSyncStatus.NeedsAccess }
    }
    return { status: CalendarSyncStatus.Failed }
  }

  private toGoogleEvent({
    summary,
    description,
    location,
    start,
    timeZone,
  }: CalendarEventInput): Record<string, unknown> {
    const end = new Date(start.getTime() + EVENT_MINUTES * 60_000)
    return {
      summary,
      description,
      ...(location ? { location } : {}),
      start: { dateTime: start.toISOString(), timeZone },
      end: { dateTime: end.toISOString(), timeZone },
      reminders: {
        useDefault: false,
        overrides: [{ method: 'popup', minutes: REMINDER_MINUTES }],
      },
    }
  }
}
