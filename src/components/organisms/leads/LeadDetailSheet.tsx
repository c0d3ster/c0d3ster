'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'

import {
  useScheduleLeadFollowUp,
  useSetLeadStatus,
  useSyncLeadFollowUp,
} from '@/apiClients/leadApiClient'
import { LeadStatusBadge } from '@/components/atoms'
import { LeadStatusForm } from '@/components/molecules'
import { CalendarSyncStatus, LeadStatus } from '@/graphql/generated/graphql'
import { Toast } from '@/libs/Toast'

import type { Lead } from './leadMapUtils'

import {
  fromDateTimeInputs,
  getDefaultFollowUp,
  getTimeZone,
  toDateInputValue,
  toTimeInputValue,
} from './followUpUtils'
import { LeadActivityList } from './LeadActivityList'
import {
  getCallHref,
  getDirectionsUrl,
  getLeadProblems,
  getWebsiteHref,
  isAppleMobile,
} from './leadDetailUtils'
import { LeadFollowUpPanel } from './LeadFollowUpPanel'
import {
  formatScore,
  getStatusBadge,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
} from './leadMapUtils'

// request_sent is set by sending the project request email (C0D-21)
const STATUS_OPTIONS = LEAD_STATUS_ORDER
  .filter((status) => status !== LeadStatus.RequestSent)
  .map((value) => ({ value, label: LEAD_STATUS_LABELS[value] }))

type LeadDetailSheetProps = {
  lead: Lead
  distanceMiles?: number | null
  onClose: () => void
  // Slot for the screenshot and logo (C0D-17)
  media?: React.ReactNode
  // Slot for Convert (C0D-16) and send email (C0D-21)
  actions?: React.ReactNode
  // Back from Google's calendar consent page: retry the calendar once
  autoSyncCalendar?: boolean
}

const linkClass =
  'flex-1 rounded border border-green-400 bg-green-400/10 px-4 py-2.5 text-center font-mono text-sm font-bold text-green-400 transition-colors hover:bg-green-400 hover:text-black'

