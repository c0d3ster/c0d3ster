'use client'

import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { GeoPoint } from '@/hooks'

import { useGetDiscoveryRuns, useGetLeads } from '@/apiClients/leadApiClient'
import { useGeolocation, useWatchPosition } from '@/hooks'

import type { DiscoveryRun, LeadFilterState } from './leadMapUtils'

import { CALENDAR_RETURN_PARAM, LEAD_PARAM } from './followUpUtils'
import { LeadConvertAction } from './LeadConvertAction'
import { LeadDetailSheet } from './LeadDetailSheet'
import { getLeadDistanceMiles, sortLeadsByDistance } from './leadDetailUtils'
import { LeadFilters } from './LeadFilters'
import { LeadList } from './LeadList'
import { LeadMapKey } from './LeadMapKey'
import {
  DEFAULT_LEAD_FILTERS,
  DEFAULT_PITCH_THRESHOLD,
  filterLeads,
  getLatestRun,
  getVerticals,
  sortLeadsByPriority,
} from './leadMapUtils'
import { LeadRunSummary } from './LeadRunSummary'

// Only loaded once a sheet opens; it fetches the lead's site content and screenshot URL
const LeadSiteMedia = dynamic(
  () => import('./LeadSiteMedia').then((mod) => mod.LeadSiteMedia),
  { ssr: false }
)

// MapLibre needs a browser (WebGL), so the map never renders on the server
const LeadMap = dynamic(
  async (): Promise<(typeof import('./LeadMap'))['LeadMap']> =>
    import('./LeadMap').then(({ LeadMap }) => LeadMap),
  {
    ssr: false,
    loading: (): React.ReactElement => (
      <div className='h-[60vh] min-h-80 w-full animate-pulse rounded-lg border border-green-400/20 bg-green-400/5' />
    ),
  }
)

const LOCATION_MESSAGES = {
  idle: 'Finding you...',
  locating: 'Finding you...',
  denied: 'Location denied. Sorted by priority.',
  unavailable: 'Location unavailable. Sorted by priority.',
}

const Message = ({
  children,
  tone = 'muted',
}: {
  children: React.ReactNode
  tone?: 'muted' | 'error'
}): React.ReactElement => (
  <div
    className={`py-20 text-center font-mono ${tone === 'error' ? 'text-red-400/60' : 'text-green-400/60'}`}
  >
    {children}
  </div>
)

type LeadExplorerProps = {
  runs: readonly DiscoveryRun[]
  run: DiscoveryRun | null
  onRunChange: (runId: string) => void
  userLocation: GeoPoint | null
  // Only the first map of the visit follows the user; after a run switch the
  // map stays on that run until the locate button is tapped
  followOnLoad: boolean
  onFollowStarted: () => void
}

