import { Resend } from 'resend'

import { BRAND_NAME, SUPPORT_EMAIL } from '@/constants'

import type { SiteEditFailedEmailProps } from './SiteEditFailedEmail'

import { SiteEditFailedEmail } from './SiteEditFailedEmail'

/** Tells the admin that a client's publish failed. */
export const sendSiteEditFailedEmail = async (
  props: SiteEditFailedEmailProps
): Promise<{ success: true }> => {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY environment variable is required')
  }

  const resend = new Resend(apiKey)

  const { error } = await resend.emails.send({
    from: `${BRAND_NAME} <${SUPPORT_EMAIL}>`,
    to: [SUPPORT_EMAIL],
    subject: `Site edit failed: ${props.projectName}`,
    react: SiteEditFailedEmail(props),
    replyTo: SUPPORT_EMAIL,
  })

  if (error) {
    throw new Error(`Failed to send email: ${error.message}`)
  }

  return { success: true }
}
