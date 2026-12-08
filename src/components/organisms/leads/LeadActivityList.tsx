'use client'

import { useGetLeadActivity } from '@/apiClients/leadApiClient'

import { formatFollowUp } from './followUpUtils'
import { LEAD_STATUS_LABELS } from './leadMapUtils'

const formatWhen = (iso: string): string =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

type LeadActivityListProps = {
  leadId: string
}

// Status changes and notes for the lead, newest first
export const LeadActivityList = ({
  leadId,
}: LeadActivityListProps): React.ReactElement | null => {
  const { data, dataState, error } = useGetLeadActivity(leadId)
  const entries = dataState === 'complete' ? data.leadActivity : undefined

  return (
    <section aria-label='History'>
      <h3 className='mb-1 font-mono text-xs text-green-300/70 uppercase'>
        History
      </h3>
      {error ? (
        <p className='font-mono text-xs text-red-400/70'>
          Could not load history.
        </p>
      ) : !entries ? (
        <p className='font-mono text-xs text-green-300/50'>Loading...</p>
      ) : entries.length === 0 ? (
        <p className='font-mono text-xs text-green-300/50'>
          No notes or status changes yet.
        </p>
      ) : (
        <ol className='space-y-2 border-l border-green-400/20 pl-3'>
          {entries.map(({ id, status, note, followUpAt, createdAt }) => (
            <li key={id} className='font-mono text-xs'>
              <p className='text-green-300/60'>
                {formatWhen(createdAt)} ·{' '}
                <span className='text-green-300'>
                  {LEAD_STATUS_LABELS[status]}
                </span>
                {followUpAt ? ` for ${formatFollowUp(followUpAt)}` : null}
              </p>
              {note && (
                <p className='mt-0.5 text-sm wrap-break-word whitespace-pre-line text-green-300/90'>
                  {note}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
