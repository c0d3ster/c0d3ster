import type { InvoiceSubscription, SitePlan } from '@/graphql/generated/graphql'

import { getScheduledPlanStart, getSitePlan } from '@/libs/sitePlans'
import { formatCardDate } from '@/utils'
import { formatCurrency } from '@/utils/Invoice'

type InvoicePlanSummaryProps = {
  plan: SitePlan
  monthlyPrice: number
  startDate?: string | null
  subscription?: Pick<
    InvoiceSubscription,
    'status' | 'currentPeriodEnd' | 'cancelAtPeriodEnd'
  > | null
}

const describeBilling = ({
  startDate,
  subscription,
}: Pick<InvoicePlanSummaryProps, 'startDate' | 'subscription'>): string => {
  if (!subscription) {
    const scheduled = getScheduledPlanStart(startDate)
    return scheduled
      ? `Billing starts ${formatCardDate(scheduled.toISOString())} and renews every month until cancelled.`
      : 'The first month is charged with the balance, then it renews every month until cancelled.'
  }

  const { status, currentPeriodEnd, cancelAtPeriodEnd } = subscription
  if (status === 'canceled') return 'Cancelled.'
  if (status === 'past_due' || status === 'unpaid') {
    return 'The last payment failed. Update the card to keep the plan running.'
  }
  const date = currentPeriodEnd ? formatCardDate(currentPeriodEnd) : null
  if (cancelAtPeriodEnd) return `Active until ${date ?? 'the period ends'}.`
  if (status === 'trialing') return `Billing starts ${date ?? 'soon'}.`
  return date ? `Active. Renews ${date}.` : 'Active.'
}

export const InvoicePlanSummary = ({
  plan,
  monthlyPrice,
  startDate,
  subscription,
}: InvoicePlanSummaryProps): React.ReactElement => {
  const { label, description } = getSitePlan(plan)

  return (
    <div className='space-y-2 rounded-lg border border-green-400/20 bg-black/60 p-4 font-mono text-sm text-green-300'>
      <div className='flex justify-between gap-4 font-bold text-green-400'>
        <p>{label}</p>
        <p>{formatCurrency(monthlyPrice)} / month</p>
      </div>
      <p className='text-green-300/80'>{description}</p>
      <p>{describeBilling({ startDate, subscription })}</p>
    </div>
  )
}
