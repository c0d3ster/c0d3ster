'use client'

import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'

import { useGetDiscoveryRuns, useGetLeads } from '@/apiClients/leadApiClient'

import type { DiscoveryRun, LeadFilterState } from './leadMapUtils'

import { LeadFilters } from './LeadFilters'
import { LeadList } from './LeadList'
import {
  DEFAULT_LEAD_FILTERS,
  DEFAULT_PITCH_THRESHOLD,
  filterLeads,
  getLatestRun,
  getVerticals,
  sortLeadsByPriority,
} from './leadMapUtils'
import { LeadRunSummary } from './LeadRunSummary'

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
}

const LeadExplorer = ({
  runs,
  run,
  onRunChange,
}: LeadExplorerProps): React.ReactElement => {
  const { data, dataState, error } = useGetLeads(
    run ? { runId: run.id } : undefined
  )
  const [filters, setFilters] = useState<LeadFilterState>(DEFAULT_LEAD_FILTERS)
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)

  const threshold = run?.pitchThreshold ?? DEFAULT_PITCH_THRESHOLD
  const leads = dataState === 'complete' ? data.leads : undefined
  const verticals = useMemo(() => getVerticals(leads ?? []), [leads])
  const visibleLeads = useMemo(
    () => sortLeadsByPriority(filterLeads(leads ?? [], filters, threshold)),
    [leads, filters, threshold]
  )

  return (
    <div className='space-y-4'>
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
          />
          <LeadList
            leads={visibleLeads}
            threshold={threshold}
            selectedLeadId={selectedLeadId}
            onSelect={setSelectedLeadId}
          />
        </>
      )}
    </div>
  )
}

export const LeadsView = (): React.ReactElement => {
  const { data, dataState, error } = useGetDiscoveryRuns()
  const [runId, setRunId] = useState<string | null>(null)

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
    <LeadExplorer key={run?.id} runs={runs} run={run} onRunChange={setRunId} />
  )
}
