import type { GeoPoint } from '@/hooks'

import { LeadStatusBadge } from '@/components/atoms'

import type { Lead } from './leadMapUtils'

import { getLeadDistanceMiles } from './leadDetailUtils'
import {
  formatScore,
  getMarkerStyle,
  getStatusBadge,
  LEAD_KIND_LABELS,
  LEAD_STATUS_LABELS,
} from './leadMapUtils'

type LeadListProps = {
  // Already filtered and sorted
  leads: readonly Lead[]
  threshold: number
  selectedLeadId: string | null
  onSelect: (leadId: string) => void
  // Set while sorting by distance, so rows show how far each lead is
  origin?: GeoPoint | null
}

export const LeadList = ({
  leads,
  threshold,
  selectedLeadId,
  onSelect,
  origin,
}: LeadListProps): React.ReactElement => {
  if (leads.length === 0) {
    return (
      <p className='py-10 text-center font-mono text-green-300/60'>
        No leads match these filters.
      </p>
    )
  }

  return (
    <section aria-label={origin ? 'Leads by distance' : 'Leads by priority'}>
      <h2 className='mb-2 font-mono text-sm text-green-300/70 uppercase'>
        {leads.length} {leads.length === 1 ? 'lead' : 'leads'}
      </h2>
      <ol className='space-y-2'>
        {leads.map((lead) => {
          const { color } = getMarkerStyle(lead, threshold)
          const badge = getStatusBadge(lead.status)
          const isSelected = lead.id === selectedLeadId
          const distance = origin ? getLeadDistanceMiles(lead, origin) : null
          const hasLocation =
            typeof lead.latitude === 'number' &&
            typeof lead.longitude === 'number'

          return (
            <li key={lead.id}>
              <button
                type='button'
                onClick={() => onSelect(lead.id)}
                aria-current={isSelected || undefined}
                className={`flex w-full items-center gap-3 rounded-lg border bg-black/60 p-3 text-left transition-colors hover:border-green-400/60 ${isSelected ? 'border-green-400' : 'border-green-400/20'}`}
              >
                <span
                  aria-hidden
                  className='size-3 shrink-0 rounded-full'
                  style={{ backgroundColor: color }}
                />
                <span className='min-w-0 flex-1'>
                  <span className='block truncate font-mono text-sm font-bold text-green-400'>
                    {lead.name}
                  </span>
                  <span className='block truncate font-mono text-xs text-green-300/60'>
                    {[
                      distance === null ? null : `${distance.toFixed(1)} mi`,
                      lead.vertical,
                      LEAD_KIND_LABELS[lead.kind],
                      `${lead.reviewCount} reviews`,
                      hasLocation ? null : 'no location',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className='flex shrink-0 flex-col items-end gap-1'>
                  <span className='font-mono text-lg font-bold text-green-300'>
                    {formatScore(lead.score)}
                  </span>
                  <LeadStatusBadge
                    label={LEAD_STATUS_LABELS[lead.status]}
                    color={badge?.color}
                  />
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
