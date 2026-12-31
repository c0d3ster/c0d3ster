import 'reflect-metadata'

import type { NextRequest } from 'next/server'
import type Stripe from 'stripe'

import { auth } from '@clerk/nextjs/server'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'

import { InvoiceStatus } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import {
  buildCheckoutLineItems,
  calculateCheckoutCents,
  isCheckoutMode,
} from '@/libs/invoiceCheckout'
import { logger } from '@/libs/Logger'
import { expireOpenCheckouts } from '@/libs/openCheckouts'
import { getScheduledPlanStart } from '@/libs/sitePlans'
import { getStripe } from '@/libs/Stripe'
import { getPlanProductId } from '@/libs/stripeProducts'
import { users } from '@/models'
import { invoiceService } from '@/services'
import { deriveInvoiceAmounts } from '@/services/InvoiceService'
import { findLiveSubscription } from '@/services/SubscriptionService'

type RouteContext = { params: Promise<{ id: string }> }

const PAYABLE_STATUSES: InvoiceStatus[] = [
  InvoiceStatus.Sent,
  InvoiceStatus.Viewed,
  InvoiceStatus.PartiallyPaid,
]

// Stripe's limit on one-time prices in a subscription checkout (payment mode allows 100)
const MAX_ONE_TIME_ITEMS_WITH_PLAN = 20

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ error }, { status })

export const POST = async (
  request: NextRequest,
  { params }: RouteContext
): Promise<NextResponse> => {
  const { userId } = await auth()
  if (!userId) return errorResponse('Unauthorized', 401)

  const mode = request.nextUrl.searchParams.get('mode')
  if (!isCheckoutMode(mode)) {
    return errorResponse('mode must be "deposit" or "balance"', 400)
  }

  try {
    const user = await db.query.users.findFirst({
      where: eq(users.clerkId, userId),
    })
    if (!user) return errorResponse('User not found', 404)

    const { id } = await params
    const invoice = await invoiceService.getInvoiceById(id)
    // Same response for missing and not-yours so invoice ids can't be probed
    if (!invoice || invoice.clientId !== user.id) {
      return errorResponse('Invoice not found', 404)
    }
    if (!PAYABLE_STATUSES.includes(invoice.status)) {
      return errorResponse(`Invoice is ${invoice.status} and cannot be paid`, 400)
    }
    if (mode === 'deposit') {
      if (!invoice.depositPercent) {
        return errorResponse('Invoice has no deposit', 400)
      }
      if (invoice.paidAmount > 0) {
        return errorResponse('Deposit has already been paid', 400)
      }
    }

    const amountCents = calculateCheckoutCents(invoice, mode)
    // The deposit never starts the plan, the balance does. A waived build has nothing else to pay.
    const invoicePlan = mode === 'balance' ? invoice.plan : null
    const hasLivePlan =
      invoicePlan !== null &&
      Boolean(await findLiveSubscription(invoice.projectId))
    // Another invoice already started the plan, so only the build is left to pay here
    const plan = hasLivePlan ? null : invoicePlan
    if (amountCents <= 0 && !plan) {
      return errorResponse(
        hasLivePlan
          ? 'This project already has an active plan'
          : 'Nothing left to pay on this invoice',
        400
      )
    }

    const lineItems = buildCheckoutLineItems(
      deriveInvoiceAmounts(invoice),
      invoice.lineItems,
      amountCents,
      mode
    )
    const baseUrl = Env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin
    const invoiceUrl = `${baseUrl}/dashboard/invoices/${invoice.id}`

    const chargedItems =
      plan && lineItems.length > MAX_ONE_TIME_ITEMS_WITH_PLAN
        ? [
            {
              name: `Invoice ${invoice.invoiceNumber} balance`,
              unitAmountCents: amountCents,
            },
          ]
        : lineItems
    const oneTimeItems = chargedItems.map(({ name, unitAmountCents }) => ({
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: unitAmountCents,
        product_data: { name },
      },
    }))
    const shared = {
      customer_email: user.email,
      success_url: `${invoiceUrl}?payment=success`,
      cancel_url: `${invoiceUrl}?payment=cancelled`,
    }
    const metadata = {
      invoiceId: invoice.id,
      projectId: invoice.projectId,
      mode,
    }
    const scheduledStart = getScheduledPlanStart(invoice.planStartDate)
    const sessionParams: Stripe.Checkout.SessionCreateParams = plan
      ? {
          ...shared,
          mode: 'subscription',
          // Stripe puts the one-time items on the first charge only
          line_items: [
            ...oneTimeItems,
            {
              quantity: 1,
              price_data: {
                currency: 'usd',
                product: getPlanProductId(plan, Env.STRIPE_SECRET_KEY),
                unit_amount: Math.round((invoice.planMonthlyPrice ?? 0) * 100),
                recurring: { interval: 'month' },
              },
            },
          ],
          // amount_total will include the first month, so record what belongs to the invoice
          metadata: { ...metadata, invoiceAmountCents: String(amountCents) },
          subscription_data: {
            metadata: {
              invoiceId: invoice.id,
              projectId: invoice.projectId,
              clientId: invoice.clientId,
              plan,
            },
            ...(scheduledStart && {
              trial_end: Math.floor(scheduledStart.getTime() / 1000),
            }),
          },
        }
      : {
          ...shared,
          mode: 'payment',
          line_items: oneTimeItems,
          metadata,
          payment_intent_data: { metadata },
        }

    // Only the newest checkout may be paid. Two open ones could charge the invoice, or start
    // the project's plan, twice.
    await expireOpenCheckouts(
      (open) =>
        open.metadata?.invoiceId === invoice.id ||
        (plan !== null &&
          open.mode === 'subscription' &&
          open.metadata?.projectId === invoice.projectId)
    )
    const session = await getStripe().checkout.sessions.create(sessionParams)

    if (!session.url) {
      logger.error('Stripe checkout session has no url', {
        invoiceId: invoice.id,
      })
      return errorResponse('Failed to create checkout session', 500)
    }
    return NextResponse.json({ url: session.url })
  } catch (error) {
    logger.error('Failed to create checkout session', { error })
    return errorResponse('Failed to create checkout session', 500)
  }
}
