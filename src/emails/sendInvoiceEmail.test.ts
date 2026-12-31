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

const fetchMock = vi.fn()

const sent = (): { attachments?: { filename: string }[]; react: unknown } =>
  send.mock.calls[0]?.[0]

beforeEach(() => {
  vi.stubEnv('RESEND_API_KEY', 're_test')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://www.example.com')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(async () => new Response('image'))
  send.mockResolvedValue({ error: null })
})

it('embeds the site preview over the logo', async () => {
  await sendInvoiceEmail({
    ...input,
    sitePreviewUrl: 'https://r2.test/projects/1/preview.png?sig=abc',
    logoUrl: '/assets/logo.png',
  })

  expect(sent().attachments).toEqual([
    expect.objectContaining({
      filename: 'preview.png',
      contentId: 'project-image',
    }),
  ])
})

it('falls back to a logo stored on our own site', async () => {
  await sendInvoiceEmail({ ...input, logoUrl: '/assets/logo.png' })

  expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
    'https://www.example.com/assets/logo.png'
  )
  expect(sent().attachments?.[0]?.filename).toBe('logo.png')
})

it('uses the logo when the preview is missing from storage', async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }))

  await sendInvoiceEmail({
    ...input,
    sitePreviewUrl: 'https://r2.test/gone.png',
    logoUrl: '/assets/logo.png',
  })

  expect(sent().attachments?.[0]?.filename).toBe('logo.png')
})

it('still sends when no image can be loaded', async () => {
  fetchMock.mockRejectedValue(new Error('offline'))

  await sendInvoiceEmail({ ...input, logoUrl: '/assets/logo.png' })

  expect(send).toHaveBeenCalledOnce()
  expect(sent().attachments).toBeUndefined()
})
