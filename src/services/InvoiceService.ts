import { and, asc, desc, eq, inArray, isNotNull, like, sql } from 'drizzle-orm'
import { GraphQLError } from 'graphql'

import type {
  CreateInvoiceInput,
  InvoiceLineItemInput,
  InvoiceProjectDetails,
  UpdateInvoiceInput,
} from '@/graphql/schema'
import type { InvoiceLineItemRecord, InvoiceRecord } from '@/models'

import { sendInvoiceEmail } from '@/emails'
import {
  DiscountType,
  FilePlacement,
  InvoiceStatus,
  ProjectFeature,
  SitePlan,
} from '@/graphql/schema'
import { db } from '@/libs/DB'
import { featurePricing } from '@/libs/featurePricing'
import { logger } from '@/libs/Logger'
import { expireOpenCheckouts } from '@/libs/openCheckouts'
import { getSitePlan, isPlanStartTooFar } from '@/libs/sitePlans'
import { schemas } from '@/models'
import { getBaseUrl } from '@/utils/Env'

import type { FileService } from './FileService'

import { findLiveSubscription } from './SubscriptionService'

export type InvoiceParties = {
  projectName: string
  clientName: string
  clientEmail: string
}

export type InvoiceDetail = InvoiceRecord & {
  lineItems: InvoiceLineItemRecord[]
}

type RecordPaymentInput = {
  invoiceId: string
  amount: number
  checkoutSessionId: string
}

type RecordPaymentResult = { recorded: boolean; status: InvoiceStatus }

type TotalsInput = {
  lineItems: { quantity: number; unitPrice: number }[]
  discountType?: DiscountType | null
  discountValue?: number | null
  taxRate: number
}

type InvoiceTotals = {
  lineTotals: number[]
  subtotal: number
  discountAmount: number | null
  taxAmount: number
  totalAmount: number
}

type NormalizedLineItem = {
  feature: ProjectFeature | null
  description: string
  quantity: number
  unitPrice: number
}

// Statuses an admin can still edit
const EDITABLE_STATUSES: InvoiceStatus[] = [
  InvoiceStatus.Draft,
  InvoiceStatus.Sent,
]

const STATUS_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  [InvoiceStatus.Draft]: [InvoiceStatus.Sent, InvoiceStatus.Cancelled],
  [InvoiceStatus.Sent]: [
    InvoiceStatus.Viewed,
    InvoiceStatus.PartiallyPaid,
    InvoiceStatus.Paid,
    InvoiceStatus.Cancelled,
  ],
  [InvoiceStatus.Viewed]: [
    InvoiceStatus.PartiallyPaid,
    InvoiceStatus.Paid,
    InvoiceStatus.Cancelled,
  ],
  [InvoiceStatus.PartiallyPaid]: [
    InvoiceStatus.Paid,
    InvoiceStatus.Cancelled,
  ],
  [InvoiceStatus.Paid]: [],
  [InvoiceStatus.Cancelled]: [],
}

const PG_UNIQUE_VIOLATION = '23505'

const round2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100

const badInput = (message: string): GraphQLError =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

const isUniqueViolation = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false
  if ('code' in error && error.code === PG_UNIQUE_VIOLATION) return true
  return 'cause' in error && isUniqueViolation(error.cause)
}

type DerivableInvoice = Pick<
  InvoiceRecord,
  'discountType' | 'discountValue' | 'taxRate'
> & { lineItems: Pick<InvoiceLineItemRecord, 'total'>[] }

type DerivedAmounts = {
  discountAmount: number | null
  taxAmount: number
  totalAmount: number
}

/**
 * Discount -> tax (on the post-discount amount) -> total for a given subtotal.
 * discountAmount is null when no discount applies.
 */
