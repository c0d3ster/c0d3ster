import { Resend } from 'resend'

import { BRAND_NAME, SUPPORT_EMAIL } from '@/constants'
import { getBaseUrl } from '@/utils/Env'

import type { InvoiceEmailProps } from './InvoiceEmail'

import { InvoiceEmail } from './InvoiceEmail'

type SendInvoiceEmailInput = InvoiceEmailProps & { to: string }

const IMAGE_CONTENT_ID = 'project-image'
const IMAGE_SRC = `cid:${IMAGE_CONTENT_ID}`

export const sendInvoiceEmail = async ({
  to,
  sitePreviewUrl,
  logoUrl,
  ...props
}: SendInvoiceEmailInput): Promise<{ success: true }> => {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY environment variable is required')
  }

  const resend = new Resend(apiKey)
  // Logos can be paths on our own site
  const image = sitePreviewUrl ?? logoUrl
  const imageUrl = image ? new URL(image, getBaseUrl()) : null

  const { error } = await resend.emails.send({
    from: `${BRAND_NAME} <${SUPPORT_EMAIL}>`,
    to: [to],
    subject: `Invoice ${props.invoiceNumber} from ${BRAND_NAME}`,
    // The stored image's link expires, so the email carries its own copy
    react: InvoiceEmail({
      ...props,
      sitePreviewUrl: sitePreviewUrl && IMAGE_SRC,
      logoUrl: logoUrl && IMAGE_SRC,
    }),
    attachments: imageUrl
      ? [
          {
            path: imageUrl.href,
            filename: imageUrl.pathname.split('/').pop(),
            contentId: IMAGE_CONTENT_ID,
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
