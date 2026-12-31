import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from 'type-graphql'

import { ProjectFeature, ProjectType } from './project'

export enum InvoiceStatus {
  Draft = 'draft',
  Sent = 'sent',
  Viewed = 'viewed',
  PartiallyPaid = 'partially_paid',
  Paid = 'paid',
  Cancelled = 'cancelled',
}

export enum SitePlan {
  Hosted = 'hosted',
  Maintained = 'maintained',
  Managed = 'managed',
}

export enum DiscountType {
  Percentage = 'percentage',
  Flat = 'flat',
}

registerEnumType(InvoiceStatus, {
  name: 'InvoiceStatus',
  description: 'Status of an invoice',
})

registerEnumType(SitePlan, {
  name: 'SitePlan',
  description: 'Monthly plan that keeps a delivered site running',
})

registerEnumType(DiscountType, {
  name: 'DiscountType',
  description: 'How an invoice discount value is applied',
})

@ObjectType('InvoiceLineItem')
export class InvoiceLineItem {
  @Field(() => ID)
  id!: string

  @Field(() => ID)
  invoiceId!: string

  // null = custom line item
  @Field(() => ProjectFeature, { nullable: true })
  feature?: ProjectFeature

  @Field(() => String)
  description!: string

  @Field(() => Number)
  quantity!: number

  @Field(() => Number)
  unitPrice!: number

  @Field(() => Number)
  total!: number

  @Field(() => Int)
  sortOrder!: number
}

// The Stripe subscription started by paying an invoice that has a plan
@ObjectType('InvoiceSubscription')
export class InvoiceSubscription {
  // Stripe's status string, e.g. trialing, active, past_due, canceled
  @Field(() => String)
  status!: string

  @Field(() => String, { nullable: true })
  currentPeriodEnd?: string

  @Field(() => Boolean)
  cancelAtPeriodEnd!: boolean
}

// What the invoice says about the project, from its request details
@ObjectType('InvoiceProjectDetails')
export class InvoiceProjectDetails {
  @Field(() => ProjectType)
  projectType!: ProjectType

  @Field(() => String, { nullable: true })
  overview?: string

  @Field(() => String, { nullable: true })
  timeline?: string

  // Short-lived link to the newest project file uploaded as a site preview
  @Field(() => String, { nullable: true })
  sitePreviewUrl?: string

  // Stands in until there is a site preview
  @Field(() => String, { nullable: true })
  logoUrl?: string
}

@ObjectType('Invoice')
export class Invoice {
  @Field(() => ID)
  id!: string

  @Field(() => ID)
  projectId!: string

  @Field(() => ID)
  clientId!: string

  @Field(() => String)
  invoiceNumber!: string

  @Field(() => InvoiceStatus)
  status!: InvoiceStatus

  @Field(() => Int, { nullable: true })
  depositPercent?: number

  // Computed from the post-discount totalAmount and depositPercent
  @Field(() => Number)
  depositAmount!: number

  @Field(() => String, { nullable: true })
  depositDueDate?: string

  @Field(() => String, { nullable: true })
  balanceDueDate?: string

  @Field(() => Number)
  subtotal!: number

  @Field(() => DiscountType, { nullable: true })
  discountType?: DiscountType

  @Field(() => Number, { nullable: true })
  discountValue?: number

  @Field(() => String, { nullable: true })
  discountLabel?: string

  @Field(() => Number, { nullable: true })
  discountAmount?: number

  @Field(() => Number)
  taxRate!: number

  @Field(() => Number)
  taxAmount!: number

  @Field(() => Number)
  totalAmount!: number

  @Field(() => Number)
  paidAmount!: number

  @Field(() => String, { nullable: true })
  notes?: string

  @Field(() => String, { nullable: true })
  paymentInstructions?: string

  // Monthly plan billed through Stripe on top of totalAmount
  @Field(() => SitePlan, { nullable: true })
  plan?: SitePlan

  @Field(() => Number, { nullable: true })
  planMonthlyPrice?: number

  @Field(() => String, { nullable: true })
  planStartDate?: string

  // Null until the client checks out
  @Field(() => InvoiceSubscription, { nullable: true })
  subscription?: InvoiceSubscription

