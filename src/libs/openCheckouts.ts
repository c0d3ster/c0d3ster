import type Stripe from 'stripe'

import { getStripe } from '@/libs/Stripe'

// Closes unpaid checkout pages, so a stale tab can't charge a client a second time.
// Stripe drops open sessions after 24 hours, so the list stays short.
export const expireOpenCheckouts = async (
  matches: (session: Stripe.Checkout.Session) => boolean
): Promise<void> => {
  const { sessions } = getStripe().checkout
  for await (const session of sessions.list({ status: 'open', limit: 100 })) {
    if (matches(session)) await sessions.expire(session.id)
  }
}
