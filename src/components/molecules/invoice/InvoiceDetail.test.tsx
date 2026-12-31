import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  useGetInvoice,
  useMarkInvoiceViewed,
} from '@/apiClients/invoiceApiClient'
import { InvoiceStatus, ProjectType, SitePlan } from '@/graphql/generated/graphql'

import { InvoiceDetail } from './InvoiceDetail'

vi.mock('@/apiClients/invoiceApiClient', () => ({
  useGetInvoice: vi.fn(),
  useMarkInvoiceViewed: vi.fn(),
}))

const searchParams = new URLSearchParams()
vi.mock('next/navigation', () => ({
  useSearchParams: () => searchParams,
}))

const markViewed = vi.fn()
const startPolling = vi.fn()
const stopPolling = vi.fn()

const baseInvoice = {
  id: 'inv-1',
  projectName: 'Acme Portal',
  clientName: 'Casey Client',
  clientEmail: 'c@x.io',
  projectDetails: {
    projectType: ProjectType.WebApp,
    overview: 'A client portal',
    timeline: '2 months',
    sitePreviewUrl: 'https://r2.test/preview' as string | null,
    logoUrl: '/client-logo.png' as string | null,
  },
  invoiceNumber: 'INV-2026-001',
  status: InvoiceStatus.Sent,
  depositPercent: 50,
  depositAmount: 450,
  depositDueDate: null,
  balanceDueDate: null,
  subtotal: 1000,
  discountLabel: 'Friends & Family Discount -10%',
  discountAmount: 100,
  taxRate: 0,
  taxAmount: 0,
  totalAmount: 900,
  paidAmount: 0,
  notes: null,
  paymentInstructions: null,
  sentAt: '2026-01-02T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  plan: null as SitePlan | null,
  planMonthlyPrice: null as number | null,
  planStartDate: null as string | null,
  subscription: null as {
    status: string
    currentPeriodEnd: string
    cancelAtPeriodEnd: boolean
  } | null,
  lineItems: [
    {
      id: 'li-1',
      description: 'Authentication',
      quantity: 1,
      unitPrice: 1000,
      total: 1000,
      sortOrder: 0,
    },
  ],
}

const mockInvoice = (overrides: Partial<typeof baseInvoice> = {}): void => {
  vi.mocked(useGetInvoice).mockReturnValue({
    data: { getInvoice: { ...baseInvoice, ...overrides } },
    loading: false,
    error: undefined,
    startPolling,
    stopPolling,
  } as never)
}

