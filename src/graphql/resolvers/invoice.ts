import { GraphQLError } from 'graphql'
import {
  Arg,
  FieldResolver,
  ID,
  Mutation,
  Query,
  Resolver,
  Root,
} from 'type-graphql'

import type { UserRecord } from '@/models'
import type {
  InvoiceDetail,
  InvoiceParties,
  InvoiceService,
  SubscriptionService,
  UserService,
} from '@/services'

import {
  CreateInvoiceInput,
  Invoice,
  InvoiceDashboardSummary,
  InvoiceProjectDetails,
  InvoiceStatus,
  InvoiceSubscription,
  SitePlan,
  SuggestedInvoiceLineItem,
  UpdateInvoiceInput,
  UserRole,
} from '@/graphql/schema'
import {
  calculateDepositAmount,
  deriveInvoiceAmounts,
} from '@/services/InvoiceService'
import { isAdminRole } from '@/utils'

const toIso = (date: Date | null): string | null => date?.toISOString() ?? null

const notFound = (): GraphQLError =>
  new GraphQLError('Invoice not found', { extensions: { code: 'NOT_FOUND' } })

@Resolver(() => Invoice)
export class InvoiceResolver {
  // Keyed by the parent object so the three party fields share one lookup per request
  private partiesByInvoice = new WeakMap<object, Promise<InvoiceParties>>()

  constructor(
    private invoiceService: InvoiceService,
    private userService: UserService,
    private subscriptionService: SubscriptionService
  ) {}

