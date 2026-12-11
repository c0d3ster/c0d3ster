'use client'

import { useReverification, useUser } from '@clerk/nextjs'
import {
  isClerkAPIResponseError,
  isReverificationCancelledError,
} from '@clerk/nextjs/errors'
import { useState } from 'react'

import { CalendarSyncStatus } from '@/graphql/generated/graphql'
import { Toast } from '@/libs/Toast'

import type { Lead } from './leadMapUtils'

import { requestCalendarAccess } from './calendarAccess'
import {
  formatFollowUp,
  getCalendarReturnUrl,
  getCalendarTemplateUrl,
} from './followUpUtils'

type LeadFollowUpPanelProps = {
  lead: Lead & { followUpAt: string }
  calendarStatus: CalendarSyncStatus | null
  syncing: boolean
  onSync: () => void
}

const BUTTON_CLASS =
  'rounded border border-teal-400 bg-teal-400/10 px-3 py-2 font-mono text-xs font-bold text-teal-300 transition-colors hover:bg-teal-400 hover:text-black disabled:opacity-50'
const LINK_CLASS =
  'font-mono text-xs text-teal-300 underline underline-offset-4 hover:text-teal-200'

const STATUS_MESSAGES: Partial<Record<CalendarSyncStatus, string>> = {
  [CalendarSyncStatus.NeedsAccess]:
    'Google needs your OK to add events to your calendar.',
  [CalendarSyncStatus.NotConnected]:
    'Connect your Google account to add this to your calendar.',
  [CalendarSyncStatus.Failed]:
    'Could not reach Google Calendar. Try again, or reconnect Google.',
}

// Clerk's own wording says why it refused, e.g. a redirect URL it won't allow
const toAccessError = (error: unknown): string => {
  if (isClerkAPIResponseError(error)) {
    const [first] = error.errors
    const detail = first?.longMessage ?? first?.message
    if (detail) return `Clerk: ${detail}${first?.code ? ` (${first.code})` : ''}`
  }
  if (error instanceof Error && error.message) return error.message
  return 'Could not ask Google for calendar access.'
}

// The follow up date and where it stands with Google Calendar
export const LeadFollowUpPanel = ({
  lead,
  calendarStatus,
  syncing,
  onSync,
}: LeadFollowUpPanelProps): React.ReactElement => {
  const { user } = useUser()
  const [redirecting, setRedirecting] = useState(false)
  const [accessError, setAccessError] = useState<string | null>(null)
  // Clerk can require a fresh sign in check before changing a connected
  // account; this shows that check and retries instead of failing
  const askGoogle = useReverification(
    (signedIn: NonNullable<typeof user>, returnUrl: string) =>
      requestCalendarAccess(signedIn, returnUrl)
  )
  const needsGoogle =
    calendarStatus === CalendarSyncStatus.NeedsAccess ||
    calendarStatus === CalendarSyncStatus.NotConnected

  const connect = async (): Promise<void> => {
    if (!user) {
      setAccessError('Still loading your account. Try again in a moment.')
      return
    }
    setRedirecting(true)
    setAccessError(null)
    try {
      const url = await askGoogle(
        user,
        getCalendarReturnUrl(lead.id, window.location)
      )
      if (url) {
        window.location.assign(url)
        return
      }
      setAccessError('Google did not open. Use the calendar link instead.')
    } catch (error) {
      if (!isReverificationCancelledError(error)) {
        setAccessError(toAccessError(error))
        Toast.error('Could not ask Google for calendar access.')
      }
    }
    setRedirecting(false)
  }

  return (
    <div className='space-y-2 rounded border border-teal-400/40 bg-teal-400/5 p-3'>
      <p className='font-mono text-sm text-teal-200'>
        <span className='text-xs text-teal-300/70 uppercase'>Follow up </span>
        {formatFollowUp(lead.followUpAt)}
      </p>
      {lead.followUpEventUrl ? (
        <a
          href={lead.followUpEventUrl}
          target='_blank'
          rel='noopener noreferrer'
          className={LINK_CLASS}
        >
          In your Google Calendar ↗
        </a>
      ) : (
        <>
          {calendarStatus && STATUS_MESSAGES[calendarStatus] && (
            <p role='status' className='font-mono text-xs text-teal-300/80'>
              {STATUS_MESSAGES[calendarStatus]}
            </p>
          )}
          <div className='flex flex-wrap items-center gap-3'>
            {needsGoogle ? (
              <button
                type='button'
                disabled={redirecting}
                onClick={() => void connect()}
                className={BUTTON_CLASS}
              >
                {redirecting ? 'Opening Google...' : 'Allow calendar access'}
              </button>
            ) : (
              <button
                type='button'
                disabled={syncing}
                onClick={onSync}
                className={BUTTON_CLASS}
              >
                {syncing ? 'Adding...' : 'Add to Google Calendar'}
              </button>
            )}
            {/* A fresh Google consent also replaces a stale or broken token */}
            {calendarStatus === CalendarSyncStatus.Failed && (
              <button
                type='button'
                disabled={redirecting}
                onClick={() => void connect()}
                className={LINK_CLASS}
              >
                {redirecting ? 'Opening Google...' : 'Reconnect Google'}
              </button>
            )}
            {accessError && (
              <p role='alert' className='w-full font-mono text-xs text-red-300'>
                {accessError}
              </p>
            )}
            <a
              href={getCalendarTemplateUrl(lead, lead.followUpAt)}
              target='_blank'
              rel='noopener noreferrer'
              className={LINK_CLASS}
            >
              Add it by hand ↗
            </a>
          </div>
        </>
      )}
    </div>
  )
}
