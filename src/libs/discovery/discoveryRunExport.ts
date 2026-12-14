// Vendored from the-modernizer packages/schema/src/discovery-run-export.ts (PR #56),
// DiscoveryRunExport v1. The two repos share no package, so re-sync this copy when the
// modernizer's schema changes. Only the enums differ: the lead kind and detected feature values
// match c0d3ster's LeadKind and ProjectFeature, so this copy uses those enums directly.
// Coverage deadSiteCount, parkedDomainCount, socialPageCount and blockedCount are intentionally not
// stored; zod strips them. Ingest counts each kind from the leads instead.
import { z } from 'zod'

import type { LeadSiteContent } from '@/models'

import { LeadKind, ProjectFeature } from '@/graphql/schema'

const DISCOVERY_RUN_EXPORT_VERSION = 1

const latitudeSchema = z.number().min(-90).max(90)
const longitudeSchema = z.number().min(-180).max(180)

// What a run searched. v1 runs only produce 'city' and 'zips'; 'circle' and 'boundary' are for
// map-based scans.
const searchAreaSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('city'),
    city: z.string().min(1),
    state: z.string().min(1),
  }),
  z.object({
    kind: z.literal('zips'),
    zips: z.array(z.string().regex(/^\d{5}$/)).min(1),
  }),
  z.object({
    kind: z.literal('circle'),
    center: z.object({ latitude: latitudeSchema, longitude: longitudeSchema }),
    radiusMeters: z.number().positive(),
  }),
  z.object({
    kind: z.literal('boundary'),
    type: z.enum(['place', 'zcta']),
    geoid: z.string().min(1),
    name: z.string().min(1),
  }),
])

const count = z.number().int().nonnegative()
const signal = z.number().min(0).max(100).nullable()

const leadSignalsSchema = z.object({
  visual: signal,
  staticV2: signal,
  code: signal,
  seo: signal,
  accessibility: signal,
  bestPractices: signal,
  // Not in the score; a talking point
  performance: signal,
})

const detectedProjectFeatureSchema = z.object({
  feature: z.enum(ProjectFeature),
  label: z.string(),
  // What the inspector saw, e.g. "ServiceTitan" or "Contact form on the home page"
  detail: z.string(),
})

type SiteNavItem = LeadSiteContent['nav'][number]

const siteImageSchema = z.object({
  url: z.string().min(1),
  alt: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  kind: z.enum(['logo', 'icon', 'photo']),
  pageUrl: z.string(),
  // Order on its page, from the top
  order: z.number(),
})

// Typed so a recursive nav (children) still infers SiteNavItem
const navItemSchema: z.ZodType<SiteNavItem> = z.lazy(() =>
  z.object({
    label: z.string(),
    url: z.string(),
    children: z.array(navItemSchema).optional(),
  }))

// the-modernizer's LeadSiteContent (#20). Its caps (3 hero candidates, 24 images, 12 nav items)
// are enforced here too; the 32KB size cap is the modernizer's to apply before sending.
const strictLeadSiteContentSchema: z.ZodType<LeadSiteContent> = z.object({
  capturedAt: z.string(),
  siteName: z.string(),
  tagline: z.string().optional(),
  description: z.string().optional(),
  headline: z.string().optional(),
  about: z.string().optional(),
  logoUrl: z.string().optional(),
  faviconUrl: z.string().optional(),
  heroCandidates: z.array(z.string()).max(3),
  images: z.array(siteImageSchema).max(24),
  brandColors: z
    .object({
      primary: z.string(),
      secondary: z.string().optional(),
      accent: z.string().optional(),
      background: z.string().optional(),
      text: z.string().optional(),
    })
    .optional(),
  fonts: z.array(z.string()),
  nav: z.array(navItemSchema).max(12),
  footer: z
    .object({
      phone: z.string().optional(),
      email: z.string().optional(),
      address: z.string().optional(),
    })
    .optional(),
  socials: z.array(z.object({ platform: z.string(), url: z.string() })),
  hours: z.string().optional(),
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// Drop null fields (a missing value, not a wrong one), clamp the arrays to their caps, and default
// socials, so drift in the modernizer's output doesn't fail the whole run
const dropNulls = (value: unknown): unknown =>
  isRecord(value)
    ? Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null))
    : value

