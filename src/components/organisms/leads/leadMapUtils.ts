import type {
  GetDiscoveryRunsQuery,
  GetLeadsQuery,
} from '@/graphql/generated/graphql'

import { LeadKind, LeadStatus } from '@/graphql/generated/graphql'

export type Lead = GetLeadsQuery['leads'][number]
export type DiscoveryRun = GetDiscoveryRunsQuery['discoveryRuns'][number]

// the-modernizer's PITCH_THRESHOLD, used only when no run is loaded
export const DEFAULT_PITCH_THRESHOLD = 81

// no_site: a dead site, parked domain or social page; like greenfield, the business needs a site
type MarkerKind =
  | 'pitch'
  | 'greenfield'
  | 'no_site'
  | 'unreachable'
  | 'above'
  | 'unscored'

type MarkerStyle = {
  kind: MarkerKind
  color: string
  radius: number
}

type StatusBadge = {
  label: string
  color: string
}

type LeadFeatureProperties = {
  id: string
  markerKind: MarkerKind
  color: string
  radius: number
  // Empty string when the lead has no badge, so layer filters stay simple
  badge: string
}

type LeadFeature = {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: [number, number] }
  properties: LeadFeatureProperties
}

export type LeadFeatureCollection = {
  type: 'FeatureCollection'
  features: LeadFeature[]
}

type LeadBounds = [[number, number], [number, number]]

export type LeadFilterState = {
  vertical: string | null
  kind: LeadKind | null
  scoreMin: number | null
  scoreMax: number | null
  statuses: LeadStatus[]
  notVisited: boolean
  showAboveThreshold: boolean
}

export const DEFAULT_LEAD_FILTERS: LeadFilterState = {
  vertical: null,
  kind: null,
  scoreMin: null,
  scoreMax: null,
  statuses: [],
  notVisited: false,
  showAboveThreshold: false,
}

// Workflow order for buttons, filters and the map key; the generated enum is alphabetical
export const LEAD_STATUS_ORDER: readonly LeadStatus[] = [
  LeadStatus.New,
  LeadStatus.Visited,
  LeadStatus.Pitched,
  LeadStatus.FollowUp,
  LeadStatus.RequestSent,
  LeadStatus.Won,
  LeadStatus.Pass,
  LeadStatus.NotInterested,
  LeadStatus.DoNotContact,
  LeadStatus.Invalid,
]

// Leads you've ruled out stay off the map and list unless their status is picked
const HIDDEN_BY_DEFAULT: readonly LeadStatus[] = [
  LeadStatus.Pass,
  LeadStatus.Invalid,
]

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  [LeadStatus.New]: 'new',
  [LeadStatus.Visited]: 'visited',
  [LeadStatus.Pitched]: 'pitched',
  [LeadStatus.FollowUp]: 'follow up',
  [LeadStatus.RequestSent]: 'request sent',
  [LeadStatus.Won]: 'won',
  [LeadStatus.NotInterested]: 'not interested',
  [LeadStatus.DoNotContact]: 'do not contact',
  [LeadStatus.Invalid]: 'invalid',
  [LeadStatus.Pass]: 'pass',
}

// Display order: scored first, then the kinds that need a site, then blocked
export const LEAD_KIND_ORDER: LeadKind[] = [
  LeadKind.Scored,
  LeadKind.Greenfield,
  LeadKind.DeadSite,
  LeadKind.ParkedDomain,
  LeadKind.SocialPage,
  LeadKind.Unreachable,
]

export const LEAD_KIND_LABELS: Record<LeadKind, string> = {
  [LeadKind.Scored]: 'scored',
  [LeadKind.Greenfield]: 'greenfield',
  [LeadKind.DeadSite]: 'dead site',
  [LeadKind.ParkedDomain]: 'parked domain',
  [LeadKind.SocialPage]: 'social page',
  [LeadKind.Unreachable]: 'unreachable',
}

// Every status but new gets a dot. Colors stay clear of the marker colors
// (red to yellow, greens, blues, orange and grays) and of each other
const STATUS_BADGE_COLORS: Partial<Record<LeadStatus, string>> = {
  [LeadStatus.Visited]: '#38bdf8',
  [LeadStatus.Pitched]: '#f472b6',
  [LeadStatus.FollowUp]: '#14b8a6',
  [LeadStatus.RequestSent]: '#fbbf24',
  [LeadStatus.Won]: '#a855f7',
  [LeadStatus.NotInterested]: '#78716c',
  [LeadStatus.DoNotContact]: '#ef4444',
  [LeadStatus.Invalid]: '#000000',
  [LeadStatus.Pass]: '#ffffff',
}

