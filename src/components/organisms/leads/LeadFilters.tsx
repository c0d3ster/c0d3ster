'use client'

import { useState } from 'react'

import type { LeadStatus } from '@/graphql/generated/graphql'

import type { DiscoveryRun, LeadFilterState } from './leadMapUtils'

import {
  countActiveFilters,
  DEFAULT_LEAD_FILTERS,
  LEAD_KIND_LABELS,
  LEAD_KIND_ORDER,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
} from './leadMapUtils'

type LeadFiltersProps = {
  runs: readonly DiscoveryRun[]
  runId: string | null
  onRunChange: (runId: string) => void
  verticals: readonly string[]
  filters: LeadFilterState
  onChange: (filters: LeadFilterState) => void
}

const FIELD_CLASS =
  'w-full rounded border border-green-400/30 bg-black px-2 py-2 font-mono text-sm text-green-300 focus:border-green-400 focus:outline-none'
const LABEL_CLASS = 'mb-1 block font-mono text-xs text-green-300/70 uppercase'

const parseScore = (value: string): number | null => {
  if (value.trim() === '') return null
  const score = Number(value)
  return Number.isFinite(score) ? score : null
}

const formatRunLabel = (run: DiscoveryRun): string => {
  const place = [run.city, run.state].filter(Boolean).join(', ')
  const date = new Date(run.ranAt).toLocaleDateString()
  return place ? `${place} (${date})` : `${run.externalRunId} (${date})`
}

const LEAD_KINDS = LEAD_KIND_ORDER
const LEAD_STATUSES = LEAD_STATUS_ORDER

export const LeadFilters = ({
  runs,
  runId,
  onRunChange,
  verticals,
  filters,
  onChange,
}: LeadFiltersProps): React.ReactElement => {
  const [isOpen, setIsOpen] = useState(false)
  const activeCount = countActiveFilters(filters)

  const update = (patch: Partial<LeadFilterState>): void =>
    onChange({ ...filters, ...patch })

  const toggleStatus = (status: LeadStatus): void =>
    update({
      statuses: filters.statuses.includes(status)
        ? filters.statuses.filter((s) => s !== status)
        : [...filters.statuses, status],
    })

  return (
    <section className='rounded-lg border border-green-400/20 bg-black/60 p-3'>
      <button
        type='button'
        className='flex w-full items-center justify-between font-mono text-sm font-bold text-green-400 md:hidden'
        aria-expanded={isOpen}
        aria-controls='lead-filters'
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>
          FILTERS
          {activeCount > 0 ? ` (${activeCount})` : ''}
        </span>
        <span aria-hidden>{isOpen ? '-' : '+'}</span>
      </button>

      <div
        id='lead-filters'
        className={`${isOpen ? 'grid' : 'hidden'} mt-3 grid-cols-2 gap-3 md:mt-0 md:grid md:grid-cols-4`}
      >
        <div className='col-span-2'>
          <label htmlFor='lead-filter-run' className={LABEL_CLASS}>
            Run
          </label>
          <select
            id='lead-filter-run'
            className={FIELD_CLASS}
            value={runId ?? ''}
            onChange={(event) => onRunChange(event.target.value)}
            disabled={runs.length === 0}
          >
            {runs.length === 0 && <option value=''>No runs yet</option>}
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {formatRunLabel(run)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor='lead-filter-vertical' className={LABEL_CLASS}>
            Vertical
          </label>
          <select
            id='lead-filter-vertical'
            className={FIELD_CLASS}
            value={filters.vertical ?? ''}
            onChange={(event) =>
              update({ vertical: event.target.value || null })
            }
          >
            <option value=''>All</option>
            {verticals.map((vertical) => (
              <option key={vertical} value={vertical}>
                {vertical}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor='lead-filter-kind' className={LABEL_CLASS}>
            Kind
          </label>
          <select
            id='lead-filter-kind'
            className={FIELD_CLASS}
            value={filters.kind ?? ''}
            onChange={(event) =>
              update({
                kind:
                  LEAD_KINDS.find((kind) => kind === event.target.value) ??
                  null,
              })
            }
          >
            <option value=''>All</option>
            {LEAD_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {LEAD_KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor='lead-filter-score-min' className={LABEL_CLASS}>
            Score min
          </label>
          <input
            id='lead-filter-score-min'
            type='number'
            inputMode='numeric'
            min={0}
            max={100}
            className={FIELD_CLASS}
            value={filters.scoreMin ?? ''}
            onChange={(event) =>
              update({ scoreMin: parseScore(event.target.value) })
            }
          />
        </div>

        <div>
          <label htmlFor='lead-filter-score-max' className={LABEL_CLASS}>
            Score max
          </label>
          <input
            id='lead-filter-score-max'
            type='number'
            inputMode='numeric'
            min={0}
            max={100}
            className={FIELD_CLASS}
            value={filters.scoreMax ?? ''}
            onChange={(event) =>
              update({ scoreMax: parseScore(event.target.value) })
            }
          />
        </div>

        <fieldset className='col-span-2 md:col-span-4'>
          <legend className={LABEL_CLASS}>Status</legend>
          <div className='flex flex-wrap gap-2'>
            {LEAD_STATUSES.map((status) => {
              const isActive = filters.statuses.includes(status)
              return (
                <button
                  key={status}
                  type='button'
                  aria-pressed={isActive}
                  onClick={() => toggleStatus(status)}
                  className={`rounded border px-2 py-1 font-mono text-xs uppercase ${isActive ? 'border-green-400 bg-green-400/20 text-green-300' : 'border-green-400/20 text-green-300/60'}`}
                >
                  {LEAD_STATUS_LABELS[status]}
                </button>
              )
            })}
          </div>
        </fieldset>

        <label className='col-span-2 flex items-center gap-2 font-mono text-sm text-green-300'>
          <input
            type='checkbox'
            checked={filters.notVisited}
            onChange={(event) => update({ notVisited: event.target.checked })}
          />
          Not visited yet
        </label>

        <label className='col-span-2 flex items-center gap-2 font-mono text-sm text-green-300'>
          <input
            type='checkbox'
            checked={filters.showAboveThreshold}
            onChange={(event) =>
              update({ showAboveThreshold: event.target.checked })
            }
          />
          Show above-threshold leads
        </label>

        {activeCount > 0 && (
          <button
            type='button'
            className='col-span-2 justify-self-start font-mono text-xs text-green-400 underline md:col-span-4'
            onClick={() => onChange(DEFAULT_LEAD_FILTERS)}
          >
            Clear filters
          </button>
        )}
      </div>
    </section>
  )
}