  @Mutation(() => Invoice)
  async createInvoice(
    @Arg('input', () => CreateInvoiceInput) input: CreateInvoiceInput
  ): Promise<InvoiceDetail> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return this.invoiceService.createInvoice(input)
  }

  @Mutation(() => Invoice)
  async updateInvoice(
    @Arg('id', () => ID) id: string,
    @Arg('input', () => UpdateInvoiceInput) input: UpdateInvoiceInput
  ): Promise<InvoiceDetail> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return this.invoiceService.updateInvoice(id, input)
  }

  @Mutation(() => Invoice)
  async sendInvoice(@Arg('id', () => ID) id: string): Promise<InvoiceDetail> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return this.invoiceService.sendInvoice(id)
  }

  @Mutation(() => Invoice)
  async cancelInvoice(@Arg('id', () => ID) id: string): Promise<InvoiceDetail> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return this.invoiceService.cancelInvoice(id)
  }

  // Only the owning client's open counts as a view; an admin previewing is a no-op
  @Mutation(() => Invoice)
  async markInvoiceViewed(
    @Arg('id', () => ID) id: string
  ): Promise<InvoiceDetail> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    const invoice = await this.getVisibleInvoice(id, currentUser)
    if (!invoice) throw notFound()
    if (isAdminRole(currentUser.role)) return invoice
    return this.invoiceService.markViewed(id)
  }

  @Query(() => Invoice, { nullable: true })
  async getInvoice(
    @Arg('id', () => ID) id: string
  ): Promise<InvoiceDetail | undefined> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    const invoice = await this.getVisibleInvoice(id, currentUser)
    return invoice
  }

  @Query(() => [Invoice])
  async getProjectInvoices(
    @Arg('projectId', () => ID) projectId: string
  ): Promise<InvoiceDetail[]> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    const invoices = await this.invoiceService.getProjectInvoices(projectId)
    return invoices
  }

  @Query(() => [Invoice])
  async getAllInvoices(
    @Arg('status', () => InvoiceStatus, { nullable: true })
    status?: InvoiceStatus,
    @Arg('overdue', () => Boolean, { nullable: true })
    overdue?: boolean
  ): Promise<InvoiceDetail[]> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return this.invoiceService.getAllInvoices(status, overdue)
  }

  @Query(() => InvoiceDashboardSummary)
  async invoiceDashboardSummary(): Promise<InvoiceDashboardSummary> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return this.invoiceService.getDashboardSummary()
  }

  @Query(() => [SuggestedInvoiceLineItem])
  async suggestedInvoiceLineItems(
    @Arg('projectId', () => ID) projectId: string
  ): Promise<SuggestedInvoiceLineItem[]> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    const items = await this.invoiceService.getSuggestedLineItems(projectId)
    return items.map(({ feature, ...rest }) => ({
      ...rest,
      feature: feature ?? undefined,
    }))
  }

  @Query(() => SitePlan, { nullable: true })
  async suggestedInvoicePlan(
    @Arg('projectId', () => ID) projectId: string
  ): Promise<SitePlan | null> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Admin)
    return this.invoiceService.getSuggestedPlan(projectId)
  }

  @Query(() => [Invoice])
  async getMyInvoices(): Promise<InvoiceDetail[]> {
    const currentUser = await this.userService.getCurrentUserWithAuth()
    this.userService.checkPermission(currentUser, UserRole.Client)
    const invoices = await this.invoiceService.getClientInvoices(currentUser.id)
    return invoices
  }

  // Only hit the DB when a query selects them; visibility is already enforced by the parent query
  @FieldResolver(() => String)
  async projectName(@Root() invoice: InvoiceDetail): Promise<string> {
    return (await this.getParties(invoice)).projectName
  }

  @FieldResolver(() => String)
  async clientName(@Root() invoice: InvoiceDetail): Promise<string> {
    return (await this.getParties(invoice)).clientName
  }

  @FieldResolver(() => String)
  async clientEmail(@Root() invoice: InvoiceDetail): Promise<string> {
    return (await this.getParties(invoice)).clientEmail
  }

  @FieldResolver(() => InvoiceProjectDetails)
  projectDetails(
    @Root() invoice: InvoiceDetail
  ): Promise<InvoiceProjectDetails> {
    return this.invoiceService.getProjectDetails(invoice.projectId)
  }

  // Derived on read: only totalAmount is stored (see deriveInvoiceAmounts)
  @FieldResolver(() => Number)
  subtotal(@Root() invoice: InvoiceDetail): number {
    return deriveInvoiceAmounts(invoice).subtotal
  }

  @FieldResolver(() => Number, { nullable: true })
  discountAmount(@Root() invoice: InvoiceDetail): number | null {
    return deriveInvoiceAmounts(invoice).discountAmount
  }

  @FieldResolver(() => Number)
  taxAmount(@Root() invoice: InvoiceDetail): number {
    return deriveInvoiceAmounts(invoice).taxAmount
  }

  @FieldResolver(() => Number)
  depositAmount(@Root() invoice: InvoiceDetail): number {
    return calculateDepositAmount(invoice.totalAmount, invoice.depositPercent)
  }

  @FieldResolver(() => InvoiceSubscription, { nullable: true })
  async subscription(
    @Root() invoice: InvoiceDetail
  ): Promise<InvoiceSubscription | null> {
    if (!invoice.plan) return null
    const subscription = await this.subscriptionService.getInvoiceSubscription(
      invoice.id
    )
    if (!subscription) return null
    return {
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd?.toISOString(),
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    }
  }

  // Dates are exposed as ISO strings, matching the rest of the schema
  @FieldResolver(() => String, { nullable: true })
  depositDueDate(@Root() invoice: InvoiceDetail): string | null {
    return toIso(invoice.depositDueDate)
  }

  @FieldResolver(() => String, { nullable: true })
  balanceDueDate(@Root() invoice: InvoiceDetail): string | null {
    return toIso(invoice.balanceDueDate)
  }

  @FieldResolver(() => String, { nullable: true })
  planStartDate(@Root() invoice: InvoiceDetail): string | null {
    return toIso(invoice.planStartDate)
  }

  @FieldResolver(() => String, { nullable: true })
  sentAt(@Root() invoice: InvoiceDetail): string | null {
    return toIso(invoice.sentAt)
  }

  @FieldResolver(() => String, { nullable: true })
  viewedAt(@Root() invoice: InvoiceDetail): string | null {
    return toIso(invoice.viewedAt)
  }

  @FieldResolver(() => String, { nullable: true })
  paidAt(@Root() invoice: InvoiceDetail): string | null {
    return toIso(invoice.paidAt)
  }

  @FieldResolver(() => String)
  createdAt(@Root() invoice: InvoiceDetail): string {
    return invoice.createdAt.toISOString()
  }

  @FieldResolver(() => String)
  updatedAt(@Root() invoice: InvoiceDetail): string {
    return invoice.updatedAt.toISOString()
  }

  // Clients only see their own invoices, and never drafts. Report both as
  // missing so invoice ids can't be probed.
  private async getVisibleInvoice(
    id: string,
    currentUser: UserRecord
  ): Promise<InvoiceDetail | undefined> {
    const invoice = await this.invoiceService.getInvoiceById(id)
    if (!invoice || isAdminRole(currentUser.role)) return invoice
    if (
      invoice.clientId !== currentUser.id ||
      invoice.status === InvoiceStatus.Draft
    ) {
      throw notFound()
    }
    return invoice
  }

  private getParties(invoice: InvoiceDetail): Promise<InvoiceParties> {
    const cached = this.partiesByInvoice.get(invoice)
    if (cached) return cached
    const lookup = this.invoiceService.getInvoiceParties(invoice)
    this.partiesByInvoice.set(invoice, lookup)
    return lookup
  }
}
