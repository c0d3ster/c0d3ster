import { Buffer } from 'node:buffer'
import { Resend } from 'resend'

import { BRAND_NAME, SUPPORT_EMAIL } from '@/constants'
import { logger } from '@/libs/Logger'
import { getBaseUrl } from '@/utils/Env'

import type { InvoiceEmailProps } from './InvoiceEmail'

import { InvoiceEmail } from './InvoiceEmail'

type SendInvoiceEmailInput = InvoiceEmailProps & { to: string }

const IMAGE_CONTENT_ID = 'project-image'
const IMAGE_SRC = `cid:${IMAGE_CONTENT_ID}`

type InlineImage = { content: Buffer; filename?: string; contentId: string }

// The email carries its own copy, because stored image links expire. The invoice matters more
// than the picture, so a missing image is left out instead of failing the send.
const loadImage = async (
  image: string | undefined
): Promise<InlineImage | null> => {
  if (!image) return null
  try {
    // Logos can be paths on our own site
    const url = new URL(image, getBaseUrl())
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw new Error(`Image returned ${response.status}`)
    return {
      content: Buffer.from(await response.arrayBuffer()),
      filename: url.pathname.split('/').pop(),
      contentId: IMAGE_CONTENT_ID,
    }
  } catch (error) {
    logger.warn('Sending an invoice email without its image', { error })
    return null
  }
}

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
  const preview = await loadImage(sitePreviewUrl)
  const image = preview ?? (await loadImage(logoUrl))

  const { error } = await resend.emails.send({
    from: `${BRAND_NAME} <${SUPPORT_EMAIL}>`,
    to: [to],
    subject: `Invoice ${props.invoiceNumber} from ${BRAND_NAME}`,
    react: InvoiceEmail({
      ...props,
      sitePreviewUrl: preview ? IMAGE_SRC : undefined,
      logoUrl: image ? IMAGE_SRC : undefined,
    }),
    attachments: image ? [image] : undefined,
    replyTo: SUPPORT_EMAIL,
  })

  if (error) {
    throw new Error(`Failed to send email: ${error.message}`)
  }

  return { success: true }
}
