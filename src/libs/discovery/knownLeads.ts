import { z } from 'zod'

// Caps one lookup so the IN list stays small; the-modernizer batches larger sets
export const KNOWN_LEADS_MAX_PLACE_IDS = 500

export const knownLeadsRequestSchema = z.object({
  placeIds: z.array(z.string()).max(KNOWN_LEADS_MAX_PLACE_IDS),
})

export type KnownLeadsRequest = z.infer<typeof knownLeadsRequestSchema>
