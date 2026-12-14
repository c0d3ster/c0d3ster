'use client'

import { useId, useState } from 'react'

import { useSendProjectRequestEmail } from '@/apiClients/leadApiClient'
import { LeadStatus } from '@/graphql/generated/graphql'
import { Toast } from '@/libs/Toast'

import type { Lead } from './leadMapUtils'

type LeadSendRequestEmailProps = {
  lead: Pick<Lead, 'id' | 'email' | 'status'>
}

// Emails the converted lead's request so the owner can claim it. Also the retry after a failure.
export const LeadSendRequestEmail = ({
  lead,
}: LeadSendRequestEmailProps): React.ReactElement | null => {
  const inputId = useId()
  const [email, setEmail] = useState(lead.email ?? '')
  const [sendEmail, { loading }] = useSendProjectRequestEmail()

  if (lead.status === LeadStatus.Won) return null

  const trimmed = email.trim()
  const sent = lead.status === LeadStatus.RequestSent
  // Claiming needs the address the request was last sent to, so a new one replaces the old link
  const replacesEarlierLink =
    sent &&
    !!lead.email &&
    !!trimmed &&
    trimmed.toLowerCase() !== lead.email.toLowerCase()

  const send = async (): Promise<void> => {
    try {
      await sendEmail({ variables: { leadId: lead.id, email: trimmed } })
      Toast.success(`Project request emailed to ${trimmed}`)
    } catch (error) {
      Toast.error(
        error instanceof Error ? error.message : 'Could not send. Try again.'
      )
    }
  }

  return (
    <div>
      <label
        htmlFor={inputId}
        className='mb-1 block font-mono text-xs text-green-300/70 uppercase'
      >
        Send request to
      </label>
      <div className='flex gap-2'>
        <input
          id={inputId}
          type='email'
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder='owner@business.com'
          className='min-w-0 flex-1 rounded border border-green-400/30 bg-black/60 p-2 font-mono text-sm text-green-300 placeholder:text-green-300/30 focus:border-green-400 focus:outline-none'
        />
        <button
          type='button'
          disabled={loading || !trimmed}
          onClick={() => void send()}
          className='rounded border border-green-400 px-3 py-2 font-mono text-xs text-green-400 transition-colors hover:bg-green-400 hover:text-black disabled:cursor-not-allowed disabled:opacity-50'
        >
          {loading ? 'Sending...' : sent ? 'Resend' : 'Send'}
        </button>
      </div>
      {replacesEarlierLink && (
        <p className='mt-1 font-mono text-xs text-yellow-300/80'>
          The link already sent to {lead.email} stops working once this sends.
        </p>
      )}
    </div>
  )
}