const applyDiscountAndTax = (
  subtotal: number,
  {
    discountType,
    discountValue,
    taxRate,
  }: Omit<TotalsInput, 'lineItems'>
): DerivedAmounts => {
  if (taxRate < 0 || taxRate > 1) {
    throw badInput('taxRate must be a decimal between 0 and 1')
  }

  let discountAmount: number | null = null
  if (discountType) {
    if (discountValue === null || discountValue === undefined) {
      throw badInput('discountValue is required when discountType is set')
    }
    if (discountValue < 0) {
      throw badInput('discountValue cannot be negative')
    }
    if (discountType === DiscountType.Percentage) {
      if (discountValue > 100) {
        throw badInput('Percentage discount cannot exceed 100')
      }
      discountAmount = round2((subtotal * discountValue) / 100)
    } else {
      // A flat discount can never push the invoice below zero
      discountAmount = round2(Math.min(discountValue, subtotal))
    }
  }

  const discounted = round2(subtotal - (discountAmount ?? 0))
  const taxAmount = round2(discounted * taxRate)

  return {
    discountAmount,
    taxAmount,
    totalAmount: round2(discounted + taxAmount),
  }
}

/**
 * Single source of truth for invoice math, shared by create and update.
 * Only totalAmount is persisted; subtotal, discountAmount and taxAmount are
 * derived on read with deriveInvoiceAmounts.
 */
export const calculateInvoiceTotals = ({
  lineItems,
  ...rest
}: TotalsInput): InvoiceTotals => {
  const lineTotals = lineItems.map(({ quantity, unitPrice }) =>
    round2(quantity * unitPrice)
  )
  const subtotal = round2(lineTotals.reduce((sum, total) => sum + total, 0))

  return { lineTotals, subtotal, ...applyDiscountAndTax(subtotal, rest) }
}

// Subtotal, discount and tax amounts for a stored invoice, from its line items
export const deriveInvoiceAmounts = ({
  lineItems,
  discountType,
  discountValue,
  taxRate,
}: DerivableInvoice): Omit<DerivedAmounts, 'totalAmount'> & {
  subtotal: number
} => {
  const subtotal = round2(lineItems.reduce((sum, { total }) => sum + total, 0))
  const { discountAmount, taxAmount } = applyDiscountAndTax(subtotal, {
    discountType,
    discountValue,
    taxRate,
  })
  return { subtotal, discountAmount, taxAmount }
}

// Based on the post-discount totalAmount
export const calculateDepositAmount = (
  totalAmount: number,
  depositPercent: number | null
): number => round2((totalAmount * (depositPercent ?? 0)) / 100)

const assertTransition = (from: InvoiceStatus, to: InvoiceStatus): void => {
  if (STATUS_TRANSITIONS[from].includes(to)) return
  throw new GraphQLError(`Cannot change invoice status from ${from} to ${to}`, {
    extensions: { code: 'INVALID_STATUS' },
  })
}

const assertDepositPercent = (depositPercent?: number | null): void => {
  if (depositPercent === null || depositPercent === undefined) return
  if (
    !Number.isInteger(depositPercent) ||
    depositPercent < 0 ||
    depositPercent > 100
  ) {
    throw badInput('depositPercent must be an integer between 0 and 100')
  }
}

const assertLineItems = (lineItems: InvoiceLineItemInput[]): void => {
  for (const { quantity, unitPrice } of lineItems) {
    if ((quantity ?? 1) <= 0) {
      throw badInput('Line item quantity must be positive')
    }
    if (unitPrice < 0) throw badInput('Line item unitPrice cannot be negative')
  }
}

type InvoicePlan = Pick<
  InvoiceRecord,
  'plan' | 'planMonthlyPrice' | 'planStartDate'
>

const NO_PLAN: InvoicePlan = {
  plan: null,
  planMonthlyPrice: null,
  planStartDate: null,
}

const assertPlan = async (
  { plan, planMonthlyPrice, planStartDate }: InvoicePlan,
  depositPercent: number | null | undefined,
  projectId: string
): Promise<void> => {
  if (!plan) return
  if (!planMonthlyPrice || planMonthlyPrice < 1) {
    throw badInput('The monthly plan price must be at least $1')
  }
  if (isPlanStartTooFar(planStartDate)) {
    throw badInput('The monthly plan must start within two years')
  }
  // The balance checkout is what starts the plan, so there has to be one
  if (depositPercent === 100) {
    throw badInput('An invoice with a monthly plan cannot take a 100% deposit')
  }
  if (await findLiveSubscription(projectId)) {
    throw badInput('This project already has an active monthly plan')
  }
}

const toDate = (value: string | null | undefined): Date | null =>
  value ? new Date(value) : null

