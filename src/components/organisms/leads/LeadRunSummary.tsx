import type { DiscoveryRun } from './leadMapUtils'

type LeadRunSummaryProps = {
  run: DiscoveryRun
}

export const LeadRunSummary = ({
  run,
}: LeadRunSummaryProps): React.ReactElement => {
  const funnel = [
    { label: 'found', value: run.foundCount },
    { label: 'leads', value: run.leadCount },
    { label: 'pitch', value: run.pitchCount },
    { label: 'maybe', value: run.maybeCount },
    { label: 'greenfield', value: run.greenfieldCount },
    { label: 'dead site', value: run.deadSiteCount },
    { label: 'parked', value: run.parkedDomainCount },
    { label: 'social page', value: run.socialPageCount },
    { label: 'blocked', value: run.unreachableCount },
  ]

  return (
    <section
      aria-label='Run summary'
      className='rounded-lg border border-green-400/20 bg-black/60 p-3 font-mono text-sm text-green-300'
    >
      <dl className='grid grid-cols-3 gap-2 sm:grid-cols-6'>
        {funnel.map(({ label, value }) => (
          <div key={label}>
            <dt className='text-xs text-green-300/60 uppercase'>{label}</dt>
            <dd className='text-lg font-bold text-green-400'>{value}</dd>
          </div>
        ))}
        <div>
          <dt className='text-xs text-green-300/60 uppercase'>cost</dt>
          <dd className='text-lg font-bold text-green-400'>
            {run.costUsd === null || run.costUsd === undefined
              ? '-'
              : `$${run.costUsd.toFixed(2)}`}
          </dd>
        </div>
      </dl>
      <p className='mt-2 text-xs text-green-300/60'>
        Pitch threshold: score under {run.pitchThreshold}. Maybe: {run.pitchThreshold} up to {run.maybeThreshold}
      </p>
      {run.truncatedQueries.length === 0 ? (
        <p className='mt-1 text-xs text-green-300/60'>
          No truncated queries: the run saw every Places result.
        </p>
      ) : (
        <details className='mt-1 text-xs'>
          <summary className='cursor-pointer text-yellow-400'>
            {run.truncatedQueries.length} truncated{' '}
            {run.truncatedQueries.length === 1 ? 'query' : 'queries'} (hit the
            60-result cap)
          </summary>
          <ul className='mt-1 list-inside list-disc text-green-300/80'>
            {run.truncatedQueries.map((query) => (
              <li key={query}>{query}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
