import type Stripe from 'stripe'

import { and, desc, eq, notInArray } from 'drizzle-orm'
import { z } from 'zod'

import type { ProjectSubscriptionRecord } from '@/models'

import { SitePlan } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { logger } from '@/libs/Logger'
import { getStripe } from '@/libs/Stripe'
import { schemas } from '@/models'

// Stripe never bills these again. Everything else (trialing, past_due, ...) still counts as live.
const ENDED_STATUSES = ['canceled', 'incomplete_expired']

// Set by the invoice checkout route, and how a subscription is tied back to its project
const metadataSchema = z.object({
  invoiceId: z.uuid(),
  projectId: z.uuid(),
  clientId: z.uuid(),
  plan: z.enum(SitePlan),
})

const toId = (value: string | { id: string }): string =>
  typeof value === 'string' ? value : value.id

export const findLiveSubscription = async (
  projectId: string
): Promise<ProjectSubscriptionRecord | undefined> =>
  db.query.projectSubscriptions.findFirst({
    where: and(
      eq(schemas.projectSubscriptions.projectId, projectId),
      notInArray(schemas.projectSubscriptions.status, ENDED_STATUSES)
    ),
  })

export class SubscriptionService {
  async getInvoiceSubscription(
    invoiceId: string
  ): Promise<ProjectSubscriptionRecord | undefined> {
    return db.query.projectSubscriptions.findFirst({
      where: eq(schemas.projectSubscriptions.invoiceId, invoiceId),
      orderBy: [desc(schemas.projectSubscriptions.createdAt)],
    })
  }

  // Reads the current state from Stripe instead of trusting the event, so replayed or
  // out-of-order webhooks always converge on the same row.
  async syncFromStripe(stripeSubscriptionId: string): Promise<void> {
    const subscription =
      await getStripe().subscriptions.retrieve(stripeSubscriptionId)
    const metadata = metadataSchema.safeParse(subscription.metadata)
    const item: Stripe.SubscriptionItem | undefined = subscription.items.data[0]
    if (!metadata.success || !item) {
      logger.warn('Stripe subscription is not a site plan, ignoring', {
        stripeSubscriptionId,
      })
      return
    }

    const { projectId } = metadata.data
    const existing = await findLiveSubscription(projectId)
    if (
      existing &&
      existing.stripeSubscriptionId !== stripeSubscriptionId &&
      !ENDED_STATUSES.includes(subscription.status)
    ) {
      // Two checkouts were completed for one project: the client is being billed twice
      logger.error('Project has more than one live site plan', {
        projectId,
        stripeSubscriptionId,
        existingSubscriptionId: existing.stripeSubscriptionId,
      })
    }

    const state = {
      monthlyPrice: (item.price.unit_amount ?? 0) / 100,
      stripeCustomerId: toId(subscription.customer),
      status: subscription.status,
      currentPeriodEnd: new Date(item.current_period_end * 1000),
      // The customer portal schedules a cancellation with either field
      cancelAtPeriodEnd:
        subscription.cancel_at_period_end || subscription.cancel_at !== null,
    }
    await db
      .insert(schemas.projectSubscriptions)
      .values({ ...metadata.data, stripeSubscriptionId, ...state })
      .onConflictDoUpdate({
        target: schemas.projectSubscriptions.stripeSubscriptionId,
        set: { ...state, updatedAt: new Date() },
      })
    logger.info('Site plan synced', {
      projectId,
      stripeSubscriptionId,
      status: state.status,
    })
  }

  // Stripe's hosted page for changing the card, seeing past charges and cancelling
  async createPortalUrl(
    { stripeCustomerId }: Pick<ProjectSubscriptionRecord, 'stripeCustomerId'>,
    returnUrl: string
  ): Promise<string> {
    const session = await getStripe().billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: returnUrl,
    })
    return session.url
  }
}
