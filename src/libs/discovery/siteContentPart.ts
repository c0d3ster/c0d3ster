import { z } from 'zod'

import { strictSiteContentSchema } from './discoveryRunExport'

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
        // Required and strict, unlike the run push: a missing or invalid entry is a 400, so a
        // drifted re-send can't overwrite good stored content with null
        siteContent: strictSiteContentSchema,
      })
    )
    .min(1)
    .max(SITE_CONTENT_PART_MAX_LEADS),
})

export type SiteContentPart = z.infer<typeof siteContentPartSchema>
