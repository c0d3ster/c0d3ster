import type { GeoPoint } from '@/hooks'

import { LeadKind, LeadStatus } from '@/graphql/generated/graphql'

import type { Lead } from './leadMapUtils'

import { hasCoordinates } from './leadMapUtils'

type LeadSignals = NonNullable<Lead['signals']>
type SignalKey = Exclude<keyof LeadSignals, '__typename'>

// Signals are 0 to 100, higher is better; below this reads as a problem
const SIGNAL_PROBLEM_BELOW = 70
const MAX_PROBLEMS = 3
const EARTH_RADIUS_MILES = 3958.8

const SIGNAL_PROBLEMS: Record<SignalKey, string> = {
  visual: 'Dated design',
  staticV2: 'Outdated site build',
  code: 'Slow to load',
  performance: 'Slow to load',
  seo: 'Hard to find on Google',
  accessibility: 'Hard to use for some visitors',
  bestPractices: 'Outdated or insecure setup',
}

// Machine notes from the-modernizer. Keys with no wording here (staleness_weight
// and anything new) are skipped rather than shown raw
const NOTE_PROBLEMS: Record<string, string> = {
  no_ssl: 'No secure connection (browsers warn "Not secure")',
  no_viewport: 'Not built for phones',
  old_jquery: 'Uses outdated scripts',
  'wp-theme': 'Built on an outdated WordPress theme',
  table_layout: 'Layout built with old-style tables',
  no_og_tags: 'Poor link previews when shared',
  ie_compatible: 'Built for Internet Explorer',
  dead: 'Website does not load',
  parked: 'Domain is parked with no real site',
  blocked: 'Website blocked our check',
  social: 'Only a social media page, no website',
}

const getNoteProblem = (note: string): string | null => {
  const key = (note.split(':')[0] ?? '').trim().toLowerCase()
  return NOTE_PROBLEMS[key] ?? null
}

const KIND_PROBLEMS: Partial<Record<LeadKind, string>> = {
  [LeadKind.Greenfield]: 'No website',
  [LeadKind.DeadSite]: NOTE_PROBLEMS.dead,
  [LeadKind.ParkedDomain]: NOTE_PROBLEMS.parked,
  [LeadKind.SocialPage]: NOTE_PROBLEMS.social,
}

// Unreachable rows from older run files carry no reason, so only say a bot check
// answered when the note says so (the note's own wording covers that case)
const UNREACHABLE_UNKNOWN = 'Could not check the website'

const getKindProblems = (lead: Lead): string[] => {
  if (lead.kind === LeadKind.Unreachable) {
    return getNoteProblem(lead.notes ?? '') === NOTE_PROBLEMS.blocked
      ? []
      : [UNREACHABLE_UNKNOWN]
  }
  const problem = lead.kind ? KIND_PROBLEMS[lead.kind] : undefined
  return problem ? [problem] : []
}

const getNoteProblems = (notes: string | null | undefined): string[] =>
  (notes ?? '')
    .split(/[,;|\n]+/)
    .map((note) => note.trim())
    .filter(Boolean)
    .flatMap((note) => {
      const problem = getNoteProblem(note)
      return problem ? [problem] : []
    })

const getSignalProblems = (signals: Lead['signals']): string[] => {
  if (!signals) return []
  const keys: SignalKey[] = [
    'visual',
    'staticV2',
    'code',
    'performance',
    'seo',
    'accessibility',
    'bestPractices',
  ]
  return keys
    .flatMap((key) => {
      const value = signals[key]
      return typeof value === 'number' && value < SIGNAL_PROBLEM_BELOW
        ? [{ key, value }]
        : []
    })
    .sort((a, b) => a.value - b.value)
    .map(({ key }) => SIGNAL_PROBLEMS[key])
}

// Top three problems in plain words: missing or broken site first, then the
// run's notes, then the weakest signals
export const getLeadProblems = (lead: Lead): string[] =>
  [
    ...new Set([
      ...getKindProblems(lead),
      ...getNoteProblems(lead.notes),
      ...getSignalProblems(lead.signals),
    ]),
  ].slice(0, MAX_PROBLEMS)

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180

// Haversine great-circle distance
export const getDistanceMiles = (from: GeoPoint, to: GeoPoint): number => {
  const dLat = toRadians(to.latitude - from.latitude)
  const dLon = toRadians(to.longitude - from.longitude)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(a)))
}

export const getLeadDistanceMiles = (
  lead: Lead,
  origin: GeoPoint
): number | null =>
  hasCoordinates(lead) ? getDistanceMiles(origin, lead) : null

// Nearest first; leads with no coordinates keep their order at the end
export const sortLeadsByDistance = (
  leads: readonly Lead[],
  origin: GeoPoint
): Lead[] =>
  leads
    .map((lead) => ({ lead, distance: getLeadDistanceMiles(lead, origin) }))
    .sort((a, b) => {
      if (a.distance === null || b.distance === null) {
        return Number(a.distance === null) - Number(b.distance === null)
      }
      return a.distance - b.distance
    })
    .map(({ lead }) => lead)

// null when the lead must not be called or has no number
export const getCallHref = (lead: Lead): string | null => {
  if (lead.status === LeadStatus.DoNotContact) return null
  const phone = lead.phone ?? ''
  const extension = phone.search(/ext|[x#,]/i)
  const main = extension === -1 ? phone : phone.slice(0, extension)
  const digits = main.replace(/[^\d+]/g, '')
  return digits ? `tel:${digits}` : null
}

// Stored urls can lack a scheme (example.com); anything that is not http(s) gets no link
export const getWebsiteHref = (lead: Lead): string | null => {
  const raw = lead.url?.trim()
  if (!raw) return null
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(raw)
    ? raw
    : `https://${raw.replace(/^\/+/, '')}`
  try {
    const parsed = new URL(withScheme)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.href
  } catch {
    return null
  }
}

// iPadOS reports a Mac user agent, so touch support tells them apart
export const isAppleMobile = (
  userAgent: string,
  maxTouchPoints: number
): boolean =>
  /iPad|iPhone|iPod/.test(userAgent) ||
  (/Macintosh/.test(userAgent) && maxTouchPoints > 1)

export const getDirectionsUrl = (lead: Lead, apple: boolean): string | null => {
  const address = [lead.name, lead.address, lead.city, lead.state]
    .filter(Boolean)
    .join(', ')
  const destination = hasCoordinates(lead)
    ? `${lead.latitude},${lead.longitude}`
    : lead.address
      ? address
      : null
  if (!destination) return null

  if (apple) {
    return `https://maps.apple.com/?${new URLSearchParams({ daddr: destination })}`
  }
  const params = new URLSearchParams({ api: '1', destination })
  if (lead.placeId) params.set('destination_place_id', lead.placeId)
  return `https://www.google.com/maps/dir/?${params}`
}
