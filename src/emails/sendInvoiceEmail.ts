import { Resend } from 'resend'

import { BRAND_NAME, SUPPORT_EMAIL } from '@/constants'

import type { InvoiceEmailProps } from './InvoiceEmail'

import { InvoiceEmail } from './InvoiceEmail'

type SendInvoiceEmailInput = InvoiceEmailProps & { to: string }

const PREVIEW_CONTENT_ID = 'site-preview'

export const sendInvoiceEmail = async ({
  to,
  sitePreviewUrl,
  ...props
}: SendInvoiceEmailInput): Promise<{ success: true }> => {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY environment variable is required')
  }

  const resend = new Resend(apiKey)

  const { error } = await resend.emails.send({
    from: `${BRAND_NAME} <${SUPPORT_EMAIL}>`,
    to: [to],
    subject: `Invoice ${props.invoiceNumber} from ${BRAND_NAME}`,
    // The stored image's link expires, so the email carries its own copy
    react: InvoiceEmail({
      ...props,
      sitePreviewUrl: sitePreviewUrl && `cid:${PREVIEW_CONTENT_ID}`,
    }),
    attachments: sitePreviewUrl
      ? [
          {
            path: sitePreviewUrl,
            filename: new URL(sitePreviewUrl).pathname.split('/').pop(),
            contentId: PREVIEW_CONTENT_ID,
          },
        ]
      : undefined,
    replyTo: SUPPORT_EMAIL,
  })

  if (error) {
    throw new Error(`Failed to send email: ${error.message}`)
  }

  return { success: true }
}
