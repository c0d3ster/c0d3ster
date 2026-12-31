'use client'

import Image from 'next/image'
import { useState } from 'react'

import type { GetInvoiceQuery } from '@/graphql/generated/graphql'

import { BRAND_NAME, LOGO_PATH, SUPPORT_EMAIL, WEBSITE_URL } from '@/constants'
import { InvoiceStatus } from '@/graphql/generated/graphql'
import { formatCalendarDate, formatCardDate } from '@/utils'
import { formatCurrency, isInvoiceOverdue } from '@/utils/Invoice'
import { getProjectTypeLabel } from '@/validations'

import { InvoiceLineItemsTable } from './InvoiceLineItemsTable'
import { InvoicePlanSummary } from './InvoicePlanSummary'
import { InvoiceStatusBadge } from './InvoiceStatusBadge'

type InvoiceDocumentProps = {
  invoice: NonNullable<GetInvoiceQuery['getInvoice']>
}

// Waiting on payment is the normal state of a printed invoice, so only print the others
const UNPRINTED_STATUSES: InvoiceStatus[] = [
  InvoiceStatus.Sent,
  InvoiceStatus.Viewed,
]

const withoutQuery = (url?: string | null): string | undefined =>
  url?.split('?')[0]

// Every refetch signs the same image again. Keeping the first link stops the picture from
// downloading again each time the page polls for a payment.
const useStableUrl = (url?: string | null): string | null | undefined => {
  const [stableUrl, setStableUrl] = useState(url)
  if (withoutQuery(url) === withoutQuery(stableUrl)) return stableUrl
  setStableUrl(url)
  return url
}

const captionClass = 'font-bold text-green-400 print:text-black'

const Detail = ({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}): React.ReactElement => (
  <div className='grid grid-cols-[7rem_1fr] gap-3 sm:grid-cols-[9rem_1fr]'>
    <dt className='font-bold text-green-400 print:text-black'>{label}:</dt>
    <dd className='min-w-0 wrap-break-word'>{children}</dd>
  </div>
)

const TotalRow = ({
  label,
  amount,
}: {
  label: string
  amount: string
}): React.ReactElement => (
  <div className='flex justify-between gap-6'>
    <dt>{label}</dt>
    <dd>{amount}</dd>
  </div>
)

/**
 * The invoice itself, laid out like a paper quote. Payment and admin controls live outside it,
 * because printing the page (or saving it as a PDF) prints only this element: see the
 * .invoice-document rules in global.css.
 */
