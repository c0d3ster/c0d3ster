'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'

import {
  useGetInvoice,
  useMarkInvoiceViewed,
} from '@/apiClients/invoiceApiClient'
import { InvoiceStatus } from '@/graphql/generated/graphql'
import { getScheduledPlanStart } from '@/libs/sitePlans'
import { formatCalendarDate } from '@/utils'
import { formatCurrency, isInvoicePayable } from '@/utils/Invoice'

import { InvoiceDocument } from './InvoiceDocument'
import { ManageBillingButton } from './ManageBillingButton'
import { PayInvoiceButton } from './PayInvoiceButton'
import { PrintInvoiceButton } from './PrintInvoiceButton'

type InvoiceDetailProps = {
  id: string
}

// The Stripe webhook can land a moment after the redirect back, so re-fetch
// for a short while until the paid amount moves.
const PAYMENT_POLL_MS = 2000
const PAYMENT_POLL_MAX_MS = 20000

export const InvoiceDetail = ({
  id,
}: InvoiceDetailProps): React.ReactElement => {
  const searchParams = useSearchParams()
  const paymentResult = searchParams.get('payment')
  const returnedFromStripe = paymentResult === 'success'
  const { data, loading, error, startPolling, stopPolling } = useGetInvoice(id)
  const [markViewed] = useMarkInvoiceViewed()
  const viewedRequested = useRef(false)
  const initialPayment = useRef<string | null>(null)

  const invoice = data?.getInvoice
  const status = invoice?.status
  // A waived build is paid with $0, so watch the paid status as well as the amount
  const payment =
    invoice && `${invoice.paidAmount}:${status === InvoiceStatus.Paid}`

  // First load of a sent invoice flips it to viewed
  useEffect(() => {
    if (status !== InvoiceStatus.Sent || viewedRequested.current) return
    viewedRequested.current = true
    markViewed({ variables: { id } }).catch(() => {
      viewedRequested.current = false
    })
  }, [status, id, markViewed])

  useEffect(() => {
    if (!returnedFromStripe || payment === undefined) return
    initialPayment.current ??= payment
    if (payment !== initialPayment.current) {
      stopPolling()
      return
    }
    startPolling(PAYMENT_POLL_MS)
    const timeout = setTimeout(stopPolling, PAYMENT_POLL_MAX_MS)
    return () => {
      clearTimeout(timeout)
      stopPolling()
    }
  }, [returnedFromStripe, payment, startPolling, stopPolling])

  if (loading && !invoice) {
    return (
      <div className='py-20 text-center font-mono text-green-400/60'>
        Loading...
      </div>
    )
  }

  if (error || !invoice) {
    return (
      <div className='py-20 text-center font-mono text-red-400/60'>
        Invoice not found.{' '}
        <Link
          href='/dashboard/invoices'
          className='text-green-400 underline hover:text-green-300'
        >
          Back to invoices
        </Link>
      </div>
    )
  }

  const balance = Math.max(invoice.totalAmount - invoice.paidAmount, 0)
  const { plan, planMonthlyPrice, planStartDate, subscription } = invoice
  const payable =
    isInvoicePayable(invoice.status) && (balance > 0 || Boolean(plan))
  const firstMonth =
    plan && !getScheduledPlanStart(planStartDate) ? (planMonthlyPrice ?? 0) : 0
  const depositAvailable =
    payable && invoice.paidAmount === 0 && invoice.depositAmount > 0

  return (
    <div className='mx-auto max-w-5xl space-y-6'>
      {returnedFromStripe && (
        <p className='rounded border border-green-400/40 bg-green-400/10 p-3 text-center font-mono text-sm text-green-300'>
          Thanks! Your payment is being confirmed.
        </p>
      )}
      {paymentResult === 'cancelled' && (
        <p className='rounded border border-yellow-400/40 bg-yellow-400/10 p-3 text-center font-mono text-sm text-yellow-300'>
          Payment cancelled. You have not been charged.
        </p>
      )}

      <InvoiceDocument invoice={invoice} />

      <div className='space-y-3 rounded-lg border border-green-400/20 bg-black/60 p-4 font-mono text-sm text-green-300'>
        {depositAvailable && (
          <p>
            Deposit: {formatCurrency(invoice.depositAmount)}
            {invoice.depositDueDate &&
              `, due ${formatCalendarDate(invoice.depositDueDate)}`}
          </p>
        )}
        {invoice.paidAmount > 0 && (
          <p>Paid so far: {formatCurrency(invoice.paidAmount)}</p>
        )}
        <p>Remaining balance: {formatCurrency(balance)}</p>

        {payable && (
          <div className='flex flex-wrap gap-3 pt-2'>
            {depositAvailable && (
              <PayInvoiceButton
                invoiceId={invoice.id}
                mode='deposit'
                amount={invoice.depositAmount}
              />
            )}
            <PayInvoiceButton
              invoiceId={invoice.id}
              mode='balance'
              amount={balance + firstMonth}
              label={plan ? 'PAY & START PLAN' : undefined}
            />
          </div>
        )}
        {subscription && subscription.status !== 'canceled' && (
          <ManageBillingButton invoiceId={invoice.id} />
        )}
        <PrintInvoiceButton />
      </div>
    </div>
  )
}
