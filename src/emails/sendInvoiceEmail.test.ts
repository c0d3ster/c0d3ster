import { beforeEach, expect, it, vi } from 'vitest'

import { ProjectType } from '@/graphql/schema'

import { sendInvoiceEmail } from './sendInvoiceEmail'

const send = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({
  Resend: vi.fn().mockImplementation(() => ({ emails: { send } })),
}))

const input = {
  to: 'client@example.com',
  clientName: 'Casey',
  invoiceNumber: 'INV-2027-001',
  projectName: 'Site',
  projectType: ProjectType.Website,
  issuedAt: new Date('2027-01-02T12:00:00Z'),
  lineItems: [],
  subtotal: 0,
  taxAmount: 0,
  totalAmount: 0,
  invoiceUrl: 'https://example.com/invoices/1',
}

beforeEach(() => {
  vi.stubEnv('RESEND_API_KEY', 're_test')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.example.com')
  send.mockResolvedValue({ error: null })
})

it('embeds the site preview over the logo', async () => {
  await sendInvoiceEmail({
    ...input,
    sitePreviewUrl: 'https://r2.test/projects/1/preview.png?sig=abc',
    logoUrl: '/assets/logo.png',
  })

  expect(send.mock.calls[0]?.[0].attachments).toEqual([
    {
      path: 'https://r2.test/projects/1/preview.png?sig=abc',
      filename: 'preview.png',
      contentId: 'project-image',
    },
  ])
})

it('falls back to a logo stored on our own site', async () => {
  await sendInvoiceEmail({ ...input, logoUrl: '/assets/logo.png' })

  expect(send.mock.calls[0]?.[0].attachments[0].path).toBe(
    'https://www.example.com/assets/logo.png'
  )
})

it('sends without an attachment when there is no image', async () => {
  await sendInvoiceEmail(input)

  expect(send.mock.calls[0]?.[0].attachments).toBeUndefined()
})