describe('InvoiceDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    searchParams.delete('payment')
    markViewed.mockResolvedValue({})
    vi.mocked(useMarkInvoiceViewed).mockReturnValue([markViewed] as never)
  })

  it('renders the itemized breakdown with the labeled discount', () => {
    mockInvoice()
    render(<InvoiceDetail id='inv-1' />)

    expect(screen.getByText('Authentication')).toBeInTheDocument()
    expect(
      screen.getByText('Friends & Family Discount -10%')
    ).toBeInTheDocument()
    expect(screen.getByText('-$100.00')).toBeInTheDocument()
    expect(screen.getByText('Casey Client')).toBeInTheDocument()
    expect(screen.getByText('c@x.io')).toBeInTheDocument()
    expect(screen.getByText('Acme Portal')).toBeInTheDocument()
  })

  it('shows the project request details and the site preview', () => {
    mockInvoice()
    render(<InvoiceDetail id='inv-1' />)

    expect(screen.getByText('Web App')).toBeInTheDocument()
    expect(screen.getByText('A client portal')).toBeInTheDocument()
    expect(screen.getByText('2 months')).toBeInTheDocument()
    expect(
      screen
        .getAllByTestId('next-image')
        .some((image) => image.dataset.src === 'https://r2.test/preview')
    ).toBe(true)
  })

  it('shows the client logo, without the caption, until there is a preview', () => {
    mockInvoice({
      projectDetails: { ...baseInvoice.projectDetails, sitePreviewUrl: null },
    })
    render(<InvoiceDetail id='inv-1' />)

    expect(screen.queryByText('Site Preview')).not.toBeInTheDocument()
    expect(
      screen
        .getAllByTestId('next-image')
        .some((image) => image.dataset.src === '/client-logo.png')
    ).toBe(true)
  })

  it('keeps the same image link when a poll signs it again', () => {
    const src = 'https://r2.test/preview?sig='
    mockInvoice({
      projectDetails: { ...baseInvoice.projectDetails, sitePreviewUrl: `${src}1` },
    })
    const { rerender } = render(<InvoiceDetail id='inv-1' />)
    mockInvoice({
      projectDetails: { ...baseInvoice.projectDetails, sitePreviewUrl: `${src}2` },
    })
    rerender(<InvoiceDetail id='inv-1' />)

    const sources = screen
      .getAllByTestId('next-image')
      .map((image) => image.dataset.src)

    expect(sources).toContain(`${src}1`)
    expect(sources).not.toContain(`${src}2`)
  })

  it('prints what has been paid and what is left', () => {
    mockInvoice({ status: InvoiceStatus.PartiallyPaid, paidAmount: 450 })
    render(<InvoiceDetail id='inv-1' />)

    expect(screen.getByText('Paid')).toBeInTheDocument()
    expect(screen.getByText('-$450.00')).toBeInTheDocument()
  })

  it('marks a sent invoice as viewed on first load', () => {
    mockInvoice()
    render(<InvoiceDetail id='inv-1' />)

    expect(markViewed).toHaveBeenCalledWith({ variables: { id: 'inv-1' } })
  })

  it('does not mark an already viewed invoice again', () => {
    mockInvoice({ status: InvoiceStatus.Viewed })
    render(<InvoiceDetail id='inv-1' />)

    expect(markViewed).not.toHaveBeenCalled()
  })

  it('offers deposit and balance payment before anything is paid', () => {
    mockInvoice()
    render(<InvoiceDetail id='inv-1' />)

    expect(
      screen.getByRole('button', { name: /pay deposit \$450\.00/i })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /pay balance \$900\.00/i })
    ).toBeInTheDocument()
  })

  it('offers only the remaining balance after a deposit', () => {
    mockInvoice({ status: InvoiceStatus.PartiallyPaid, paidAmount: 450 })
    render(<InvoiceDetail id='inv-1' />)

    expect(screen.queryByText(/pay deposit/i)).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /pay balance \$450\.00/i })
    ).toBeInTheDocument()
  })

  it('asks for only the first month when the build is waived', () => {
    mockInvoice({
      totalAmount: 0,
      depositAmount: 0,
      plan: SitePlan.Hosted,
      planMonthlyPrice: 20,
    })
    render(<InvoiceDetail id='inv-1' />)

    expect(
      screen.getByRole('button', { name: /pay & start plan \$20\.00/i })
    ).toBeInTheDocument()
  })

  it('lets the client manage a running plan', () => {
    mockInvoice({
      status: InvoiceStatus.Paid,
      paidAmount: 900,
      plan: SitePlan.Hosted,
      planMonthlyPrice: 20,
      subscription: {
        status: 'active',
        currentPeriodEnd: '2027-02-15T12:00:00.000Z',
        cancelAtPeriodEnd: false,
      },
    })
    render(<InvoiceDetail id='inv-1' />)

    expect(screen.getByText(/active\. renews/i)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /manage or cancel plan/i })
    ).toBeInTheDocument()
  })

  it('hides pay buttons when fully paid', () => {
    mockInvoice({ status: InvoiceStatus.Paid, paidAmount: 900 })
    render(<InvoiceDetail id='inv-1' />)

    expect(
      screen.queryByRole('button', { name: /pay/i })
    ).not.toBeInTheDocument()
  })

  it('re-fetches by polling after returning from Stripe', () => {
    searchParams.set('payment', 'success')
    mockInvoice()
    render(<InvoiceDetail id='inv-1' />)

    expect(startPolling).toHaveBeenCalledWith(2000)
    expect(screen.getByText(/payment is being confirmed/i)).toBeInTheDocument()
  })

  it('shows not found when the invoice is missing', () => {
    vi.mocked(useGetInvoice).mockReturnValue({
      data: undefined,
      loading: false,
      error: new Error('NOT_FOUND'),
      startPolling,
      stopPolling,
    } as never)
    render(<InvoiceDetail id='nope' />)

    expect(screen.getByText(/invoice not found/i)).toBeInTheDocument()
  })
})
