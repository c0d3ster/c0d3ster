import type Stripe from 'stripe'

import { and, desc, eq, notInArray, sql } from 'drizzle-orm'
import { z } from 'zod'

import type { ProjectSubscriptionRecord } from '@/models'

import { SitePlan } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { logger } from '@/libs/Logger'
import { getStripe } from '@/libs/Stripe'
import { schemas } from '@/models'

// Ended, or never paid for in the first place. Everything else (trialing, past_due, ...) is live.
const NOT_LIVE_STATUSES = ['canceled', 'incomplete', 'incomplete_expired']

const isLive = (status: string): boolean => !NOT_LIVE_STATUSES.includes(status)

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
      notInArray(schemas.projectSubscriptions.status, NOT_LIVE_STATUSES)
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
    const { subscriptions } = getStripe()
    const { metadata: rawMetadata } =
      await subscriptions.retrieve(stripeSubscriptionId)
    const { success, data: metadata } = metadataSchema.safeParse(rawMetadata)
    if (!success) {
      logger.warn('Stripe subscription is not a site plan, ignoring', {
        stripeSubscriptionId,
      })
      return
    }

    const { projectId } = metadata
    await db.transaction(async (tx) => {
      // One sync per project at a time. The state is read inside the lock so a slow webhook
      // can't overwrite newer state, and two new plans can't both miss each other.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${projectId}, 0))`
      )
      let subscription = await subscriptions.retrieve(stripeSubscriptionId)

      const rows = await tx
        .select()
        .from(schemas.projectSubscriptions)
        .where(eq(schemas.projectSubscriptions.projectId, projectId))
      const isKnown = rows.some(
        (row) => row.stripeSubscriptionId === stripeSubscriptionId
      )
      const otherLive = rows.find(
        (row) =>
          row.stripeSubscriptionId !== stripeSubscriptionId &&
          isLive(row.status)
      )
      if (otherLive && !isKnown && isLive(subscription.status)) {
        subscription = await subscriptions.cancel(stripeSubscriptionId)
        logger.error('Duplicate site plan cancelled, refund needed', {
          projectId,
          stripeSubscriptionId,
          existingSubscriptionId: otherLive.stripeSubscriptionId,
        })
      }

      const item: Stripe.SubscriptionItem | undefined =
        subscription.items.data[0]
      if (!item) {
        throw new Error(`Subscription ${stripeSubscriptionId} has no items`)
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
      await tx
        .insert(schemas.projectSubscriptions)
        .values({ ...metadata, stripeSubscriptionId, ...state })
        .onConflictDoUpdate({
          target: schemas.projectSubscriptions.stripeSubscriptionId,
          set: { ...state, updatedAt: new Date() },
        })
      logger.info('Site plan synced', {
        projectId,
        stripeSubscriptionId,
        status: state.status,
      })
    })
  }

  // Ends a plan right away. Safe to repeat: Stripe rejects cancelling one that already ended.
  async cancelNow(stripeSubscriptionId: string): Promise<void> {
    const { subscriptions } = getStripe()
    const { status } = await subscriptions.retrieve(stripeSubscriptionId)
    if (status === 'canceled' || status === 'incomplete_expired') return
    await subscriptions.cancel(stripeSubscriptionId)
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