  @Field(() => String, { nullable: true })
  sentAt?: string

  @Field(() => String, { nullable: true })
  viewedAt?: string

  @Field(() => String, { nullable: true })
  paidAt?: string

  @Field(() => String)
  createdAt!: string

  @Field(() => String)
  updatedAt!: string

  @Field(() => [InvoiceLineItem])
  lineItems!: InvoiceLineItem[]

  // Resolved on demand from the project and client by InvoiceResolver
  @Field(() => String)
  projectName!: string

  @Field(() => String)
  clientName!: string

  @Field(() => String)
  clientEmail!: string

  @Field(() => InvoiceProjectDetails)
  projectDetails!: InvoiceProjectDetails
}

@InputType('InvoiceLineItemInput')
export class InvoiceLineItemInput {
  @Field(() => ProjectFeature, { nullable: true })
  feature?: ProjectFeature

  @Field(() => String)
  description!: string

  @Field(() => Number, { nullable: true })
  quantity?: number

  @Field(() => Number)
  unitPrice!: number
}

@InputType('CreateInvoiceInput')
export class CreateInvoiceInput {
  @Field(() => ID)
  projectId!: string

  // Omit to auto-populate from the project's features
  @Field(() => [InvoiceLineItemInput], { nullable: true })
  lineItems?: InvoiceLineItemInput[]

  @Field(() => Int, { nullable: true })
  depositPercent?: number

  @Field(() => String, { nullable: true })
  depositDueDate?: string

  @Field(() => String, { nullable: true })
  balanceDueDate?: string

  @Field(() => DiscountType, { nullable: true })
  discountType?: DiscountType

  @Field(() => Number, { nullable: true })
  discountValue?: number

  @Field(() => String, { nullable: true })
  discountLabel?: string

  @Field(() => Number, { nullable: true })
  taxRate?: number

  @Field(() => String, { nullable: true })
  notes?: string

  @Field(() => String, { nullable: true })
  paymentInstructions?: string

  @Field(() => SitePlan, { nullable: true })
  plan?: SitePlan

  // Omit to use the plan's standard price
  @Field(() => Number, { nullable: true })
  planMonthlyPrice?: number

  // Omit to start the plan when the balance is paid
  @Field(() => String, { nullable: true })
  planStartDate?: string
}

@InputType('UpdateInvoiceInput')
export class UpdateInvoiceInput {
  // Provided list replaces all existing line items
  @Field(() => [InvoiceLineItemInput], { nullable: true })
  lineItems?: InvoiceLineItemInput[]

  @Field(() => Int, { nullable: true })
  depositPercent?: number

  @Field(() => String, { nullable: true })
  depositDueDate?: string

  @Field(() => String, { nullable: true })
  balanceDueDate?: string

  // Explicit null clears the discount
  @Field(() => DiscountType, { nullable: true })
  discountType?: DiscountType | null

  @Field(() => Number, { nullable: true })
  discountValue?: number | null

  @Field(() => String, { nullable: true })
  discountLabel?: string | null

  @Field(() => Number, { nullable: true })
  taxRate?: number

  @Field(() => String, { nullable: true })
  notes?: string

  @Field(() => String, { nullable: true })
  paymentInstructions?: string

  // Explicit null removes the plan
  @Field(() => SitePlan, { nullable: true })
  plan?: SitePlan | null

  @Field(() => Number, { nullable: true })
  planMonthlyPrice?: number

  @Field(() => String, { nullable: true })
  planStartDate?: string | null
}

@ObjectType('InvoiceDashboardSummary')
export class InvoiceDashboardSummary {
  @Field(() => Number)
  outstandingAmount!: number

  @Field(() => Int)
  outstandingCount!: number

  @Field(() => Int)
  overdueCount!: number

  @Field(() => Number)
  paidThisMonthAmount!: number
}

@ObjectType('SuggestedInvoiceLineItem')
export class SuggestedInvoiceLineItem {
  @Field(() => ProjectFeature, { nullable: true })
  feature?: ProjectFeature

  @Field(() => String)
  description!: string

  @Field(() => Number)
  quantity!: number

  @Field(() => Number)
  unitPrice!: number
}
