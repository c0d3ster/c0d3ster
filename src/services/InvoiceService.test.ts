import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sendInvoiceEmail } from '@/emails'
import {
  DiscountType,
  InvoiceStatus,
  ProjectFeature,
  ProjectType,
  SitePlan,
} from '@/graphql/schema'
import { db } from '@/libs/DB'
import { featurePricing } from '@/libs/featurePricing'
import { expireOpenCheckouts } from '@/libs/openCheckouts'

import {
  calculateDepositAmount,
  calculateInvoiceTotals,
  deriveInvoiceAmounts,
  InvoiceService,
} from './InvoiceService'

vi.mock('@/emails', () => ({ sendInvoiceEmail: vi.fn() }))
vi.mock('@/libs/openCheckouts', () => ({ expireOpenCheckouts: vi.fn() }))

describe('calculateInvoiceTotals', () => {
  const lineItems = [
    { quantity: 1, unitPrice: 500 },
    { quantity: 2, unitPrice: 250.25 },
  ]

  it('sums line items with no discount line when discount is omitted', () => {
    const totals = calculateInvoiceTotals({ lineItems, taxRate: 0 })

    expect(totals.lineTotals).toEqual([500, 500.5])
    expect(totals.subtotal).toBe(1000.5)
    expect(totals.discountAmount).toBeNull()
    expect(totals.taxAmount).toBe(0)
    expect(totals.totalAmount).toBe(1000.5)
  })

  it('applies a percentage discount before tax', () => {
    const totals = calculateInvoiceTotals({
      lineItems: [{ quantity: 1, unitPrice: 1000 }],
      discountType: DiscountType.Percentage,
      discountValue: 10,
      taxRate: 0.08,
    })

    expect(totals.discountAmount).toBe(100)
    expect(totals.taxAmount).toBe(72)
    expect(totals.totalAmount).toBe(972)
  })

  it('applies a flat discount and caps it at the subtotal', () => {
    const base = { lineItems: [{ quantity: 1, unitPrice: 100 }], taxRate: 0 }

    expect(
      calculateInvoiceTotals({
        ...base,
        discountType: DiscountType.Flat,
        discountValue: 30,
      }).totalAmount
    ).toBe(70)
    expect(
      calculateInvoiceTotals({
        ...base,
        discountType: DiscountType.Flat,
        discountValue: 500,
      }).totalAmount
    ).toBe(0)
  })

  it('rejects invalid discount and tax input', () => {
    const base = { lineItems, taxRate: 0 }

    expect(() =>
      calculateInvoiceTotals({ ...base, discountType: DiscountType.Flat })
    ).toThrow('discountValue is required')
    expect(() =>
      calculateInvoiceTotals({
        ...base,
        discountType: DiscountType.Percentage,
        discountValue: 101,
      })
    ).toThrow('cannot exceed 100')
    expect(() => calculateInvoiceTotals({ ...base, taxRate: 8 })).toThrow(
      'taxRate'
    )
  })

  it('computes the deposit from the post-discount total', () => {
    expect(calculateDepositAmount(972, 50)).toBe(486)
    expect(calculateDepositAmount(972, null)).toBe(0)
  })
})

describe('deriveInvoiceAmounts', () => {
  it('derives subtotal, discount and tax from line items and stored inputs', () => {
    const invoice = {
      discountType: DiscountType.Percentage,
      discountValue: 10,
      taxRate: 0.08,
      lineItems: [{ total: 400 }, { total: 600.5 }],
    }

    expect(deriveInvoiceAmounts(invoice)).toEqual({
      subtotal: 1000.5,
      discountAmount: 100.05,
      taxAmount: 72.04,
    })
  })

  it('matches calculateInvoiceTotals for the same inputs', () => {
    const input = {
      discountType: DiscountType.Flat,
      discountValue: 25,
      taxRate: 0.0825,
    }
    const totals = calculateInvoiceTotals({
      lineItems: [{ quantity: 3, unitPrice: 33.33 }],
      ...input,
    })
    const derived = deriveInvoiceAmounts({
      ...input,
      lineItems: totals.lineTotals.map((total) => ({ total })),
    })

    expect(derived).toEqual({
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
    })
  })

  it('has no discount when none is stored', () => {
    const invoice = {
      discountType: null,
      discountValue: null,
      taxRate: 0,
      lineItems: [{ total: 50 }],
    }

    expect(deriveInvoiceAmounts(invoice).discountAmount).toBeNull()
  })
})