const normalizeLineItems = (
  lineItems: InvoiceLineItemInput[]
): NormalizedLineItem[] =>
  lineItems.map(({ feature, description, quantity, unitPrice }) => ({
    feature: feature ?? null,
    description,
    quantity: quantity ?? 1,
    unitPrice,
  }))

// Default line items for a project's features. Pricing is admin-only reference data.
const lineItemsFromFeatures = (
  features: ProjectFeature[] | null
): NormalizedLineItem[] =>
  (features ?? []).flatMap((feature) => {
    // Upkeep is billed monthly through a site plan, never as a one-time item
    if (feature === ProjectFeature.MaintenanceRetainer) return []
    const pricing = featurePricing[feature]
    if (!pricing) return []
    return [
      {
        feature,
        description: pricing.label,
        quantity: 1,
        unitPrice: pricing.defaultPrice,
      },
    ]
  })

type InvoiceDashboardSummary = {
  outstandingAmount: number
  outstandingCount: number
  overdueCount: number
  paidThisMonthAmount: number
}

const OPEN_STATUSES: InvoiceStatus[] = [
  InvoiceStatus.Sent,
  InvoiceStatus.Viewed,
  InvoiceStatus.PartiallyPaid,
]

// Overdue is not a stored status: an open invoice past its balance due date is overdue
const isOverdue = (
  invoice: Pick<InvoiceRecord, 'status' | 'balanceDueDate'>,
  now: Date
): boolean => {
  if (!OPEN_STATUSES.includes(invoice.status)) return false
  return Boolean(invoice.balanceDueDate && invoice.balanceDueDate < now)
}

export class InvoiceService {
  constructor(
    private fileService: Pick<FileService, 'generatePresignedDownloadUrl'>
  ) {}

  // Admin list. `overdueOnly` uses the date-based overdue check.
  async getAllInvoices(
    status?: InvoiceStatus,
    overdueOnly = false
  ): Promise<InvoiceDetail[]> {
    const invoices = await db.query.invoices.findMany({
      orderBy: [desc(schemas.invoices.createdAt)],
    })
    const now = new Date()
    const filtered = invoices.filter((invoice) => {
      if (status && invoice.status !== status) return false
      return !overdueOnly || isOverdue(invoice, now)
    })
    return this.withLineItems(filtered)
  }

  async getDashboardSummary(): Promise<InvoiceDashboardSummary> {
    const invoices = await db.query.invoices.findMany()
    const now = new Date()
    const open = invoices.filter(({ status }) => OPEN_STATUSES.includes(status))
    const paidThisMonth = invoices.filter(
      ({ status, paidAt }) =>
        status === InvoiceStatus.Paid &&
        paidAt &&
        paidAt.getFullYear() === now.getFullYear() &&
        paidAt.getMonth() === now.getMonth()
    )
    return {
      outstandingAmount: round2(
        open.reduce(
          (sum, { totalAmount, paidAmount }) => sum + totalAmount - paidAmount,
          0
        )
      ),
      outstandingCount: open.length,
      overdueCount: open.filter((invoice) => isOverdue(invoice, now)).length,
      paidThisMonthAmount: round2(
        paidThisMonth.reduce((sum, { paidAmount }) => sum + paidAmount, 0)
      ),
    }
  }

