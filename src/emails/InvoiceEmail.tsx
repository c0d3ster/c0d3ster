import * as React from 'react'

import type { ProjectFeature, ProjectType } from '@/graphql/schema'

import {
  BRAND_NAME,
  LOGO_PATH,
  SUPPORT_EMAIL,
  WEBSITE_URL,
} from '@/constants'
import { getLineItemNotes } from '@/libs/featureLabels'
import { getScheduledPlanStart, getSitePlan } from '@/libs/sitePlans'
import { getProjectTypeLabel } from '@/validations'

export type InvoiceEmailLineItem = {
  feature?: ProjectFeature | null
  description: string
  quantity: number
  unitPrice: number
  total: number
}

export type InvoiceEmailProps = {
  clientName: string
  invoiceNumber: string
  projectName: string
  projectType: ProjectType
  overview?: string
  timeline?: string
  // http(s) or cid: addresses. The logo stands in until there is a site preview.
  sitePreviewUrl?: string
  logoUrl?: string
  issuedAt: Date
  lineItems: InvoiceEmailLineItem[]
  subtotal: number
  discountLabel?: string | null
  discountAmount?: number | null
  taxAmount: number
  totalAmount: number
  depositAmount?: number | null
  depositDueDate?: Date | null
  balanceDueDate?: Date | null
  plan?: string | null
  planMonthlyPrice?: number | null
  planStartDate?: Date | null
  notes?: string | null
  paymentInstructions?: string | null
  invoiceUrl: string
}

const formatMoney = (amount: number): string =>
  amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

const formatDate = (date: Date, timeZone = 'UTC'): string =>
  date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone,
  })

const describePlanStart = (startDate?: Date | null): string => {
  const scheduled = getScheduledPlanStart(startDate)
  return scheduled
    ? `Billing starts ${formatDate(scheduled)} and renews every month until cancelled.`
    : 'The first month is charged with your balance, then it renews every month until cancelled.'
}

const GREEN = '#16a34a'
const cell = { padding: '8px', border: '1px solid #14532d' }
const amountCell: React.CSSProperties = {
  ...cell,
  textAlign: 'right',
  whiteSpace: 'nowrap',
  verticalAlign: 'top',
}

const DetailRow = ({
  label,
  value,
}: {
  label: string
  value?: string
}): React.ReactElement | null =>
  value ? (
    <tr>
      <td
        style={{
          padding: '4px 12px 4px 0',
          fontWeight: 'bold',
          verticalAlign: 'top',
          whiteSpace: 'nowrap',
        }}
      >
        {label}:
      </td>
      <td style={{ padding: '4px 0', width: '100%' }}>{value}</td>
    </tr>
  ) : null

