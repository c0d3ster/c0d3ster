import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LeadKind, LeadStatus } from '@/graphql/generated/graphql'

import type { DiscoveryRun, Lead, LeadFeatureCollection } from './leadMapUtils'

import { LeadsView } from './LeadsView'

const MAP_LOAD_TIMEOUT = 5000

const mockUseGetDiscoveryRuns = vi.hoisted(() => vi.fn())
const mockUseGetLeads = vi.hoisted(() => vi.fn())

const mockUseGeolocation = vi.hoisted(() => vi.fn())
const mockLocate = vi.hoisted(() => vi.fn())
const mockUseWatchPosition = vi.hoisted(() => vi.fn())
const mockTrigger = vi.hoisted(() => vi.fn())

vi.mock('@/apiClients/leadApiClient', () => ({
  useGetDiscoveryRuns: mockUseGetDiscoveryRuns,
  useGetLeads: mockUseGetLeads,
  useSetLeadStatus: () => [vi.fn(), { loading: false }],
  useScheduleLeadFollowUp: () => [vi.fn(), { loading: false }],
  useSyncLeadFollowUp: () => [vi.fn(), { loading: false }],
  useGetLeadSiteContent: () => ({ dataState: 'empty' }),
  useGetLeadActivity: () => ({
    data: { leadActivity: [] },
    dataState: 'complete',
    error: undefined,
  }),
}))

vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: null }) }))

vi.mock('@/hooks', () => ({
  useGeolocation: mockUseGeolocation,
  useWatchPosition: mockUseWatchPosition,
  canUseLocation: async () => true,
}))

// MapLibre needs WebGL, which jsdom lacks: stand in a plain element
vi.mock('react-map-gl/maplibre', async () => {
  const { useEffect } = await import('react')
  return {
  Map: ({
    children,
    onLoad,
  }: {
    children?: React.ReactNode
    onLoad?: () => void
  }) => {
    useEffect(() => onLoad?.(), [onLoad])
    return <div data-testid='map'>{children}</div>
  },
  NavigationControl: () => null,
  // Hands the map a control whose trigger() starts camera follow
  GeolocateControl: ({
    ref,
  }: {
    ref?: React.RefObject<{ trigger: () => void } | null>
  }) => {
    if (ref) ref.current = { trigger: mockTrigger }
    return null
  },
  Marker: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid='marker'>{children}</div>
  ),
  Source: ({
    children,
    data,
  }: {
    children?: React.ReactNode
    data: LeadFeatureCollection
  }) => (
    <div data-testid='map-source' data-count={data.features.length}>
      {children}
    </div>
  ),
  Layer: () => null,
  }
})

const makeLead = (overrides: Partial<Lead>): Lead => ({
  id: 'lead',
  placeId: 'place',
  name: 'Lead',
  vertical: 'plumber',
  kind: LeadKind.Scored,
  reviewCount: 10,
  score: 40,
  latitude: 36.8,
  longitude: -76,
  status: LeadStatus.New,
  lastSeenRunId: 'run-new',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
})

const makeRun = (overrides: Partial<DiscoveryRun>): DiscoveryRun => ({
  id: 'run',
  externalRunId: 'run',
  city: 'Virginia Beach',
  state: 'VA',
  ranAt: '2026-11-24T12:00:00.000Z',
  pitchThreshold: 81,
  leadCount: 3,
  pitchCount: 2,
  maybeThreshold: 86,
  maybeCount: 0,
  greenfieldCount: 1,
  deadSiteCount: 0,
  parkedDomainCount: 0,
  socialPageCount: 0,
  unreachableCount: 0,
  foundCount: 120,
  truncatedQueries: ['plumber 23451 VA'],
  costUsd: 2.25,
  ...overrides,
})

const runs = [
  makeRun({
    id: 'run-old',
    ranAt: '2026-10-01T00:00:00.000Z',
    city: 'Norfolk',
  }),
  makeRun({ id: 'run-new', ranAt: '2026-11-24T00:00:00.000Z' }),
]

const leads = [
  makeLead({ id: 'b', name: 'Bravo Dental', score: 60, vertical: 'dentist' }),
  makeLead({ id: 'a', name: 'Alpha Plumbing', score: 20 }),
  makeLead({
    id: 'g',
    name: 'Gamma Roofing',
    kind: LeadKind.Greenfield,
    score: null,
    latitude: null,
  }),
  makeLead({ id: 'x', name: 'Xray HVAC', score: 95 }),
]

const listNames = (name = 'Leads by priority'): string[] =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('.font-bold')?.textContent ?? '')