export const STATUS_BADGES: ReadonlyArray<StatusBadge & { status: LeadStatus }> =
  LEAD_STATUS_ORDER.flatMap((status) => {
    const color = STATUS_BADGE_COLORS[status]
    return color ? [{ status, label: LEAD_STATUS_LABELS[status], color }] : []
  })

type Rgb = [number, number, number]

const PITCH_WORST: Rgb = [153, 27, 27] // deep red at score 0
const PITCH_BEST: Rgb = [250, 204, 21] // yellow at score 80
const GREENFIELD_FEW: Rgb = [187, 247, 208] // pale green, few reviews
const GREENFIELD_MANY: Rgb = [34, 197, 94] // bright green, many reviews (dark green blends into the roads)
const NO_SITE_FEW: Rgb = [147, 197, 253] // light blue, few reviews
const NO_SITE_MANY: Rgb = [30, 58, 138] // dark blue, many reviews
const PITCH_COLOR_TOP_SCORE = 80
const GREENFIELD_MAX_REVIEWS_LOG = 3 // 1,000 reviews reads as maximum

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const mixRgb = (from: Rgb, to: Rgb, t: number): string => {
  const channels = from.map((channel, i) =>
    Math.round(channel + ((to[i] ?? channel) - channel) * t)
  )
  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

export const getMarkerKind = (lead: Lead, threshold: number): MarkerKind => {
  if (lead.kind === LeadKind.Greenfield) return 'greenfield'
  if (
    lead.kind === LeadKind.DeadSite ||
    lead.kind === LeadKind.ParkedDomain ||
    lead.kind === LeadKind.SocialPage
  )
    return 'no_site'
  if (lead.kind === LeadKind.Unreachable) return 'unreachable'
  if (lead.pitch !== null && lead.pitch !== undefined) {
    return lead.pitch ? 'pitch' : 'above'
  }
  const { score } = lead
  if (score === null || score === undefined) return 'unscored'
  return score < threshold ? 'pitch' : 'above'
}

export const getMarkerStyle = (lead: Lead, threshold: number): MarkerStyle => {
  const kind = getMarkerKind(lead, threshold)

  if (kind === 'pitch') {
    const t = clamp((lead.score ?? 0) / PITCH_COLOR_TOP_SCORE, 0, 1)
    return {
      kind,
      color: mixRgb(PITCH_WORST, PITCH_BEST, t),
      radius: 6 + (1 - t) * 8,
    }
  }
  if (kind === 'greenfield' || kind === 'no_site') {
    const reviewsLog = Math.log10(Math.max(lead.reviewCount, 0) + 1)
    const t = clamp(reviewsLog / GREENFIELD_MAX_REVIEWS_LOG, 0, 1)
    const [few, many] =
      kind === 'greenfield'
        ? [GREENFIELD_FEW, GREENFIELD_MANY]
        : [NO_SITE_FEW, NO_SITE_MANY]
    return { kind, color: mixRgb(few, many, t), radius: 6 + t * 8 }
  }
  if (kind === 'unreachable') {
    return { kind, color: '#f97316', radius: 8 }
  }
  if (kind === 'unscored') {
    return { kind, color: '#e5e7eb', radius: 5 }
  }
  return { kind, color: '#9ca3af', radius: 4 }
}

export const getStatusBadge = (status: LeadStatus): StatusBadge | null => {
  const color = STATUS_BADGE_COLORS[status]
  return color ? { label: LEAD_STATUS_LABELS[status], color } : null
}

export const formatScore = (score: number | null | undefined): string =>
  // Floored, so a pitch at 80.6 never reads as 81 next to 'pitch under 81'
  score === null || score === undefined ? '-' : String(Math.floor(score))

export const hasCoordinates = (
  lead: Lead
): lead is Lead & { latitude: number; longitude: number } =>
  typeof lead.latitude === 'number' && typeof lead.longitude === 'number'

// Leads with no coordinates are skipped; they still show in the list
export const toLeadFeatureCollection = (
  leads: readonly Lead[],
  threshold: number
): LeadFeatureCollection => ({
  type: 'FeatureCollection',
  features: leads.filter(hasCoordinates).map((lead) => {
    const { kind, color, radius } = getMarkerStyle(lead, threshold)
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lead.longitude, lead.latitude] },
      properties: {
        id: lead.id,
        markerKind: kind,
        color,
        radius,
        badge: getStatusBadge(lead.status)?.color ?? '',
      },
    }
  }),
})