  // Default line items for a project, so the admin form can show and edit them before saving
  async getSuggestedLineItems(
    projectId: string
  ): Promise<NormalizedLineItem[]> {
    const project = await db.query.projects.findFirst({
      where: eq(schemas.projects.id, projectId),
    })
    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      })
    }
    return lineItemsFromFeatures(project.features)
  }

  // New sites start on Hosted unless the project already has a plan, or one waiting to be paid
  async getSuggestedPlan(projectId: string): Promise<SitePlan | null> {
    if (await findLiveSubscription(projectId)) return null
    const pending = await db.query.invoices.findFirst({
      where: and(
        eq(schemas.invoices.projectId, projectId),
        isNotNull(schemas.invoices.plan),
        inArray(schemas.invoices.status, [
          InvoiceStatus.Draft,
          ...OPEN_STATUSES,
        ])
      ),
    })
    return pending ? null : SitePlan.Hosted
  }

  async cancelInvoice(id: string): Promise<InvoiceDetail> {
    const existing = await this.requireInvoice(id)
    assertTransition(existing.status, InvoiceStatus.Cancelled)
    await db
      .update(schemas.invoices)
      .set({ status: InvoiceStatus.Cancelled })
      .where(eq(schemas.invoices.id, id))
    if (existing.status !== InvoiceStatus.Draft) {
      try {
        await expireOpenCheckouts(({ metadata }) => metadata?.invoiceId === id)
      } catch (error) {
        // The webhook also refuses payments on cancelled invoices, so the cancel still stands
        logger.error('Could not expire checkouts of a cancelled invoice', {
          invoiceId: id,
          error,
        })
      }
    }
    return this.requireInvoice(id)
  }

  async getInvoiceById(id: string): Promise<InvoiceDetail | undefined> {
    const invoice = await db.query.invoices.findFirst({
      where: eq(schemas.invoices.id, id),
    })
    if (!invoice) return undefined
    const [detail] = await this.withLineItems([invoice])
    return detail
  }

  async getInvoiceParties({
    projectId,
    clientId,
  }: Pick<InvoiceRecord, 'projectId' | 'clientId'>): Promise<InvoiceParties> {
    const [client, project] = await Promise.all([
      db.query.users.findFirst({ where: eq(schemas.users.id, clientId) }),
      db.query.projects.findFirst({
        where: eq(schemas.projects.id, projectId),
      }),
    ])
    if (!client || !project) {
      throw new GraphQLError('Invoice client or project not found', {
        extensions: { code: 'NOT_FOUND' },
      })
    }

    const clientName = [client.firstName, client.lastName]
      .filter(Boolean)
      .join(' ')
    return {
      projectName: project.title ?? project.projectName,
      clientName: clientName || client.email,
      clientEmail: client.email,
    }
  }

  async getProjectDetails(projectId: string): Promise<InvoiceProjectDetails> {
    const project = await db.query.projects.findFirst({
      where: eq(schemas.projects.id, projectId),
    })
    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      })
    }
    const [request, sitePreviewUrl] = await Promise.all([
      project.requestId
        ? db.query.projectRequests.findFirst({
            where: eq(schemas.projectRequests.id, project.requestId),
          })
        : undefined,
      this.getSitePreviewUrl(projectId),
    ])
    return {
      projectType: project.projectType,
      overview: project.overview ?? undefined,
      timeline: request?.timeline ?? undefined,
      sitePreviewUrl,
    }
  }

  // The invoice still works without its picture, so a storage problem only hides it
  private async getSitePreviewUrl(
    projectId: string
  ): Promise<string | undefined> {
    try {
      const preview = await db.query.files.findFirst({
        where: and(
          eq(schemas.files.projectId, projectId),
          eq(schemas.files.placement, FilePlacement.SitePreview),
          eq(schemas.files.isClientVisible, true),
          like(schemas.files.contentType, 'image/%')
        ),
        orderBy: [desc(schemas.files.createdAt)],
      })
      if (!preview) return undefined
      return await this.fileService.generatePresignedDownloadUrl(
        preview.filePath
      )
    } catch (error) {
      logger.error('Could not load the site preview', { projectId, error })
      return undefined
    }
  }

  async getProjectInvoices(projectId: string): Promise<InvoiceDetail[]> {
    const invoices = await db.query.invoices.findMany({
      where: eq(schemas.invoices.projectId, projectId),
      orderBy: [desc(schemas.invoices.createdAt)],
    })
    return this.withLineItems(invoices)
  }

  async getClientInvoices(clientId: string): Promise<InvoiceDetail[]> {
    // Drafts are admin-only until sent
    const invoices = await db.query.invoices.findMany({
      where: and(
        eq(schemas.invoices.clientId, clientId),
        inArray(
          schemas.invoices.status,
          Object.values(InvoiceStatus).filter(
            (status) => status !== InvoiceStatus.Draft
          )
        )
      ),
      orderBy: [desc(schemas.invoices.createdAt)],
    })
    return this.withLineItems(invoices)
  }

  async createInvoice(input: CreateInvoiceInput): Promise<InvoiceDetail> {
    assertDepositPercent(input.depositPercent)
    if (input.lineItems) assertLineItems(input.lineItems)

    const project = await db.query.projects.findFirst({
      where: eq(schemas.projects.id, input.projectId),
    })
    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      })
    }

    // Omitted lineItems = auto-populate from features; an explicit list is used as-is
    const lineItems = input.lineItems
      ? normalizeLineItems(input.lineItems)
      : lineItemsFromFeatures(project.features)
    const taxRate = input.taxRate ?? 0
    const totals = calculateInvoiceTotals({
      lineItems,
      discountType: input.discountType,
      discountValue: input.discountValue,
      taxRate,
    })
    const hasDiscount = Boolean(input.discountType)
    const plan: InvoicePlan = input.plan
      ? {
          plan: input.plan,
          planMonthlyPrice:
            input.planMonthlyPrice ?? getSitePlan(input.plan).monthlyPrice,
          planStartDate: toDate(input.planStartDate),
        }
      : NO_PLAN
    await assertPlan(plan, input.depositPercent, project.id)

    try {
      const invoiceId = await db.transaction(async (tx) => {
        const invoiceNumber = await this.generateInvoiceNumber(tx)

        const [created] = await tx
          .insert(schemas.invoices)
          .values({
            projectId: project.id,
            clientId: project.clientId,
            invoiceNumber,
            status: InvoiceStatus.Draft,
            depositPercent: input.depositPercent ?? null,
            depositDueDate: toDate(input.depositDueDate),
            balanceDueDate: toDate(input.balanceDueDate),
            discountType: hasDiscount ? input.discountType : null,
            discountValue: hasDiscount ? (input.discountValue ?? null) : null,
            discountLabel: hasDiscount ? (input.discountLabel ?? null) : null,
            taxRate,
            totalAmount: totals.totalAmount,
            ...plan,
            notes: input.notes ?? null,
            paymentInstructions: input.paymentInstructions ?? null,
          })
          .returning({ id: schemas.invoices.id })

        if (!created) {
          throw new GraphQLError('Failed to create invoice', {
            extensions: { code: 'INVOICE_CREATION_FAILED' },
          })
        }

        await this.insertLineItems(tx, created.id, lineItems, totals.lineTotals)
        return created.id
      })

      return await this.requireInvoice(invoiceId)
    } catch (error) {
      // The invoiceNumber unique constraint is the backstop for concurrent creates
      if (isUniqueViolation(error)) {
        throw new GraphQLError('Invoice number collision, please retry', {
          extensions: { code: 'CONFLICT' },
        })
      }
      throw error
    }
  }

  async updateInvoice(
    id: string,
    input: UpdateInvoiceInput
  ): Promise<InvoiceDetail> {
    assertDepositPercent(input.depositPercent)
    if (input.lineItems) assertLineItems(input.lineItems)

    const existing = await this.requireInvoice(id)
    if (!EDITABLE_STATUSES.includes(existing.status)) {
      throw new GraphQLError(`Cannot edit a ${existing.status} invoice`, {
        extensions: { code: 'INVALID_STATUS' },
      })
    }

    // undefined = leave unchanged, null (discount fields only) = clear
    const discountType =
      input.discountType === undefined
        ? existing.discountType
        : input.discountType
    const hasDiscount = Boolean(discountType)
    const discountValue = hasDiscount
      ? input.discountValue === undefined
        ? existing.discountValue
        : input.discountValue
      : null
    const discountLabel = hasDiscount
      ? input.discountLabel === undefined
        ? existing.discountLabel
        : input.discountLabel
      : null
    const taxRate = input.taxRate ?? existing.taxRate

    const lineItems = input.lineItems
      ? normalizeLineItems(input.lineItems)
      : existing.lineItems
    const totals = calculateInvoiceTotals({
      lineItems,
      discountType,
      discountValue,
      taxRate,
    })

    const depositPercent =
      input.depositPercent === undefined
        ? existing.depositPercent
        : input.depositPercent
    const nextPlan = input.plan === undefined ? existing.plan : input.plan
    // Switching plans without a price falls back to the new plan's standard price
    const keptPrice =
      nextPlan === existing.plan ? existing.planMonthlyPrice : null
    const plan: InvoicePlan = nextPlan
      ? {
          plan: nextPlan,
          planMonthlyPrice:
            input.planMonthlyPrice ??
            keptPrice ??
            getSitePlan(nextPlan).monthlyPrice,
          planStartDate:
            input.planStartDate === undefined
              ? existing.planStartDate
              : toDate(input.planStartDate),
        }
      : NO_PLAN
    await assertPlan(plan, depositPercent, existing.projectId)

    await db.transaction(async (tx) => {
      await tx
        .update(schemas.invoices)
        .set({
          depositPercent,
          depositDueDate:
            input.depositDueDate === undefined
              ? existing.depositDueDate
              : toDate(input.depositDueDate),
          balanceDueDate:
            input.balanceDueDate === undefined
              ? existing.balanceDueDate
              : toDate(input.balanceDueDate),
          discountType,
          discountValue,
          discountLabel,
          taxRate,
          totalAmount: totals.totalAmount,
          ...plan,
          notes: input.notes ?? existing.notes,
          paymentInstructions:
            input.paymentInstructions ?? existing.paymentInstructions,
        })
        .where(eq(schemas.invoices.id, id))

      if (input.lineItems) {
        await tx
          .delete(schemas.invoiceLineItems)
          .where(eq(schemas.invoiceLineItems.invoiceId, id))
        await this.insertLineItems(
          tx,
          id,
          normalizeLineItems(input.lineItems),
          totals.lineTotals
        )
      }
    })

    return this.requireInvoice(id)
  }

  // Flips status then emails the client; a failed send reverts the status so it can be retried
  async sendInvoice(id: string): Promise<InvoiceDetail> {
    const existing = await this.requireInvoice(id)
    assertTransition(existing.status, InvoiceStatus.Sent)

    if (existing.lineItems.length === 0 && !existing.plan) {
      throw new GraphQLError('Cannot send an invoice with no line items', {
        extensions: { code: 'INVALID_STATE' },
      })
    }
    // Another invoice may have started a plan since this one was drafted
    await assertPlan(existing, existing.depositPercent, existing.projectId)

    const [client, project] = await Promise.all([
      db.query.users.findFirst({
        where: eq(schemas.users.id, existing.clientId),
      }),
      db.query.projects.findFirst({
        where: eq(schemas.projects.id, existing.projectId),
      }),
    ])
    if (!client || !project) {
      throw new GraphQLError('Invoice client or project not found', {
        extensions: { code: 'NOT_FOUND' },
      })
    }

    await db
      .update(schemas.invoices)
      .set({ status: InvoiceStatus.Sent, sentAt: new Date() })
      .where(eq(schemas.invoices.id, id))

    try {
      await sendInvoiceEmail({
        to: client.email,
        clientName: client.firstName || client.email,
        invoiceNumber: existing.invoiceNumber,
        projectName: project.title ?? project.projectName,
        ...(await this.getProjectDetails(project.id)),
        issuedAt: new Date(),
        lineItems: existing.lineItems,
        ...deriveInvoiceAmounts(existing),
        discountLabel: existing.discountLabel,
        totalAmount: existing.totalAmount,
        depositAmount: existing.depositPercent
          ? calculateDepositAmount(
              existing.totalAmount,
              existing.depositPercent
            )
          : null,
        depositDueDate: existing.depositDueDate,
        balanceDueDate: existing.balanceDueDate,
        plan: existing.plan,
        planMonthlyPrice: existing.planMonthlyPrice,
        planStartDate: existing.planStartDate,
        notes: existing.notes,
        paymentInstructions: existing.paymentInstructions,
        invoiceUrl: `${getBaseUrl()}/dashboard/invoices/${id}`,
      })
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred'
      logger.error('Invoice email failed:', { invoiceId: id, errorMessage })

      await db
        .update(schemas.invoices)
        .set({ status: existing.status, sentAt: existing.sentAt })
        .where(eq(schemas.invoices.id, id))

      throw new GraphQLError(`Failed to send invoice email: ${errorMessage}`, {
        extensions: {
          code: 'INVOICE_EMAIL_ERROR',
          originalError: errorMessage,
        },
      })
    }

    return this.requireInvoice(id)
  }

  // sent -> viewed on a client's first open. Later statuses are left alone; the status guard in the
  // update keeps a concurrent payment from being overwritten.
  async markViewed(id: string): Promise<InvoiceDetail> {
    const invoice = await this.requireInvoice(id)
    if (invoice.status !== InvoiceStatus.Sent) return invoice

    await db
      .update(schemas.invoices)
      .set({ status: InvoiceStatus.Viewed, viewedAt: new Date() })
      .where(
        and(
          eq(schemas.invoices.id, id),
          eq(schemas.invoices.status, InvoiceStatus.Sent)
        )
      )
    return this.requireInvoice(id)
  }

  // Called from the Stripe webhook. Idempotent per checkout session: Stripe retries deliveries.
  async recordPayment({
    invoiceId,
    amount,
    checkoutSessionId,
  }: RecordPaymentInput): Promise<RecordPaymentResult> {
    return db.transaction(async (tx) => {
      const [invoice] = await tx
        .select()
        .from(schemas.invoices)
        .where(eq(schemas.invoices.id, invoiceId))
        .for('update')

      if (!invoice) {
        throw new GraphQLError('Invoice not found', {
          extensions: { code: 'NOT_FOUND' },
        })
      }
      if (invoice.stripeCheckoutSessionId === checkoutSessionId) {
        return { recorded: false, status: invoice.status }
      }

      const paidAmount = round2(invoice.paidAmount + amount)
      const status =
        paidAmount >= invoice.totalAmount
          ? InvoiceStatus.Paid
          : InvoiceStatus.PartiallyPaid
      if (status !== invoice.status) assertTransition(invoice.status, status)

      await tx
        .update(schemas.invoices)
        .set({
          paidAmount,
          status,
          stripeCheckoutSessionId: checkoutSessionId,
          ...(status === InvoiceStatus.Paid && { paidAt: new Date() }),
        })
        .where(eq(schemas.invoices.id, invoiceId))

      // Project total is derived from every invoice, so replays can never double count
      const [projectTotal] = await tx
        .select({
          total: sql<
            string | null
          >`coalesce(sum(${schemas.invoices.paidAmount}), 0)`,
        })
        .from(schemas.invoices)
        .where(eq(schemas.invoices.projectId, invoice.projectId))
      await tx
        .update(schemas.projects)
        .set({ paidAmount: round2(Number(projectTotal?.total ?? 0)) })
        .where(eq(schemas.projects.id, invoice.projectId))

      return { recorded: true, status }
    })
  }

  private async requireInvoice(id: string): Promise<InvoiceDetail> {
    const invoice = await this.getInvoiceById(id)
    if (!invoice) {
      throw new GraphQLError('Invoice not found', {
        extensions: { code: 'NOT_FOUND' },
      })
    }
    return invoice
  }

  private async withLineItems(
    invoices: InvoiceRecord[]
  ): Promise<InvoiceDetail[]> {
    if (invoices.length === 0) return []

    const items = await db.query.invoiceLineItems.findMany({
      where: inArray(
        schemas.invoiceLineItems.invoiceId,
        invoices.map(({ id }) => id)
      ),
      orderBy: [asc(schemas.invoiceLineItems.sortOrder)],
    })

    return invoices.map((invoice) => ({
      ...invoice,
      lineItems: items.filter(({ invoiceId }) => invoiceId === invoice.id),
    }))
  }

  private async insertLineItems(
    tx: Pick<typeof db, 'insert'>,
    invoiceId: string,
    lineItems: NormalizedLineItem[],
    lineTotals: number[]
  ): Promise<void> {
    if (lineItems.length === 0) return
    await tx.insert(schemas.invoiceLineItems).values(
      lineItems.map((item, index) => ({
        invoiceId,
        feature: item.feature,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: lineTotals[index] ?? 0,
        sortOrder: index,
      }))
    )
  }

  // INV-YYYY-NNN: COUNT-based per-year sequence. Concurrent creates can compute the same
  // number; the invoiceNumber unique constraint rejects the loser (mapped to CONFLICT).
  private async generateInvoiceNumber(
    tx: Pick<typeof db, 'select'>
  ): Promise<string> {
    const year = new Date().getFullYear()
    const [row] = await tx
      .select({ count: sql<number>`count(*)` })
      .from(schemas.invoices)
      .where(like(schemas.invoices.invoiceNumber, `INV-${year}-%`))

    const next = Number(row?.count ?? 0) + 1
    return `INV-${year}-${String(next).padStart(3, '0')}`
  }
}