export const InvoiceDocument = ({
  invoice,
}: InvoiceDocumentProps): React.ReactElement => {
  const { projectType, overview, timeline } = invoice.projectDetails
  const sitePreviewUrl = useStableUrl(invoice.projectDetails.sitePreviewUrl)
  const logoUrl = useStableUrl(invoice.projectDetails.logoUrl)
  const balance = Math.max(invoice.totalAmount - invoice.paidAmount, 0)

  return (
    <article className='invoice-document space-y-8 rounded-lg border border-green-400/40 bg-black/80 p-4 font-mono text-sm text-green-300 sm:p-8 print:space-y-4 print:rounded-none print:border-0 print:bg-white print:p-0 print:text-xs print:text-black'>
      {/* Two rows, so the preview image starts level with the first client detail */}
      <div className='grid gap-x-8 gap-y-6 md:grid-cols-2 print:grid-cols-2 print:gap-y-3'>
        <div className='flex items-center gap-4'>
          <p className='text-3xl font-bold text-green-400 print:text-green-700'>
            {BRAND_NAME}
          </p>
          <Image
            src={LOGO_PATH}
            alt={`${BRAND_NAME} logo`}
            width={72}
            height={72}
            loading='eager'
          />
        </div>

        <div className='flex justify-between gap-6'>
          {/* Fits beside the logo, so the status never pushes the preview image down */}
          <div className='flex flex-col items-start justify-between'>
            <div
              className={
                UNPRINTED_STATUSES.includes(invoice.status)
                  ? 'print:hidden'
                  : undefined
              }
            >
              <InvoiceStatusBadge
                status={invoice.status}
                overdue={isInvoiceOverdue(invoice)}
              />
            </div>
            {sitePreviewUrl && (
              <p
                className={`${captionClass} mt-auto hidden md:block print:block`}
              >
                Site Preview
              </p>
            )}
          </div>
          <dl className='space-y-1'>
            <TotalRow label='Invoice' amount={invoice.invoiceNumber} />
            <TotalRow
              label='Date'
              amount={formatCardDate(invoice.sentAt ?? invoice.createdAt)}
            />
            {invoice.balanceDueDate && (
              <TotalRow
                label='Due'
                amount={formatCalendarDate(invoice.balanceDueDate)}
              />
            )}
          </dl>
        </div>

        <dl className='space-y-3 print:space-y-1.5'>
          <Detail label='Invoice for'>
            <p>{invoice.clientName}</p>
            {invoice.clientEmail !== invoice.clientName && (
              <p>{invoice.clientEmail}</p>
            )}
          </Detail>
          <Detail label='Project'>{invoice.projectName}</Detail>
          <Detail label='Type'>{getProjectTypeLabel(projectType)}</Detail>
          {timeline && <Detail label='Timeline'>{timeline}</Detail>}
          {overview && <Detail label='Description'>{overview}</Detail>}
        </dl>

        {!sitePreviewUrl && logoUrl && (
          <Image
            src={logoUrl}
            alt={`${invoice.projectName} logo`}
            width={480}
            height={240}
            loading='eager'
            unoptimized
            className='max-h-60 w-full object-contain'
          />
        )}
        {sitePreviewUrl && (
          <div>
            {/* On phones the header row is far above, so the caption sits here instead */}
            <p className={`${captionClass} mb-2 md:hidden print:hidden`}>
              Site Preview
            </p>
            <Image
              src={sitePreviewUrl}
              alt={`Preview of ${invoice.projectName}`}
              width={960}
              height={600}
              loading='eager'
              unoptimized
              className='aspect-16/10 w-full border-2 border-green-400/60 object-cover object-top print:border-black'
            />
          </div>
        )}
      </div>

      {invoice.lineItems.length > 0 && (
        <InvoiceLineItemsTable lineItems={invoice.lineItems} />
      )}

      <div className='grid gap-6 md:grid-cols-2 print:grid-cols-2'>
        <dl className='space-y-1'>
          <TotalRow
            label='Subtotal'
            amount={formatCurrency(invoice.subtotal)}
          />
          {invoice.discountAmount ? (
            <TotalRow
              label={invoice.discountLabel ?? 'Discount'}
              amount={`-${formatCurrency(invoice.discountAmount)}`}
            />
          ) : null}
          {invoice.taxAmount > 0 && (
            <TotalRow
              label={`Tax (${(invoice.taxRate * 100).toFixed(2)}%)`}
              amount={formatCurrency(invoice.taxAmount)}
            />
          )}
          <div className='border-t border-green-400/40 pt-2 text-lg font-bold text-green-400 print:border-black print:text-black'>
            <TotalRow
              label='Total'
              amount={formatCurrency(invoice.totalAmount)}
            />
          </div>
          {invoice.paidAmount > 0 && (
            <>
              <TotalRow
                label='Paid'
                amount={`-${formatCurrency(invoice.paidAmount)}`}
              />
              <TotalRow label='Balance' amount={formatCurrency(balance)} />
            </>
          )}
          {invoice.paidAmount === 0 && invoice.depositAmount > 0 && (
            <TotalRow
              label={
                invoice.depositDueDate
                  ? `Deposit due ${formatCalendarDate(invoice.depositDueDate)}`
                  : 'Deposit due'
              }
              amount={formatCurrency(invoice.depositAmount)}
            />
          )}
        </dl>
        {(invoice.notes || invoice.paymentInstructions) && (
          <div className='space-y-2 text-xs whitespace-pre-line italic'>
            {invoice.notes && <p>{invoice.notes}</p>}
            {invoice.paymentInstructions && (
              <p>{invoice.paymentInstructions}</p>
            )}
          </div>
        )}
      </div>

      {invoice.plan && (
        <InvoicePlanSummary
          plan={invoice.plan}
          monthlyPrice={invoice.planMonthlyPrice ?? 0}
          startDate={invoice.planStartDate}
          subscription={invoice.subscription}
        />
      )}

      <footer className='space-y-1'>
        <p className='font-bold text-green-400 print:text-black'>
          Thank you for choosing {BRAND_NAME}. We look forward to building with
          you!
        </p>
        <p className='text-xs text-green-300/60 print:text-black'>
          {WEBSITE_URL} · {SUPPORT_EMAIL}
        </p>
      </footer>
    </article>
  )
}