const LeadExplorer = ({
  runs,
  run,
  onRunChange,
  userLocation,
  followOnLoad,
  onFollowStarted,
}: LeadExplorerProps): React.ReactElement => {
  const { data, dataState, error } = useGetLeads(
    run ? { runId: run.id } : undefined
  )
  const [filters, setFilters] = useState<LeadFilterState>(DEFAULT_LEAD_FILTERS)
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [autoSyncCalendar, setAutoSyncCalendar] = useState(false)

  // ?lead= opens that lead (calendar event links use it); calendar=sync means
  // Google just sent the user back, so retry the calendar. Read once, then
  // dropped from the address so a refresh doesn't repeat it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const leadId = params.get(LEAD_PARAM)
    if (!leadId) return
    setSelectedLeadId(leadId)
    setAutoSyncCalendar(params.get(CALENDAR_RETURN_PARAM) === 'sync')
    window.history.replaceState(null, '', window.location.pathname)
  }, [])
  const [nearMe, setNearMe] = useState(false)
  const { position, status: locationStatus, locate } = useGeolocation()

  const threshold = run?.pitchThreshold ?? DEFAULT_PITCH_THRESHOLD
  const leads = dataState === 'complete' ? data.leads : undefined
  const verticals = useMemo(() => getVerticals(leads ?? []), [leads])
  // A denied or missing location keeps the priority sort
  const origin = nearMe ? position : null
  const visibleLeads = useMemo(() => {
    const byPriority = sortLeadsByPriority(
      filterLeads(leads ?? [], filters, threshold)
    )
    return origin ? sortLeadsByDistance(byPriority, origin) : byPriority
  }, [leads, filters, threshold, origin])
  // From the unfiltered list, so the sheet stays open after a status change
  // filters the lead out
  const selectedLead = leads?.find(({ id }) => id === selectedLeadId)
  const closeSheet = useCallback((): void => {
    setSelectedLeadId(null)
    setAutoSyncCalendar(false)
  }, [])

  const toggleNearMe = (): void => {
    if (!nearMe) locate()
    setNearMe(!nearMe)
  }

  return (
    // Room below the list so the phone sheet never hides its last rows
    <div className={`space-y-4 ${selectedLead ? 'pb-[80vh] md:pb-0' : ''}`}>
      <LeadFilters
        runs={runs}
        runId={run?.id ?? null}
        onRunChange={onRunChange}
        verticals={verticals}
        filters={filters}
        onChange={setFilters}
      />
      {run && <LeadRunSummary run={run} />}
      {error ? (
        <Message tone='error'>Could not load leads.</Message>
      ) : !leads ? (
        <Message>Loading leads...</Message>
      ) : (
        <>
          <LeadMap
            leads={visibleLeads}
            threshold={threshold}
            onSelect={setSelectedLeadId}
            userLocation={userLocation}
            followOnLoad={followOnLoad}
            onFollowStarted={onFollowStarted}
          />
          <LeadMapKey />
          <div className='flex items-center gap-3'>
            <button
              type='button'
              aria-pressed={nearMe}
              onClick={toggleNearMe}
              className={`rounded border px-3 py-2 font-mono text-xs transition-colors ${nearMe ? 'border-green-400 bg-green-400 text-black' : 'border-green-400/30 text-green-300 hover:border-green-400'}`}
            >
              Near me
            </button>
            {nearMe && locationStatus !== 'located' && (
              <span
                role='status'
                className='font-mono text-xs text-green-300/60'
              >
                {LOCATION_MESSAGES[locationStatus]}
              </span>
            )}
          </div>
          <LeadList
            leads={visibleLeads}
            threshold={threshold}
            selectedLeadId={selectedLeadId}
            onSelect={setSelectedLeadId}
            origin={origin}
          />
          {selectedLead && (
            <LeadDetailSheet
              lead={selectedLead}
              distanceMiles={
                origin ? getLeadDistanceMiles(selectedLead, origin) : null
              }
              onClose={closeSheet}
              autoSyncCalendar={autoSyncCalendar}
              media={<LeadSiteMedia leadId={selectedLead.id} />}
              actions={<LeadConvertAction lead={selectedLead} />}
            />
          )}
        </>
      )}
    </div>
  )
}

export const LeadsView = (): React.ReactElement => {
  const { data, dataState, error } = useGetDiscoveryRuns()
  const [runId, setRunId] = useState<string | null>(null)
  // Lives above the per-run explorer so the dot survives run switches
  const userLocation = useWatchPosition()
  const hasFollowed = useRef(false)
  const markFollowed = useCallback((): void => {
    hasFollowed.current = true
  }, [])

  const latestRunId =
    dataState === 'complete' ? getLatestRun(data.discoveryRuns)?.id : undefined

  // Pin the first resolved latest run so a refetch with a newer run can't
  // change the selection and remount the explorer
  if (runId === null && latestRunId) setRunId(latestRunId)

  if (error)
    return <Message tone='error'>Could not load discovery runs.</Message>
  if (dataState !== 'complete') return <Message>Loading runs...</Message>

  const runs = data.discoveryRuns
  const run = runs.find(({ id }) => id === runId) ?? getLatestRun(runs)

  // Keyed by run so filters and the map's fitted view reset per run
  return (
    <LeadExplorer
      key={run?.id}
      runs={runs}
      run={run}
      onRunChange={setRunId}
      userLocation={userLocation}
      followOnLoad={!hasFollowed.current}
      onFollowStarted={markFollowed}
    />
  )
}