export const InvoiceEmail = ({
  clientName,
  invoiceNumber,
  projectName,
  projectType,
  overview,
  timeline,
  sitePreviewUrl,
  logoUrl,
  issuedAt,
  lineItems,
  subtotal,
  discountLabel,
  discountAmount,
  taxAmount,
  totalAmount,
  depositAmount,
  depositDueDate,
  balanceDueDate,
  plan,
  planMonthlyPrice,
  planStartDate,
  notes,
  paymentInstructions,
  invoiceUrl,
}: InvoiceEmailProps): React.ReactElement => (
  <div
    style={{
      fontFamily: 'Arial, sans-serif',
      maxWidth: '600px',
      margin: '0 auto',
    }}
  >
    <table
      style={{
        width: '100%',
        backgroundColor: '#000000',
        borderBottom: `3px solid ${GREEN}`,
        fontFamily: "'Courier New', monospace",
      }}
    >
      <tbody>
        <tr>
          <td style={{ padding: '16px', width: '56px' }}>
            <img
              src={`https://www.${WEBSITE_URL}${LOGO_PATH}`}
              alt=''
              width='56'
              height='56'
            />
          </td>
          <td style={{ color: '#4ade80', fontSize: '26px', fontWeight: 'bold' }}>
            {BRAND_NAME}
          </td>
          <td
            style={{
              padding: '16px',
              color: '#86efac',
              fontSize: '14px',
              textAlign: 'right',
            }}
          >
            Invoice {invoiceNumber}
            <br />
            {/* A moment in time, unlike the due dates, so it needs our own timezone */}
            {formatDate(issuedAt, 'America/New_York')}
          </td>
        </tr>
      </tbody>
    </table>

    <p>Hi {clientName},</p>
    <p>
      Here is your invoice for <strong>{projectName}</strong>.
    </p>

    <table style={{ width: '100%', margin: '16px 0' }}>
      <tbody>
        <DetailRow label='Project' value={projectName} />
        <DetailRow label='Type' value={getProjectTypeLabel(projectType)} />
        <DetailRow label='Timeline' value={timeline} />
        <DetailRow label='Description' value={overview} />
      </tbody>
    </table>

    {sitePreviewUrl ? (
      <div style={{ margin: '16px 0' }}>
        <p style={{ margin: '0 0 8px', fontWeight: 'bold' }}>Site Preview</p>
        <img
          src={sitePreviewUrl}
          alt={`Preview of ${projectName}`}
          width='596'
          style={{
            display: 'block',
            width: '100%',
            height: 'auto',
            boxSizing: 'border-box',
            border: '2px solid #000000',
          }}
        />
      </div>
    ) : logoUrl ? (
      <p style={{ margin: '16px 0', textAlign: 'center' }}>
        <img
          src={logoUrl}
          alt={`${projectName} logo`}
          width='240'
          style={{ width: '240px', maxWidth: '100%', height: 'auto' }}
        />
      </p>
    ) : null}

    <table
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        border: '2px solid #000000',
      }}
    >
      <thead>
        <tr
          style={{
            textAlign: 'left',
            backgroundColor: GREEN,
            color: '#ffffff',
          }}
        >
          <th style={cell}>Service</th>
          <th style={{ ...cell, textAlign: 'right' }}>Rate</th>
          <th style={amountCell}>Total price</th>
        </tr>
      </thead>
      <tbody>
        {lineItems.map((item, index) => (
          <tr key={index}>
            <td style={cell}>
              {item.description}
              {getLineItemNotes(item) ? (
                <div
                  style={{ marginTop: '4px', color: '#555', fontSize: '12px' }}
                >
                  {getLineItemNotes(item)}
                </div>
              ) : null}
            </td>
            <td style={amountCell}>
              {item.quantity !== 1 ? `${item.quantity} × ` : ''}
              {formatMoney(item.unitPrice)}
            </td>
            <td style={amountCell}>{formatMoney(item.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>

    <div style={{ marginTop: '16px', textAlign: 'right' }}>
      <p>Subtotal: {formatMoney(subtotal)}</p>
      {discountAmount ? (
        <p>
          {discountLabel || 'Discount'}: -{formatMoney(discountAmount)}
        </p>
      ) : null}
      {taxAmount > 0 ? <p>Tax: {formatMoney(taxAmount)}</p> : null}
      <p style={{ fontSize: '18px' }}>
        <strong>Total: {formatMoney(totalAmount)}</strong>
      </p>
    </div>

    {depositAmount ? (
      <p>
        Deposit due: <strong>{formatMoney(depositAmount)}</strong>
        {depositDueDate ? ` by ${formatDate(depositDueDate)}` : ''}
      </p>
    ) : null}
    {balanceDueDate ? <p>Balance due by {formatDate(balanceDueDate)}</p> : null}

    {plan && planMonthlyPrice ? (
      <div
        style={{
          margin: '16px 0',
          padding: '15px',
          border: '1px solid #16a34a',
          borderRadius: '5px',
        }}
      >
        <p style={{ marginTop: 0 }}>
          <strong>
            {getSitePlan(plan).label}: {formatMoney(planMonthlyPrice)} / month
          </strong>
        </p>
        <p>{getSitePlan(plan).description}</p>
        <p style={{ marginBottom: 0 }}>{describePlanStart(planStartDate)}</p>
      </div>
    ) : null}

    <p style={{ textAlign: 'center', margin: '30px 0' }}>
      <a
        href={invoiceUrl}
        style={{
          backgroundColor: '#16a34a',
          color: '#ffffff',
          padding: '12px 28px',
          borderRadius: '5px',
          textDecoration: 'none',
          fontWeight: 'bold',
        }}
      >
        Pay Now
      </a>
    </p>

    {notes ? (
      <p>
        <strong>Notes:</strong> {notes}
      </p>
    ) : null}
    {paymentInstructions ? (
      <p>
        <strong>Payment instructions:</strong> {paymentInstructions}
      </p>
    ) : null}

    <p style={{ marginTop: '30px', fontWeight: 'bold' }}>
      Thank you for choosing {BRAND_NAME}. We look forward to building with you!
    </p>
    <p style={{ color: '#666', fontSize: '12px' }}>
      {WEBSITE_URL} · {SUPPORT_EMAIL}
    </p>
  </div>
)