export const LeadDetailSheet = ({
  lead,
  distanceMiles,
  onClose,
  media,
  actions,
  autoSyncCalendar = false,
}: LeadDetailSheetProps): React.ReactElement => {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [setLeadStatus, { loading }] = useSetLeadStatus()
  const [scheduleFollowUp, { loading: scheduling }] = useScheduleLeadFollowUp()
  const [syncFollowUp, { loading: syncing }] = useSyncLeadFollowUp()
  const [calendarStatus, setCalendarStatus] =
    useState<CalendarSyncStatus | null>(null)
  const hasAutoSynced = useRef(false)

  const syncCalendar = useCallback(async (): Promise<void> => {
    try {
      const { data } = await syncFollowUp({
        variables: { leadId: lead.id, timeZone: getTimeZone() },
      })
      const status = data?.syncLeadFollowUp.calendarStatus ?? null
      setCalendarStatus(status)
      if (status === CalendarSyncStatus.Synced) {
        Toast.success('Added to your Google Calendar')
      }
    } catch {
      setCalendarStatus(CalendarSyncStatus.Failed)
    }
  }, [lead.id, syncFollowUp])

  useEffect(() => {
    if (!autoSyncCalendar || hasAutoSynced.current) return
    hasAutoSynced.current = true
    if (lead.followUpAt && !lead.followUpEventUrl) void syncCalendar()
  }, [autoSyncCalendar, lead.followUpAt, lead.followUpEventUrl, syncCalendar])

  // Focus moves into the sheet on open and back to where it was on close
  useEffect(() => {
    const previous = document.activeElement
    closeRef.current?.focus()
    return () => {
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      // Escape while typing a note should not throw the note away
      const { target } = event
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const problems = getLeadProblems(lead)
  const callHref = getCallHref(lead)
  const apple =
    typeof navigator !== 'undefined' &&
    isAppleMobile(navigator.userAgent, navigator.maxTouchPoints)
  const directionsUrl = getDirectionsUrl(lead, apple)
  const websiteHref = getWebsiteHref(lead)
  const badge = getStatusBadge(lead.status)

  const saveStatus = async (
    status: LeadStatus,
    note: string | null
  ): Promise<boolean> => {
    try {
      // The optimistic result updates the cached lead, so the badge moves now
      await setLeadStatus({
        variables: { leadId: lead.id, status, note },
        optimisticResponse: {
          setLeadStatus: {
            __typename: 'Lead',
            id: lead.id,
            status,
            updatedAt: new Date().toISOString(),
          },
        },
      })
      Toast.success(note ? 'Note saved' : 'Status updated')
      return true
    } catch {
      Toast.error('Could not save. Try again.')
      return false
    }
  }

  const saveFollowUp = async (
    date: string,
    time: string,
    note: string | null
  ): Promise<boolean> => {
    const followUpAt = fromDateTimeInputs(date, time)
    if (!followUpAt) {
      Toast.error('Pick a follow up date.')
      return false
    }
    try {
      const { data } = await scheduleFollowUp({
        variables: {
          leadId: lead.id,
          followUpAt: followUpAt.toISOString(),
          timeZone: getTimeZone(),
          note,
        },
      })
      const status = data?.scheduleLeadFollowUp.calendarStatus ?? null
      setCalendarStatus(status)
      Toast.success(
        status === CalendarSyncStatus.Synced
          ? 'Follow up saved to your Google Calendar'
          : 'Follow up saved'
      )
      return true
    } catch {
      Toast.error('Could not save the follow up. Try again.')
      return false
    }
  }

  const followUpDefault = getDefaultFollowUp(lead.followUpAt)

  // Capped below the fixed site header (64px mobile, 73px md) so it never sits under it
  return (
    <section
      role='dialog'
      aria-modal='true'
      aria-labelledby={titleId}
      className='fixed inset-x-0 bottom-0 z-40 max-h-[calc(100dvh-4.5rem)] space-y-3 overflow-y-auto overscroll-contain rounded-t-2xl border-t border-green-400/40 bg-black/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl md:inset-x-auto md:right-4 md:bottom-4 md:max-h-[calc(100dvh-6.5rem)] md:w-md md:space-y-4 md:rounded-2xl md:border md:pb-4'
    >
      <header className='flex items-start gap-3'>
        <div className='min-w-0 flex-1'>
          <h2
            id={titleId}
            className='font-mono text-lg font-bold wrap-break-word text-green-400'
          >
            {websiteHref ? (
              <a
                href={websiteHref}
                target='_blank'
                rel='noopener noreferrer'
                className='underline decoration-green-400/40 underline-offset-4 hover:text-green-300 hover:decoration-green-300'
              >
                {lead.name}
                <span aria-hidden='true' className='ml-1 text-sm'>
                  ↗
                </span>
                <span className='sr-only'> (opens website in a new tab)</span>
              </a>
            ) : (
              lead.name
            )}
          </h2>
          <p className='font-mono text-xs wrap-break-word text-green-300/60'>
            {[
              lead.vertical,
              lead.address,
              typeof distanceMiles === 'number'
                ? `${distanceMiles.toFixed(1)} mi away`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className='flex shrink-0 flex-col items-end gap-1'>
          <span
            className='font-mono text-2xl font-bold text-green-300'
            aria-label='Score'
          >
            {formatScore(lead.score)}
          </span>
          <LeadStatusBadge
            label={LEAD_STATUS_LABELS[lead.status]}
            color={badge?.color}
          />
        </div>
        <button
          ref={closeRef}
          type='button'
          onClick={onClose}
          aria-label='Close'
          className='font-mono text-xl text-green-300/70 hover:text-green-400'
        >
          ×
        </button>
      </header>

      {media}

      {problems.length > 0 && (
        <div>
          <h3 className='mb-1 font-mono text-xs text-green-300/70 uppercase'>
            Top problems
          </h3>
          <ol className='list-inside list-decimal space-y-1 font-mono text-sm text-green-300'>
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ol>
        </div>
      )}

      {(callHref || directionsUrl) && (
        <div className='flex gap-2'>
          {callHref && (
            <a href={callHref} className={linkClass}>
              Call
            </a>
          )}
          {directionsUrl && (
            <a
              href={directionsUrl}
              target='_blank'
              rel='noopener noreferrer'
              className={linkClass}
            >
              Directions
            </a>
          )}
        </div>
      )}

      {lead.status === LeadStatus.FollowUp && lead.followUpAt && (
        <LeadFollowUpPanel
          lead={{ ...lead, followUpAt: lead.followUpAt }}
          calendarStatus={calendarStatus}
          syncing={syncing}
          onSync={() => void syncCalendar()}
        />
      )}

      <LeadStatusForm
        key={lead.id}
        status={lead.status}
        options={STATUS_OPTIONS}
        saving={loading || scheduling}
        onSave={saveStatus}
        followUp={{
          status: LeadStatus.FollowUp,
          defaultDate: toDateInputValue(followUpDefault),
          defaultTime: toTimeInputValue(followUpDefault),
          onSave: saveFollowUp,
        }}
      />

      {actions}

      <LeadActivityList leadId={lead.id} />
    </section>
  )
}
