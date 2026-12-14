import { z } from 'zod'

import { leadSiteContentSchema } from './discoveryRunExport'

// Under Vercel's ~4.5MB body cap, with room for headers
export const SITE_CONTENT_PART_MAX_BYTES = 4 * 1024 * 1024
const SITE_CONTENT_PART_MAX_LEADS = 100

// One batch of site content for leads already pushed in a run. A big run sends its leads without
// siteContent, then sends the content in as many of these as fit under the body cap.
export const siteContentPartSchema = z.object({
  leads: z
    .array(
      z.object({
        placeId: z.string().trim().min(1),
        // Same soft-fail as the run push: content that doesn't fit is stored as null
        siteContent: leadSiteContentSchema,
      })
    )
    .min(1)
    .max(SITE_CONTENT_PART_MAX_LEADS),
})

export type SiteContentPart = z.infer<typeof siteContentPartSchema>