describe('InvoiceService', () => {
  const generatePresignedDownloadUrl = vi.fn()
  const service = new InvoiceService({ generatePresignedDownloadUrl })
  const mockProject = {
    id: 'project-1',
    clientId: 'client-1',
    projectName: 'Acme',
    projectType: ProjectType.Website,
    requestId: 'request-1',
    overview: 'A new site',
    features: [ProjectFeature.Database, ProjectFeature.Auth],
  }
  const draftInvoice = {
    id: 'invoice-1',
    projectId: 'project-1',
    clientId: 'client-1',
    invoiceNumber: 'INV-2026-001',
    status: InvoiceStatus.Draft,
    depositPercent: null,
    depositDueDate: null,
    balanceDueDate: null,
    discountType: null,
    discountValue: null,
    discountLabel: null,
    taxRate: 0,
    totalAmount: 100,
    paidAmount: 0,
    notes: null,
    paymentInstructions: null,
  }
  const lineItem = {
    id: 'li-1',
    invoiceId: 'invoice-1',
    feature: null,
    description: 'Custom',
    quantity: 1,
    unitPrice: 100,
    total: 100,
    sortOrder: 0,
  }

  const insertedValues = vi.fn()
  const tx = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(db.transaction).mockImplementation(async (cb) => cb(tx as never))
    tx.select.mockReturnValue({
      from: () => ({ where: async () => [{ count: 2 }] }),
    })
    tx.insert.mockImplementation(() => ({
      values: (values: unknown) => {
        insertedValues(values)
        return { returning: async () => [{ id: 'invoice-1' }] }
      },
    }))
    vi.mocked(db.query.projects.findFirst).mockResolvedValue(
      mockProject as never
    )
    vi.mocked(db.query.invoices.findFirst).mockResolvedValue(
      draftInvoice as never
    )
    vi.mocked(db.query.invoiceLineItems.findMany).mockResolvedValue([
      lineItem,
    ] as never)
  })

  describe('createInvoice', () => {
    it('auto-populates line items from project features with computed numbers', async () => {
      await service.createInvoice({ projectId: 'project-1' })

      const [invoiceValues, itemValues] = insertedValues.mock.calls.map(
        ([values]) => values
      )
      const year = new Date().getFullYear()
      const databasePrice = featurePricing[ProjectFeature.Database].defaultPrice
      const authPrice = featurePricing[ProjectFeature.Auth].defaultPrice

      expect(invoiceValues.invoiceNumber).toBe(`INV-${year}-003`)
      expect(invoiceValues.clientId).toBe('client-1')
      expect(itemValues).toHaveLength(2)
      expect(itemValues[0].feature).toBe(ProjectFeature.Database)
      expect(itemValues[0].unitPrice).toBe(databasePrice)
      expect(invoiceValues.totalAmount).toBe(databasePrice + authPrice)
    })

    it('uses explicit line items as-is', async () => {
      await service.createInvoice({
        projectId: 'project-1',
        lineItems: [{ description: 'Custom work', unitPrice: 40, quantity: 3 }],
      })

      const [invoiceValues, itemValues] = insertedValues.mock.calls.map(
        ([values]) => values
      )

      expect(itemValues).toHaveLength(1)
      expect(itemValues[0].feature).toBeNull()
      expect(itemValues[0].total).toBe(120)
      expect(invoiceValues.totalAmount).toBe(120)
    })

    it('uses the standard plan price unless one is given, outside the total', async () => {
      const lineItems = [{ description: 'Build', unitPrice: 600 }]
      await service.createInvoice({
        projectId: 'project-1',
        lineItems,
        plan: SitePlan.Hosted,
      })
      await service.createInvoice({
        projectId: 'project-1',
        lineItems,
        plan: SitePlan.Hosted,
        planMonthlyPrice: 15,
      })

      expect(insertedValues.mock.calls[0]?.[0]).toMatchObject({
        plan: SitePlan.Hosted,
        planMonthlyPrice: 20,
        totalAmount: 600,
      })
      expect(insertedValues.mock.calls[2]?.[0].planMonthlyPrice).toBe(15)
    })

    it('rejects a plan that could never start or would double bill', async () => {
      const input = { projectId: 'project-1', plan: SitePlan.Hosted }

      await expect(
        service.createInvoice({ ...input, depositPercent: 100 })
      ).rejects.toThrow('100% deposit')

      vi.mocked(db.query.projectSubscriptions.findFirst).mockResolvedValueOnce({
        id: 'sub-row',
      } as never)

      await expect(service.createInvoice(input)).rejects.toThrow(
        'already has an active monthly plan'
      )
    })

    it('never bills maintenance as a one-time item', async () => {
      vi.mocked(db.query.projects.findFirst).mockResolvedValue({
        ...mockProject,
        features: [ProjectFeature.MaintenanceRetainer, ProjectFeature.Auth],
      } as never)

      expect(await service.getSuggestedLineItems('project-1')).toHaveLength(1)
    })

    it('throws NOT_FOUND for an unknown project', async () => {
      vi.mocked(db.query.projects.findFirst).mockResolvedValue(undefined)

      await expect(
        service.createInvoice({ projectId: 'nope' })
      ).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } })
    })

    it('maps a unique violation to CONFLICT', async () => {
      vi.mocked(db.transaction).mockRejectedValue({ cause: { code: '23505' } })

      await expect(
        service.createInvoice({ projectId: 'project-1' })
      ).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } })
    })
  })

  describe('updateInvoice', () => {
    it('rejects edits to non-editable invoices', async () => {
      vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
        ...draftInvoice,
        status: InvoiceStatus.Paid,
      } as never)

      await expect(
        service.updateInvoice('invoice-1', { notes: 'x' })
      ).rejects.toMatchObject({ extensions: { code: 'INVALID_STATUS' } })
    })

    it('recomputes totals from existing line items when a discount is added', async () => {
      const setValues = vi.fn()
      tx.update.mockReturnValue({
        set: (values: unknown) => {
          setValues(values)
          return { where: async () => undefined }
        },
      })

      await service.updateInvoice('invoice-1', {
        discountType: DiscountType.Percentage,
        discountValue: 10,
        discountLabel: 'Friends & Family',
        taxRate: 0.1,
      })

      expect(setValues).toHaveBeenCalledWith(
        expect.objectContaining({
          totalAmount: 99,
          discountLabel: 'Friends & Family',
        })
      )
    })
  })

  describe('updateInvoice plan', () => {
    it('reprices on a plan switch and clears everything on null', async () => {
      const setValues = vi.fn()
      tx.update.mockReturnValue({
        set: (values: unknown) => {
          setValues(values)
          return { where: async () => undefined }
        },
      })
      vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
        ...draftInvoice,
        plan: SitePlan.Hosted,
        planMonthlyPrice: 15,
        planStartDate: null,
      } as never)

      await service.updateInvoice('invoice-1', { notes: 'x' })
      await service.updateInvoice('invoice-1', { plan: SitePlan.Managed })
      await service.updateInvoice('invoice-1', { plan: null })

      expect(setValues.mock.calls.map(([v]) => v.planMonthlyPrice)).toEqual([
        15,
        50,
        null,
      ])
    })
  })

  describe('getSuggestedPlan', () => {
    it('defaults to Hosted, and to none once a plan is live or pending', async () => {
      vi.mocked(db.query.invoices.findFirst).mockResolvedValueOnce(undefined)

      expect(await service.getSuggestedPlan('project-1')).toBe(SitePlan.Hosted)
      // The default mock returns an invoice, i.e. one with a plan is pending
      expect(await service.getSuggestedPlan('project-1')).toBeNull()

      vi.mocked(db.query.projectSubscriptions.findFirst).mockResolvedValueOnce({
        id: 'sub-row',
      } as never)

      expect(await service.getSuggestedPlan('project-1')).toBeNull()
    })
  })

  describe('markViewed', () => {
    const set = vi.fn()

    beforeEach(() => {
      set.mockReset().mockReturnValue({ where: async () => undefined })
      vi.mocked(db.update).mockReturnValue({ set } as never)
    })

    it('moves a sent invoice to viewed and stamps viewedAt', async () => {
      vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
        ...draftInvoice,
        status: InvoiceStatus.Sent,
      } as never)

      await service.markViewed('invoice-1')

      expect(set).toHaveBeenCalledWith({
        status: InvoiceStatus.Viewed,
        viewedAt: expect.any(Date),
      })
    })

    it.each([InvoiceStatus.Viewed, InvoiceStatus.Paid, InvoiceStatus.Draft])(
      'leaves a %s invoice untouched',
      async (status) => {
        vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
          ...draftInvoice,
          status,
        } as never)

        await service.markViewed('invoice-1')

        expect(set).not.toHaveBeenCalled()
      }
    )
  })

  describe('cancelInvoice', () => {
    const set = vi.fn()

    beforeEach(() => {
      set.mockReset().mockReturnValue({ where: async () => undefined })
      vi.mocked(db.update).mockReturnValue({ set } as never)
    })

    it('cancels a draft invoice', async () => {
      await service.cancelInvoice('invoice-1')

      expect(set).toHaveBeenCalledWith({ status: InvoiceStatus.Cancelled })
      expect(expireOpenCheckouts).not.toHaveBeenCalled()
    })

    it('closes open checkouts, and still cancels when Stripe is down', async () => {
      vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
        ...draftInvoice,
        status: InvoiceStatus.Viewed,
      } as never)
      vi.mocked(expireOpenCheckouts).mockRejectedValueOnce(new Error('down'))

      await service.cancelInvoice('invoice-1')

      expect(expireOpenCheckouts).toHaveBeenCalledOnce()
      expect(set).toHaveBeenCalledWith({ status: InvoiceStatus.Cancelled })
    })

    it.each([InvoiceStatus.Paid, InvoiceStatus.Cancelled])(
      'rejects cancelling a %s invoice',
      async (status) => {
        vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
          ...draftInvoice,
          status,
        } as never)

        await expect(service.cancelInvoice('invoice-1')).rejects.toMatchObject({
          extensions: { code: 'INVALID_STATUS' },
        })
        expect(set).not.toHaveBeenCalled()
      }
    )
  })

  describe('getAllInvoices', () => {
    const past = new Date('2020-01-01')
    const invoices = [
      { ...draftInvoice, id: 'a', status: InvoiceStatus.Draft },
      {
        ...draftInvoice,
        id: 'b',
        status: InvoiceStatus.Sent,
        balanceDueDate: past,
      },
      {
        ...draftInvoice,
        id: 'c',
        status: InvoiceStatus.Viewed,
        balanceDueDate: past,
      },
      {
        ...draftInvoice,
        id: 'd',
        status: InvoiceStatus.Paid,
        balanceDueDate: past,
      },
    ]

    beforeEach(() => {
      vi.mocked(db.query.invoices.findMany).mockResolvedValue(invoices as never)
      vi.mocked(db.query.invoiceLineItems.findMany).mockResolvedValue([])
    })

    it('returns everything without a status filter', async () => {
      expect(await service.getAllInvoices()).toHaveLength(4)
    })

    it('filters by stored status', async () => {
      const result = await service.getAllInvoices(InvoiceStatus.Draft)

      expect(result.map(({ id }) => id)).toEqual(['a'])
    })

    it('treats open invoices past their balance due date as overdue', async () => {
      const result = await service.getAllInvoices(undefined, true)

      expect(result.map(({ id }) => id)).toEqual(['b', 'c'])
    })
  })

  describe('getDashboardSummary', () => {
    it('sums outstanding, counts overdue, and totals this month paid', async () => {
      const past = new Date('2020-01-01')
      vi.mocked(db.query.invoices.findMany).mockResolvedValue([
        { ...draftInvoice, status: InvoiceStatus.Draft },
        { ...draftInvoice, status: InvoiceStatus.Sent, totalAmount: 100 },
        {
          ...draftInvoice,
          status: InvoiceStatus.PartiallyPaid,
          totalAmount: 200,
          paidAmount: 50,
          balanceDueDate: past,
        },
        {
          ...draftInvoice,
          status: InvoiceStatus.Viewed,
          totalAmount: 300,
          balanceDueDate: past,
        },
        { ...draftInvoice, status: InvoiceStatus.Cancelled, totalAmount: 999 },
        {
          ...draftInvoice,
          status: InvoiceStatus.Paid,
          totalAmount: 400,
          paidAmount: 400,
          paidAt: new Date(),
        },
        {
          ...draftInvoice,
          status: InvoiceStatus.Paid,
          totalAmount: 500,
          paidAmount: 500,
          paidAt: past,
        },
      ] as never)

      expect(await service.getDashboardSummary()).toEqual({
        outstandingAmount: 550,
        outstandingCount: 3,
        overdueCount: 2,
        paidThisMonthAmount: 400,
      })
    })
  })

  describe('getSuggestedLineItems', () => {
    it('returns priced line items for the project features', async () => {
      const items = await service.getSuggestedLineItems('project-1')

      expect(items.map(({ feature }) => feature)).toEqual([
        ProjectFeature.Database,
        ProjectFeature.Auth,
      ])
      expect(items[0]?.unitPrice).toBe(
        featurePricing[ProjectFeature.Database].defaultPrice
      )
    })

    it('throws NOT_FOUND for an unknown project', async () => {
      vi.mocked(db.query.projects.findFirst).mockResolvedValue(undefined)

      await expect(service.getSuggestedLineItems('nope')).rejects.toMatchObject(
        { extensions: { code: 'NOT_FOUND' } }
      )
    })
  })

  describe('getInvoiceParties', () => {
    it('returns the project title, client full name and email', async () => {
      vi.mocked(db.query.users.findFirst).mockResolvedValue({
        id: 'client-1',
        email: 'client@example.com',
        firstName: 'Casey',
        lastName: 'Client',
      } as never)
      vi.mocked(db.query.projects.findFirst).mockResolvedValue({
        id: 'project-1',
        projectName: 'acme-portal',
        title: 'Acme Portal',
      } as never)

      await expect(
        service.getInvoiceParties({
          projectId: 'project-1',
          clientId: 'client-1',
        })
      ).resolves.toEqual({
        projectName: 'Acme Portal',
        clientName: 'Casey Client',
        clientEmail: 'client@example.com',
      })
    })

    it('falls back to the project name and client email when titles and names are missing', async () => {
      vi.mocked(db.query.users.findFirst).mockResolvedValue({
        id: 'client-1',
        email: 'client@example.com',
        firstName: null,
        lastName: null,
      } as never)
      vi.mocked(db.query.projects.findFirst).mockResolvedValue({
        id: 'project-1',
        projectName: 'acme-portal',
        title: null,
      } as never)

      await expect(
        service.getInvoiceParties({
          projectId: 'project-1',
          clientId: 'client-1',
        })
      ).resolves.toMatchObject({
        projectName: 'acme-portal',
        clientName: 'client@example.com',
      })
    })

    it('throws NOT_FOUND when the client or project is gone', async () => {
      vi.mocked(db.query.users.findFirst).mockResolvedValue(undefined)
      vi.mocked(db.query.projects.findFirst).mockResolvedValue(undefined)

      await expect(
        service.getInvoiceParties({
          projectId: 'project-1',
          clientId: 'client-1',
        })
      ).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } })
    })
  })

  describe('getProjectDetails', () => {
    beforeEach(() => {
      vi.mocked(db.query.projectRequests.findFirst).mockResolvedValue({
        timeline: '2 weeks',
      } as never)
    })

    it('returns the request details and a link to the site preview', async () => {
      vi.mocked(db.query.files.findFirst).mockResolvedValue({
        filePath: 'projects/project-1/preview.png',
      } as never)
      generatePresignedDownloadUrl.mockResolvedValue('https://r2.test/preview')

      await expect(service.getProjectDetails('project-1')).resolves.toEqual({
        projectType: ProjectType.Website,
        overview: 'A new site',
        timeline: '2 weeks',
        sitePreviewUrl: 'https://r2.test/preview',
      })
    })

    it('still works when storage is down', async () => {
      vi.mocked(db.query.files.findFirst).mockResolvedValue({
        filePath: 'projects/project-1/preview.png',
      } as never)
      generatePresignedDownloadUrl.mockRejectedValue(new Error('r2 down'))

      await expect(
        service.getProjectDetails('project-1')
      ).resolves.toMatchObject({ sitePreviewUrl: undefined })
    })
  })

  describe('sendInvoice', () => {
    it('refuses to send a cancelled invoice', async () => {
      vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
        ...draftInvoice,
        status: InvoiceStatus.Cancelled,
      } as never)

      await expect(service.sendInvoice('invoice-1')).rejects.toMatchObject({
        extensions: { code: 'INVALID_STATUS' },
      })
    })

    const set = vi.fn()

    beforeEach(() => {
      set.mockReset().mockReturnValue({ where: async () => undefined })
      vi.mocked(db.update).mockReturnValue({ set } as never)
      vi.mocked(db.query.users.findFirst).mockResolvedValue({
        id: 'client-1',
        email: 'client@example.com',
        firstName: 'Casey',
      } as never)
      vi.mocked(sendInvoiceEmail).mockResolvedValue({ success: true })
    })

    it('refuses to send a plan the project already has', async () => {
      vi.mocked(db.query.invoices.findFirst).mockResolvedValue({
        ...draftInvoice,
        plan: SitePlan.Hosted,
        planMonthlyPrice: 20,
      } as never)
      vi.mocked(db.query.projectSubscriptions.findFirst).mockResolvedValueOnce({
        id: 's1',
      } as never)

      await expect(service.sendInvoice('invoice-1')).rejects.toThrow(
        'already has an active monthly plan'
      )
      expect(sendInvoiceEmail).not.toHaveBeenCalled()
    })

    it('sets status to sent and emails the client with line items and invoice link', async () => {
      await service.sendInvoice('invoice-1')

      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ status: InvoiceStatus.Sent })
      )
      expect(sendInvoiceEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'client@example.com',
          clientName: 'Casey',
          lineItems: [lineItem],
          subtotal: 100,
          discountAmount: null,
          taxAmount: 0,
          totalAmount: 100,
          invoiceUrl: expect.stringMatching(/\/invoices\/invoice-1$/),
        })
      )
    })

    it('reverts the status and surfaces an error when the email fails', async () => {
      vi.mocked(sendInvoiceEmail).mockRejectedValue(new Error('resend down'))

      await expect(service.sendInvoice('invoice-1')).rejects.toMatchObject({
        extensions: { code: 'INVOICE_EMAIL_ERROR' },
      })
      expect(set).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: InvoiceStatus.Draft })
      )
    })
  })

  describe('recordPayment', () => {
    const update = vi.fn()
    const sentInvoice = {
      ...draftInvoice,
      status: InvoiceStatus.Sent,
      totalAmount: 1000,
      paidAmount: 0,
      stripeCheckoutSessionId: null,
    }

    // Drops queued once-values a test left unconsumed (e.g. the replay case)
    beforeEach(() => {
      tx.select.mockReset()
      tx.update.mockReset()
    })

    const mockLockedInvoice = (
      invoice: unknown,
      projectTotal = '250'
    ): void => {
      tx.select
        .mockReturnValueOnce({
          from: () => ({
            where: () => ({ for: async () => [invoice] }),
          }),
        })
        .mockReturnValueOnce({
          from: () => ({ where: async () => [{ total: projectTotal }] }),
        })
      update.mockReturnValue({ where: async () => undefined })
      tx.update.mockReturnValue({ set: update })
    }

    const pay = (amount: number, checkoutSessionId = 'cs_1') =>
      service.recordPayment({
        invoiceId: 'invoice-1',
        amount,
        checkoutSessionId,
      })

    it('marks the invoice partially paid and syncs project.paidAmount', async () => {
      mockLockedInvoice(sentInvoice)

      const result = await pay(250)

      expect(result).toEqual({
        recorded: true,
        status: InvoiceStatus.PartiallyPaid,
      })
      expect(update).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          paidAmount: 250,
          status: InvoiceStatus.PartiallyPaid,
          stripeCheckoutSessionId: 'cs_1',
        })
      )
      expect(update).toHaveBeenNthCalledWith(2, { paidAmount: 250 })
    })

    it('marks the invoice paid once the total is covered', async () => {
      mockLockedInvoice(
        {
          ...sentInvoice,
          status: InvoiceStatus.PartiallyPaid,
          paidAmount: 250,
        },
        '1000'
      )

      const result = await pay(750, 'cs_2')

      expect(result.status).toBe(InvoiceStatus.Paid)
      expect(update).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          paidAmount: 1000,
          status: InvoiceStatus.Paid,
          paidAt: expect.any(Date),
        })
      )
      expect(update).toHaveBeenNthCalledWith(2, { paidAmount: 1000 })
    })

    it('ignores a replayed checkout session', async () => {
      mockLockedInvoice({ ...sentInvoice, stripeCheckoutSessionId: 'cs_1' })

      const result = await pay(250)

      expect(result.recorded).toBe(false)
      expect(tx.update).not.toHaveBeenCalled()
    })

    it('rejects payment on a cancelled invoice', async () => {
      mockLockedInvoice({ ...sentInvoice, status: InvoiceStatus.Cancelled })

      await expect(pay(250)).rejects.toMatchObject({
        extensions: { code: 'INVALID_STATUS' },
      })
    })

    it('throws NOT_FOUND for an unknown invoice', async () => {
      tx.select.mockReturnValueOnce({
        from: () => ({ where: () => ({ for: async () => [] }) }),
      })

      await expect(pay(250)).rejects.toMatchObject({
        extensions: { code: 'NOT_FOUND' },
      })
    })
  })
})
