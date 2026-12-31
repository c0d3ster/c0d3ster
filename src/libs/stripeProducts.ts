import { SitePlan } from '@/graphql/schema'

// Product ids are not secret. Live and sandbox are separate Stripe accounts with their own ids.
const LIVE_PRODUCTS: Record<SitePlan, string> = {
  [SitePlan.Hosted]: 'prod_VuNCWIhEYv3Bci',
  [SitePlan.Maintained]: 'prod_VuNDhivTrHWXvB',
  [SitePlan.Managed]: 'prod_VuNDSXJe0hClBb',
}

const SANDBOX_PRODUCTS: Record<SitePlan, string> = {
  [SitePlan.Hosted]: 'prod_VuNAeAPGeouHQx',
  [SitePlan.Maintained]: 'prod_VuNBOEXM9BtMB3',
  [SitePlan.Managed]: 'prod_VuNBxucr3OfK0Y',
}

export const getPlanProductId = (
  plan: SitePlan,
  secretKey: string | undefined
): string =>
  (/^[sr]k_live_/.test(secretKey ?? '') ? LIVE_PRODUCTS : SANDBOX_PRODUCTS)[plan]
