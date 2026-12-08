import type { Lead } from './leadMapUtils'

const DEFAULT_FOLLOW_UP_HOUR = 9
const EVENT_MINUTES = 30

const pad = (value: number): string => String(value).padStart(2, '0')

// Values for <input type="date"> and <input type="time">, in the phone's local time
export const toDateInputValue = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const toTimeInputValue = (date: Date): string =>
  `${pad(date.getHours())}:${pad(date.getMinutes())}`

// The saved date, or tomorrow at 9am for a new follow up
export const getDefaultFollowUp = (
  followUpAt: string | null | undefined,
  now: Date = new Date()
): Date => {
  if (followUpAt) {
    const saved = new Date(followUpAt)
    if (!Number.isNaN(saved.getTime())) return saved
  }
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(DEFAULT_FOLLOW_UP_HOUR, 0, 0, 0)
  return tomorrow
}

// Without a seconds or zone suffix, Date reads YYYY-MM-DDTHH:mm as local time
export const fromDateTimeInputs = (date: string, time: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const clock = /^\d{2}:\d{2}$/.test(time) ? time : '09:00'
  const parsed = new Date(`${date}T${clock}`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export const formatFollowUp = (followUpAt: string): string =>
  new Date(followUpAt).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

export const getTimeZone = (): string =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

// Google's compact UTC form: 20261215T140000Z
const toGoogleDate = (date: Date): string =>
  date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

// Prefilled Google Calendar page, for when the site can't write the event itself
export const getCalendarTemplateUrl = (
  lead: Pick<Lead, 'name' | 'phone' | 'address' | 'url'>,
  followUpAt: string
): string => {
  const start = new Date(followUpAt)
  const end = new Date(start.getTime() + EVENT_MINUTES * 60_000)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Follow up: ${lead.name}`,
    dates: `${toGoogleDate(start)}/${toGoogleDate(end)}`,
    details: [
      lead.phone && `Phone: ${lead.phone}`,
      lead.address && `Address: ${lead.address}`,
      lead.url && `Website: ${lead.url}`,
    ]
      .filter(Boolean)
      .join('\n'),
  })
  if (lead.address) params.set('location', lead.address)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

// After Google sends the user back, this reopens the lead and retries the calendar
export const CALENDAR_RETURN_PARAM = 'calendar'
export const LEAD_PARAM = 'lead'

export const getCalendarReturnUrl = (
  leadId: string,
  location: Pick<Location, 'origin' | 'pathname'>
): string => {
  const params = new URLSearchParams({
    [LEAD_PARAM]: leadId,
    [CALENDAR_RETURN_PARAM]: 'sync',
  })
  return `${location.origin}${location.pathname}?${params.toString()}`
}
