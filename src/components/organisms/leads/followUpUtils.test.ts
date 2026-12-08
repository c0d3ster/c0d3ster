import { describe, expect, it } from 'vitest'

import {
  fromDateTimeInputs,
  getCalendarReturnUrl,
  getCalendarTemplateUrl,
  getDefaultFollowUp,
  toDateInputValue,
  toTimeInputValue,
} from './followUpUtils'

describe('getDefaultFollowUp', () => {
  it('uses the saved follow up', () => {
    expect(getDefaultFollowUp('2026-12-15T14:00:00.000Z').toISOString()).toBe(
      '2026-12-15T14:00:00.000Z'
    )
  })

  it('defaults to tomorrow at 9am local', () => {
    const result = getDefaultFollowUp(null, new Date(2026, 11, 8, 15, 42))

    expect(toDateInputValue(result)).toBe('2026-12-09')
    expect(toTimeInputValue(result)).toBe('09:00')
  })
})

describe('fromDateTimeInputs', () => {
  it('reads the inputs as local time', () => {
    expect(fromDateTimeInputs('2026-12-15', '14:30')?.getTime()).toBe(
      new Date(2026, 11, 15, 14, 30).getTime()
    )
  })

  it('falls back to 9am without a time and rejects a bad date', () => {
    expect(fromDateTimeInputs('2026-12-15', '')?.getHours()).toBe(9)
    expect(fromDateTimeInputs('', '14:30')).toBeNull()
    expect(fromDateTimeInputs('2026-13-45', '14:30')).toBeNull()
  })
})

describe('getCalendarTemplateUrl', () => {
  it('prefills a 30 minute Google Calendar event', () => {
    const url = new URL(
      getCalendarTemplateUrl(
        {
          name: 'Alpha Plumbing',
          phone: '(757) 555-0100',
          address: '1 Good St',
          url: null,
        },
        '2026-12-15T14:00:00.000Z'
      )
    )

    expect(url.origin + url.pathname).toBe(
      'https://calendar.google.com/calendar/render'
    )
    expect(url.searchParams.get('text')).toBe('Follow up: Alpha Plumbing')
    expect(url.searchParams.get('dates')).toBe(
      '20261215T140000Z/20261215T143000Z'
    )
    expect(url.searchParams.get('location')).toBe('1 Good St')
    expect(url.searchParams.get('details')).toBe('Phone: (757) 555-0100\nAddress: 1 Good St')
  })
})

describe('getCalendarReturnUrl', () => {
  it('brings the user back to the lead with a calendar retry', () => {
    expect(
      getCalendarReturnUrl('lead-1', {
        origin: 'https://c0d3ster.com',
        pathname: '/dashboard/leads',
      })
    ).toBe('https://c0d3ster.com/dashboard/leads?lead=lead-1&calendar=sync')
  })
})
