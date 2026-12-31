import { auth } from '@clerk/nextjs/server'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { InvoiceStatus, SitePlan } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { expireOpenCheckouts } from '@/libs/openCheckouts'
import { getStripe } from '@/libs/Stripe'
import { invoiceService } from '@/services'
import { findLiveSubscription } from '@/services/SubscriptionService'

import { POST } from './route'

type LineItemParam = { price_data: { unit_amount: number } }

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }))
vi.mock('@/libs/Stripe', () => ({ getStripe: vi.fn() }))
vi.mock('@/libs/openCheckouts', () => ({ expireOpenCheckouts: vi.fn() }))
vi.mock('@/libs/Env', () => ({
  Env: { NEXT_PUBLIC_APP_URL: 'https://example.test' },
}))
vi.mock('@/services', () => ({
  invoiceService: { getInvoiceById: vi.fn() },
}))
vi.mock('@/services/SubscriptionService', () => ({
  findLiveSubscription: vi.fn(),
}))
vi.mock('@/models', () => ({ users: { clerkId: 'clerkId' } }))

const create = vi.fn()

const invoice = {
  id: 'invoice-1',
  projectId: 'project-1',
  clientId: 'user-1',
  status: InvoiceStatus.Sent,
  depositPercent: 25,
  paidAmount: 0,
  taxRate: 0,
  discountType: null,
  discountValue: null,
  totalAmount: 1000,
  lineItems: [
    { description: 'Database', total: 600 },
    { description: 'Auth', total: 400 },
  ],
}

const call = (mode: string | null): Promise<Response> =>
  POST(
    new NextRequest(
      `http://localhost/api/invoices/invoice-1/checkout${mode ? `?mode=${mode}` : ''}`,
      { method: 'POST' }
    ),
    { params: Promise.resolve({ id: 'invoice-1' }) }
  )

const sessionParams = (): {
  line_items: (LineItemParam & { price_data: { product_data: { name: string } } })[]
} => create.mock.calls[0]?.[0]

const lineItems = (): LineItemParam[] => sessionParams().line_items

const chargedCents = (): number =>
  lineItems().reduce((total, item) => total + item.price_data.unit_amount, 0)