describe('LeadsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseGetDiscoveryRuns.mockReturnValue({
      data: { discoveryRuns: runs },
      dataState: 'complete',
    })
    mockUseGetLeads.mockReturnValue({ data: { leads }, dataState: 'complete' })
    mockUseGeolocation.mockReturnValue({ position: null, status: 'idle', locate: mockLocate })
    mockUseWatchPosition.mockReturnValue(null)
  })

  it('follows the user on the first map only, not after a run switch', async () => {
    mockUseWatchPosition.mockReturnValue({ latitude: 36.85, longitude: -76.0 })
    render(<LeadsView />)

    // The first dynamic import of LeadMap can pass 1s under a full parallel run
    await waitFor(() => expect(mockTrigger).toHaveBeenCalledTimes(1), {
      timeout: MAP_LOAD_TIMEOUT,
    })

    expect(screen.getByRole('img', { name: 'Your location' })).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Run'), {
      target: { value: 'run-old' },
    })

    await screen.findByTestId('map')
    // The new run's map keeps its fitted view, and the dot is still drawn
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(mockTrigger).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('img', { name: 'Your location' })).toBeTruthy()
  })

  it('opens the detail sheet when a row is tapped', () => {
    render(<LeadsView />)

    fireEvent.click(screen.getByRole('button', { name: /Bravo Dental/ }))

    expect(screen.getByRole('dialog', { name: 'Bravo Dental' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sorts by distance near me, with unlocated leads last', () => {
    mockUseGeolocation.mockReturnValue({
      position: { latitude: 36.8, longitude: -76 },
      status: 'located',
      locate: mockLocate,
    })
    mockUseGetLeads.mockReturnValue({
      data: { leads: leads.map((lead) => (lead.id === 'a' ? { ...lead, latitude: 37.5 } : lead)) },
      dataState: 'complete',
    })
    render(<LeadsView />)

    // Bravo sits on the origin, Alpha is farther, Gamma has no coordinates
    fireEvent.click(screen.getByRole('button', { name: 'Near me' }))

    expect(mockLocate).toHaveBeenCalled()
    expect(listNames('Leads by distance')).toEqual(['Bravo Dental', 'Alpha Plumbing', 'Gamma Roofing'])
  })

  it('keeps the priority sort when location is denied', () => {
    mockUseGeolocation.mockReturnValue({ position: null, status: 'denied', locate: mockLocate })
    render(<LeadsView />)

    fireEvent.click(screen.getByRole('button', { name: 'Near me' }))

    expect(screen.getByRole('status').textContent).toContain('Location denied')
    expect(listNames()).toEqual(['Alpha Plumbing', 'Bravo Dental', 'Gamma Roofing'])
  })

  afterEach(cleanup)

  it('loads the latest run by default and shows its funnel', () => {
    render(<LeadsView />)

    expect(mockUseGetLeads).toHaveBeenLastCalledWith({ runId: 'run-new' })
    expect(screen.getByLabelText('Run')).toHaveProperty('value', 'run-new')
    expect(screen.getByText('120')).toBeTruthy()
    expect(screen.getByText(/1 truncated query/)).toBeTruthy()
  })

  it('lists leads by priority with above-threshold leads hidden', () => {
    render(<LeadsView />)

    expect(listNames()).toEqual([
      'Alpha Plumbing',
      'Bravo Dental',
      'Gamma Roofing',
    ])
  })

  it('maps only leads with coordinates', async () => {
    render(<LeadsView />)

    const source = await screen.findByTestId('map-source', undefined, {
      timeout: MAP_LOAD_TIMEOUT,
    })

    expect(source.dataset.count).toBe('2')
  })

  it('applies filters to the list', () => {
    render(<LeadsView />)

    fireEvent.change(screen.getByLabelText('Vertical'), {
      target: { value: 'dentist' },
    })

    expect(listNames()).toEqual(['Bravo Dental'])

    fireEvent.change(screen.getByLabelText('Vertical'), {
      target: { value: '' },
    })
    fireEvent.click(screen.getByLabelText('Show above-threshold leads'))

    expect(listNames()).toContain('Xray HVAC')
  })

  it('switches runs', () => {
    render(<LeadsView />)

    fireEvent.change(screen.getByLabelText('Run'), {
      target: { value: 'run-old' },
    })

    expect(mockUseGetLeads).toHaveBeenLastCalledWith({ runId: 'run-old' })
  })

  it('resets filters when the run changes', () => {
    mockUseGetLeads.mockImplementation(({ runId }: { runId: string }) => ({
      data: {
        leads:
          runId === 'run-old'
            ? [
                makeLead({
                  id: 'n',
                  name: 'Norfolk Roofing',
                  vertical: 'roofer',
                }),
              ]
            : leads,
      },
      dataState: 'complete',
    }))
    render(<LeadsView />)

    fireEvent.change(screen.getByLabelText('Vertical'), {
      target: { value: 'dentist' },
    })
    fireEvent.change(screen.getByLabelText('Run'), {
      target: { value: 'run-old' },
    })

    expect(listNames()).toEqual(['Norfolk Roofing'])
  })

  it('keeps the resolved run when a refetch brings a newer one', () => {
    const { rerender } = render(<LeadsView />)

    fireEvent.click(screen.getByLabelText('Show above-threshold leads'))
    mockUseGetDiscoveryRuns.mockReturnValue({
      data: {
        discoveryRuns: [
          ...runs,
          makeRun({ id: 'run-newest', ranAt: '2026-12-02T00:00:00.000Z' }),
        ],
      },
      dataState: 'complete',
    })
    rerender(<LeadsView />)

    expect(screen.getByLabelText('Run')).toHaveProperty('value', 'run-new')
    expect(listNames()).toContain('Xray HVAC')
  })

  it('shows an error when runs fail to load', () => {
    mockUseGetDiscoveryRuns.mockReturnValue({
      error: new Error('forbidden'),
      dataState: 'empty',
    })
    render(<LeadsView />)

    expect(screen.getByText('Could not load discovery runs.')).toBeTruthy()
  })
})
