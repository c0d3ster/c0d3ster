import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ProjectFeature, ProjectType } from '@/graphql/schema'

import { InvoiceEmail } from './InvoiceEmail'

describe('InvoiceEmail', () => {
  it('renders line items and a Pay Now link to the invoice page', () => {
    const html = renderToStaticMarkup(
      InvoiceEmail({
        clientName: 'Casey',
        invoiceNumber: 'INV-2026-001',
        projectName: 'Site',
        projectType: ProjectType.Website,
        overview: 'A fast new site',
        sitePreviewUrl: 'cid:site-preview',
        issuedAt: new Date('2027-01-02T12:00:00Z'),
        lineItems: [
          {
            feature: ProjectFeature.Auth,
            description: 'Auth <setup>',
            quantity: 1,
            unitPrice: 500,
            total: 500,
          },
          {
            feature: ProjectFeature.Seo,
            description: 'SEO Setup',
            quantity: 1,
            unitPrice: 0,
            total: 0,
          },
        ],
        subtotal: 500,
        taxAmount: 0,
        totalAmount: 500,
        invoiceUrl: 'https://example.com/invoices/abc',
      })
    )

    expect(html).toContain('INV-2026-001')
    expect(html).toContain('Auth &lt;setup&gt;')
    expect(html).toContain('$500.00')
    expect(html).toContain('href="https://example.com/invoices/abc"')
    expect(html).toContain('Pay Now')
    expect(html).toContain('January 2, 2027')
    expect(html).toContain('A fast new site')
    expect(html).toContain('src="cid:site-preview"')
    expect(html).toContain('Metadata, sitemap')
    // Reworded lines lose the stock note, which may no longer fit
    expect(html).not.toContain('User sign-up, sign-in')
  })
})
