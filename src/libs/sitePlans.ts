type SitePlanDetails = {
  label: string
  monthlyPrice: number
  description: string
}

/**
 * Client-safe copy and standard price for each monthly site plan. Keyed by the raw string so it
 * can be indexed from the server enum ('hosted') or the codegen'd client enum ('Hosted').
 * Every plan includes domain renewal. New pages, features, redesigns, photo shoots and ads are
 * quoted separately on all of them. Keep names and prices in step with the Stripe products.
 */
const sitePlans: Record<string, SitePlanDetails> = {
  hosted: {
    label: 'Hosted plan',
    monthlyPrice: 20,
    description:
      'Website hosting, domain settings and renewal, security certificate, and fixing anything that breaks. Content changes are quoted separately.',
  },
  maintained: {
    label: 'Maintained plan',
    monthlyPrice: 35,
    description:
      'Everything in Hosted, plus occasional small edits on request: hours, wording, prices and photo swaps.',
  },
  managed: {
    label: 'Managed plan',
    monthlyPrice: 50,
    description:
      'Everything in Maintained, plus weekly and seasonal changes at no extra cost (menus, specials, listings, events, project photos) and upkeep of connected tools.',
  },
}

export const getSitePlan = (plan: string): SitePlanDetails => {
  const details = sitePlans[plan.toLowerCase()]
  if (!details) throw new Error(`No site plan defined for "${plan}"`)
  return details
}

// Stripe rejects a trial_end under 48 hours away, so leave an hour of slack for the checkout itself
const MIN_START_DELAY_MS = 49 * 60 * 60 * 1000

// Stripe caps a trial at 730 days
const MAX_START_DELAY_MS = 729 * 24 * 60 * 60 * 1000

// Start dates are stored as UTC midnight, which is still the evening before in the US.
// Noon UTC falls on the chosen day in every US timezone.
const toBillingStart = (startDate: Date | string): Date => {
  const start = new Date(startDate)
  start.setUTCHours(12, 0, 0, 0)
  return start
}

export const isPlanStartTooFar = (
  startDate: Date | string | null | undefined,
  now: Date = new Date()
): boolean =>
  Boolean(startDate) &&
  toBillingStart(startDate ?? now).getTime() - now.getTime() >
    MAX_START_DELAY_MS

/**
 * The date billing starts when it is far enough ahead to schedule. Null means the plan starts,
 * and its first month is charged, as soon as the client checks out.
 */
export const getScheduledPlanStart = (
  startDate: Date | string | null | undefined,
  now: Date = new Date()
): Date | null => {
  if (!startDate) return null
  const start = toBillingStart(startDate)
  return start.getTime() - now.getTime() >= MIN_START_DELAY_MS ? start : null
}