const normalizeSiteContent = (value: unknown): unknown => {
  if (!isRecord(value)) return value
  const content = dropNulls(value)
  if (!isRecord(content)) return content
  const clamp = (item: unknown, max: number): unknown =>
    Array.isArray(item) ? item.slice(0, max) : item
  return {
    ...content,
    heroCandidates: clamp(content.heroCandidates, 3),
    images: clamp(content.images, 24),
    nav: clamp(content.nav, 12),
    socials: content.socials ?? [],
    brandColors: dropNulls(content.brandColors),
    footer: dropNulls(content.footer),
  }
}

// Required and strict, for the site-content part endpoint where the content is the whole payload:
// anything that doesn't fit is a 400, never a silent null
export const strictSiteContentSchema = z.preprocess(
  normalizeSiteContent,
  strictLeadSiteContentSchema
)

// Fails soft: site content that still doesn't fit becomes null for that lead, not a 400 for the run
const leadSiteContentSchema = z
  .preprocess(normalizeSiteContent, strictLeadSiteContentSchema)
  .nullish()
  .catch(null)

const leadSchema = z.object({
  // Stable Google id: the upsert key across runs
  placeId: z.string().min(1),
  name: z.string(),
  kind: z.enum(LeadKind),
  vertical: z.string(),
  phone: z.string(),
  address: z.string(),
  latitude: latitudeSchema.nullable(),
  longitude: longitudeSchema.nullable(),
  url: z.string().nullable(),
  reviewCount: count,
  rating: z.number().min(0).max(5).nullable(),
  // Composite; null for every kind but scored
  score: z.number().min(0).max(100).nullable(),
  pitch: z.boolean().nullable(),
  signals: leadSignalsSchema.nullable(),
  notes: z.string(),
  platform: z.array(z.string()),
  detectedFeatures: z.array(detectedProjectFeatureSchema),
  screenshotUrl: z.string().nullable(),
  // Optional so a push from before #20 stays valid. Null when not inspected / no site.
  hasLogo: z.boolean().nullish(),
  siteContent: leadSiteContentSchema,
})

const runCoverageSchema = z.object({
  foundCount: count,
  dedupedCount: count,
  filteredCount: count,
  skippedKnownCount: count,
  scoredCount: count,
  // Every candidate whose site couldn't be scored: dead, parked, social and blocked together.
  // Ingest stores the count of unreachable-kind leads instead.
  unreachableCount: count,
  pitchCount: count,
  // Scored from pitchThreshold up to maybeThreshold
  maybeCount: count,
  // Queries that hit the 60-result cap
  truncatedQueries: z.array(z.string()),
  // Queries that errored, so the run is missing their results
  failedQueries: z.array(z.string()),
})

export const discoveryRunExportSchema = z
  .object({
    version: z.literal(DISCOVERY_RUN_EXPORT_VERSION),
    // e.g. "virginia-beach-va-2026-11-21-0930"; makes a re-push idempotent
    runId: z.string().min(1),
    city: z.string(),
    state: z.string(),
    area: searchAreaSchema,
    ranAt: z.string().datetime(),
    pitchThreshold: z.number(),
    // Stored per run like pitchThreshold, so old runs keep their meaning
    maybeThreshold: z.number(),
    coverage: runCoverageSchema,
    // c0d3ster-side extension, not in the-modernizer's export: set when the run is pushed without
    // siteContent because its content follows in parts to /site-content. Ingest then keeps the
    // site_content a re-seen lead already has instead of clearing it.
    siteContentDeferred: z.boolean().optional(),
    leads: z.array(leadSchema),
  })
  .refine(
    ({ maybeThreshold, pitchThreshold }) => maybeThreshold >= pitchThreshold,
    {
      message: 'maybeThreshold must be at least pitchThreshold',
      path: ['maybeThreshold'],
    }
  )

export type DiscoveryRunExport = z.infer<typeof discoveryRunExportSchema>
export type DiscoveryRunExportLead = DiscoveryRunExport['leads'][number]
