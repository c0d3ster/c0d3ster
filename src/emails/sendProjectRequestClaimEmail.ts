import { Resend } from 'resend'

import { BRAND_NAME, SUPPORT_EMAIL } from '@/constants'

import type { ProjectRequestClaimEmailProps } from './ProjectRequestClaimEmail'

import { ProjectRequestClaimEmail } from './ProjectRequestClaimEmail'

export const sendProjectRequestClaimEmail = async (
  props: ProjectRequestClaimEmailProps
): Promise<{ success: true }> => {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY environment variable is required')
  }

  const resend = new Resend(apiKey)

  const { error } = await resend.emails.send({
    from: `${BRAND_NAME} <${SUPPORT_EMAIL}>`,
    to: [props.contactEmail],
    subject: `Your ${props.projectName} project request from ${BRAND_NAME}`,
    react: ProjectRequestClaimEmail(props),
    replyTo: SUPPORT_EMAIL,
  })

  if (error) {
    throw new Error(`Failed to send email: ${error.message}`)
  }

  return { success: true }
}