describe('POST /api/invoices/[id]/checkout', () => {
  beforeEach(() => {
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-1' } as never)
    vi.mocked(db.query.users.findFirst).mockResolvedValue({
      id: 'user-1',
      email: 'client@example.com',
    } as never)
    vi.mocked(invoiceService.getInvoiceById).mockResolvedValue(invoice as never)
    vi.mocked(getStripe).mockReturnValue({
      checkout: { sessions: { create } },
    } as never)
    create.mockResolvedValue({ url: 'https://checkout.stripe.test/s1' })
  })

  it('requires authentication', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)

    expect((await call('deposit')).status).toBe(401)
  })

  it('rejects an invalid mode', async () => {
    expect((await call('full')).status).toBe(400)
    expect((await call(null)).status).toBe(400)
  })

  it('hides invoices owned by another client', async () => {
    vi.mocked(invoiceService.getInvoiceById).mockResolvedValue({
      ...invoice,
      clientId: 'someone-else',
    } as never)

    expect((await call('deposit')).status).toBe(404)
    expect(create).not.toHaveBeenCalled()
  })

  it.each([InvoiceStatus.Draft, InvoiceStatus.Paid, InvoiceStatus.Cancelled])(
    'refuses to charge a %s invoice',
    async (status) => {
      vi.mocked(invoiceService.getInvoiceById).mockResolvedValue({
        ...invoice,
        status,
      } as never)

      expect((await call('balance')).status).toBe(400)
      expect(create).not.toHaveBeenCalled()
    }
  )

  it('creates a deposit session for the deposit amount', async () => {
    const response = await call('deposit')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      url: 'https://checkout.stripe.test/s1',
    })
    expect(chargedCents()).toBe(25000)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'payment',
        metadata: {
          invoiceId: 'invoice-1',
          projectId: 'project-1',
          mode: 'deposit',
        },
      })
    )
  })

  it('creates a balance session for the unpaid remainder, itemized', async () => {
    vi.mocked(invoiceService.getInvoiceById).mockResolvedValue({
      ...invoice,
      status: InvoiceStatus.PartiallyPaid,
      paidAmount: 250,
    } as never)

    const response = await call('balance')

    expect(response.status).toBe(200)
    expect(chargedCents()).toBe(75000)
    expect(lineItems()).toHaveLength(2)
  })

  it('charges the full total as natural line items when nothing is paid', async () => {
    await call('balance')

    expect(chargedCents()).toBe(100000)
    expect(sessionParams().line_items[0]?.price_data.product_data.name).toBe(
      'Database'
    )
  })

  it('refuses a second deposit', async () => {
    vi.mocked(invoiceService.getInvoiceById).mockResolvedValue({
      ...invoice,
      status: InvoiceStatus.PartiallyPaid,
      paidAmount: 250,
    } as never)

    expect((await call('deposit')).status).toBe(400)
  })

  it('refuses a deposit when the invoice has no deposit percent', async () => {
    vi.mocked(invoiceService.getInvoiceById).mockResolvedValue({
      ...invoice,
      depositPercent: null,
    } as never)

    expect((await call('deposit')).status).toBe(400)
  })

  describe('with a monthly plan', () => {
    const DAY_MS = 24 * 60 * 60 * 1000
    const mockPlanInvoice = (overrides: Record<string, unknown> = {}): void => {
      vi.mocked(invoiceService.getInvoiceById).mockResolvedValue({
        ...invoice,
        plan: SitePlan.Hosted,
        planMonthlyPrice: 20,
        planStartDate: null,
        ...overrides,
      } as never)
    }

    beforeEach(() => {
      create.mockClear()
      vi.mocked(findLiveSubscription).mockResolvedValue(undefined)
      mockPlanInvoice()
    })

    it('charges the balance once and the plan every month in one checkout', async () => {
      await call('balance')

      const params = create.mock.calls[0]?.[0]

      expect(params.mode).toBe('subscription')
      expect(params.line_items).toHaveLength(3)
      expect(params.line_items[0].price_data.recurring).toBeUndefined()
      expect(params.line_items[2].price_data).toMatchObject({
        unit_amount: 2000,
        recurring: { interval: 'month' },
      })
      expect(params.metadata.invoiceAmountCents).toBe('100000')
      expect(params.payment_intent_data).toBeUndefined()
      expect(params.subscription_data).toEqual({
        metadata: {
          invoiceId: 'invoice-1',
          projectId: 'project-1',
          clientId: 'user-1',
          plan: 'hosted',
        },
      })
    })

    it('charges only the plan when the build is waived', async () => {
      mockPlanInvoice({ totalAmount: 0, depositPercent: null })

      expect((await call('balance')).status).toBe(200)
      expect(chargedCents()).toBe(2000)
      expect(create.mock.calls[0]?.[0].metadata.invoiceAmountCents).toBe('0')
    })

    it('keeps the plan out of the deposit', async () => {
      await call('deposit')

      expect(create.mock.calls[0]?.[0].mode).toBe('payment')
      expect(chargedCents()).toBe(25000)
    })

    it('delays the first month until a future start date', async () => {
      const start = new Date(Date.now() + 10 * DAY_MS)
      mockPlanInvoice({ planStartDate: start })

      await call('balance')

      expect(create.mock.calls[0]?.[0].subscription_data.trial_end).toBe(
        // Noon UTC, so the charge lands on the chosen day in US timezones
        Math.floor(start.setUTCHours(12, 0, 0, 0) / 1000)
      )
    })

    it('starts right away when the start date is too close for Stripe', async () => {
      mockPlanInvoice({ planStartDate: new Date(Date.now() + DAY_MS) })

      await call('balance')

      expect(
        create.mock.calls[0]?.[0].subscription_data.trial_end
      ).toBeUndefined()
    })

    it('charges only the build when the project already has a plan', async () => {
      vi.mocked(findLiveSubscription).mockResolvedValue({ id: 's1' } as never)

      expect((await call('balance')).status).toBe(200)
      expect(create.mock.calls[0]?.[0].mode).toBe('payment')
      expect(chargedCents()).toBe(100000)
    })

    it('collapses the build into one line past the Stripe item limit', async () => {
      mockPlanInvoice({
        totalAmount: 2100,
        lineItems: Array.from({ length: 21 }, (_, index) => ({
          description: `Item ${index}`,
          total: 100,
        })),
      })

      await call('balance')

      expect(lineItems()).toHaveLength(2)
      expect(chargedCents()).toBe(210000 + 2000)
    })

    it('closes older checkouts that could pay or start the plan twice', async () => {
      await call('balance')

      const matches = vi.mocked(expireOpenCheckouts).mock.calls[0]?.[0]
      const isClosed = (session: Record<string, unknown>): unknown =>
        matches?.(session as never)

      expect(isClosed({ metadata: { invoiceId: 'invoice-1' } })).toBe(true)
      expect(
        isClosed({
          mode: 'subscription',
          metadata: { invoiceId: 'other', projectId: 'project-1' },
        })
      ).toBe(true)
      expect(
        isClosed({
          mode: 'payment',
          metadata: { invoiceId: 'other', projectId: 'project-1' },
        })
      ).toBe(false)
    })

    it('refuses a second plan when there is nothing else to pay', async () => {
      mockPlanInvoice({ totalAmount: 0, depositPercent: null })
      vi.mocked(findLiveSubscription).mockResolvedValue({ id: 's1' } as never)

      expect((await call('balance')).status).toBe(400)
      expect(create).not.toHaveBeenCalled()
    })
  })

  it('returns 500 when Stripe is not configured', async () => {
    vi.mocked(getStripe).mockImplementation(() => {
      throw new Error('STRIPE_SECRET_KEY is not configured')
    })

    expect((await call('deposit')).status).toBe(500)
  })
})
