import 'reflect-metadata'

import type { NextRequest } from 'next/server'
import type Stripe from 'stripe'

import { GraphQLError } from 'graphql'
import { NextResponse } from 'next/server'

import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import { getStripe } from '@/libs/Stripe'
import { invoiceService, subscriptionService } from '@/services'

// Retrying can't fix a missing invoice or one that is already paid/cancelled
const isUnrecoverable = (error: unknown): boolean =>
  error instanceof GraphQLError &&
  (error.extensions.code === 'NOT_FOUND' ||
    error.extensions.code === 'INVALID_STATUS')

const toId = (value: string | { id: string }): string =>
  typeof value === 'string' ? value : value.id

// A plan checkout also charges the first month, which is not a payment toward the invoice
const getInvoiceCents = (session: Stripe.Checkout.Session): number => {
  if (session.mode !== 'subscription') return session.amount_total ?? 0
  const cents = Number(session.metadata?.invoiceAmountCents)
  if (!Number.isInteger(cents) || cents < 0) {
    throw new Error(`Session ${session.id} has no valid invoiceAmountCents`)
  }
  return cents
}

const handleCheckoutCompleted = async (
  session: Stripe.Checkout.Session
): Promise<void> => {
  const invoiceId = session.metadata?.invoiceId
  if (!invoiceId) {
    logger.warn('Stripe checkout session has no invoiceId metadata', {
      sessionId: session.id,
    })
    return
  }
  // A waived build whose plan starts later has nothing to pay at checkout
  const nothingDue =
    session.mode === 'subscription' &&
    session.payment_status === 'no_payment_required'
  if (session.payment_status !== 'paid' && !nothingDue) {
    logger.info('Stripe checkout session not paid yet, ignoring', {
      sessionId: session.id,
      paymentStatus: session.payment_status,
    })
    return
  }

  const subscriptionId = session.subscription && toId(session.subscription)
  const result = await invoiceService
    .recordPayment({
      invoiceId,
      amount: getInvoiceCents(session) / 100,
      checkoutSessionId: session.id,
    })
    .catch(async (error: unknown) => {
      // The invoice can't take this payment (e.g. it was cancelled), so its plan must not renew
      if (subscriptionId && isUnrecoverable(error)) {
        await subscriptionService.cancelNow(subscriptionId)
        logger.error('Plan cancelled for an unpayable invoice, refund needed', {
          invoiceId,
          sessionId: session.id,
          subscriptionId,
        })
      }
      throw error
    })
  if (subscriptionId) await subscriptionService.syncFromStripe(subscriptionId)

  logger.info('Stripe payment processed', {
    invoiceId,
    sessionId: session.id,
    ...result,
  })
}

const handleEvent = async (event: Stripe.Event): Promise<void> => {
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutCompleted(event.data.object)
      break
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await subscriptionService.syncFromStripe(event.data.object.id)
      break
    default:
      break
  }
}

export const POST = async (request: NextRequest): Promise<NextResponse> => {
  const webhookSecret = Env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    logger.error('STRIPE_WEBHOOK_SECRET not configured')
    return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 })
  }

  const signature = request.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }

  // The raw body is required: signature verification fails on re-serialized JSON
  const payload = await request.text()

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(payload, signature, webhookSecret)
  } catch (error) {
    logger.warn('Stripe webhook signature verification failed', { error })
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    await handleEvent(event)
  } catch (error) {
    // A non-2xx makes Stripe retry, except for states a retry can't fix
    if (isUnrecoverable(error)) {
      logger.error('Stripe payment could not be applied to invoice', { error })
      return NextResponse.json({ received: true })
    }
    logger.error('Stripe webhook handler failed', { error })
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 })
  }
  return NextResponse.json({ received: true })
}