export const getLeadBounds = (leads: readonly Lead[]): LeadBounds | null => {
  const located = leads.filter(hasCoordinates)
  if (located.length === 0) return null

  const longitudes = located.map(({ longitude }) => longitude)
  const latitudes = located.map(({ latitude }) => latitude)
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ]
}

export const filterLeads = (
  leads: readonly Lead[],
  filters: LeadFilterState,
  threshold: number
): Lead[] => {
  const hasScoreRange = filters.scoreMin !== null || filters.scoreMax !== null

  return leads.filter((lead) => {
    if (filters.vertical && lead.vertical !== filters.vertical) return false
    if (filters.kind && lead.kind !== filters.kind) return false
    if (
      filters.statuses.length > 0 &&
      !filters.statuses.includes(lead.status)
    ) {
      return false
    }
    if (
      filters.statuses.length === 0 &&
      HIDDEN_BY_DEFAULT.includes(lead.status)
    ) {
      return false
    }
    if (
      filters.notVisited &&
      filters.statuses.length === 0 &&
      lead.status !== LeadStatus.New
    )
      return false
    // An explicit score range overrides the above-threshold hiding
    if (
      !filters.showAboveThreshold &&
      !hasScoreRange &&
      getMarkerKind(lead, threshold) === 'above'
    ) {
      return false
    }
    if (!hasScoreRange) return true

    // A score range only matches leads that have a score
    const { score } = lead
    if (score === null || score === undefined) return false
    if (filters.scoreMin !== null && score < filters.scoreMin) return false
    return filters.scoreMax === null || score <= filters.scoreMax
  })
}

// Lowest score first, then most reviews; unscored leads go after scored ones
export const sortLeadsByPriority = (leads: readonly Lead[]): Lead[] =>
  [...leads].sort((a, b) => {
    const aScored = a.score !== null && a.score !== undefined
    const bScored = b.score !== null && b.score !== undefined
    if (aScored !== bScored) return aScored ? -1 : 1
    if (aScored && bScored && a.score !== b.score) {
      return (a.score ?? 0) - (b.score ?? 0)
    }
    if (a.reviewCount !== b.reviewCount) return b.reviewCount - a.reviewCount
    return a.name.localeCompare(b.name)
  })

export const getVerticals = (leads: readonly Lead[]): string[] =>
  [
    ...new Set(
      leads
        .map(({ vertical }) => vertical)
        .filter((vertical): vertical is string => !!vertical)
    ),
  ].sort((a, b) => a.localeCompare(b))

export const getLatestRun = (
  runs: readonly DiscoveryRun[]
): DiscoveryRun | null =>
  runs.reduce<DiscoveryRun | null>(
    (latest, run) =>
      !latest || Date.parse(run.ranAt) > Date.parse(latest.ranAt)
        ? run
        : latest,
    null
  )

export const countActiveFilters = (filters: LeadFilterState): number =>
  [
    filters.vertical !== null,
    filters.kind !== null,
    filters.scoreMin !== null || filters.scoreMax !== null,
    filters.statuses.length > 0,
    filters.notVisited,
    filters.showAboveThreshold,
  ].filter(Boolean).length

type SdfImage = { width: number; height: number; data: Uint8Array }

// A diamond as a signed distance field, so MapLibre can tint it per lead
// with icon-color. MapLibre reads the edge at alpha 192.
export const createDiamondImage = (size: number): SdfImage => {
  const center = size / 2
  const radius = size * 0.375
  const falloff = 24

  // RGBA, only alpha carries the distance
  const data = Uint8Array.from({ length: size * size * 4 }, (_, i) => {
    if (i % 4 !== 3) return 0
    const pixel = (i - 3) / 4
    const x = (pixel % size) + 0.5
    const y = Math.floor(pixel / size) + 0.5
    const distance =
      (Math.abs(x - center) + Math.abs(y - center) - radius) / Math.SQRT2
    return clamp(Math.round(192 - distance * falloff), 0, 255)
  })

  return { width: size, height: size, data }
}
