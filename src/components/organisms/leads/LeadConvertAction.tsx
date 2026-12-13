'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useState } from 'react'

import type { Lead } from './leadMapUtils'

import { LeadSendRequestEmail } from './LeadSendRequestEmail'

// Only loaded once you open it, so the sheet doesn't fetch site content for every lead
const LeadConvertDialog = dynamic(
  () => import('./LeadConvertDialog').then((mod) => mod.LeadConvertDialog),
  { ssr: false }
)

type LeadConvertActionProps = {
  lead: Pick<Lead, 'id' | 'name' | 'projectRequestId' | 'email' | 'status'>
}

const actionClass =
  'block w-full rounded border border-green-400 bg-green-400/10 px-4 py-2.5 text-center font-mono text-sm font-bold text-green-400 transition-colors hover:bg-green-400 hover:text-black'

export const LeadConvertAction = ({
  lead,
}: LeadConvertActionProps): React.ReactElement => {
  const [open, setOpen] = useState(false)

  // While the dialog is open it shows the result, even though the cached lead is converted
  if (lead.projectRequestId && !open) {
    return (
      <div className='space-y-3'>
        <LeadSendRequestEmail key={lead.id} lead={lead} />
        <Link
          href={`/dashboard/project-requests/${lead.projectRequestId}`}
          className={actionClass}
        >
          View project request
        </Link>
      </div>
    )
  }

  return (
    <>
      {!lead.projectRequestId && (
        <button type='button' onClick={() => setOpen(true)} className={actionClass}>
          Convert to project request
        </button>
      )}
      {open && <LeadConvertDialog lead={lead} onClose={() => setOpen(false)} />}
    </>
  )
}
