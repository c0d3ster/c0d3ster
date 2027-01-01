import { pgEnum } from 'drizzle-orm/pg-core'

import {
  DiscountType,
  InvoiceStatus,
  LeadKind,
  LeadStatus,
  ProjectPriority,
  ProjectStatus,
  ProjectType,
  SiteEditSource,
  SiteEditStatus,
  SitePlan,
  UserRole,
} from '@/graphql/schema'

// Project-related enums - derived from GraphQL schema
export const projectStatusEnum = pgEnum(
  'project_status',
  Object.values(ProjectStatus) as [ProjectStatus, ...ProjectStatus[]]
)
export const projectPriorityEnum = pgEnum(
  'project_priority',
  Object.values(ProjectPriority) as [ProjectPriority, ...ProjectPriority[]]
)
export const projectTypeEnum = pgEnum(
  'project_type',
  Object.values(ProjectType) as [ProjectType, ...ProjectType[]]
)

// Domain-related enums
export const domainStatusEnum = pgEnum('domain_status', [
  'pending',
  'active',
  'expired',
  'transferred',
  'cancelled',
])

// Project file placement enum
export const filePlacementEnum = pgEnum('file_placement', [
  'hero',
  'gallery',
  'document',
  'other',
  'logo',
  'site_preview',
])

// User role enums - derived from GraphQL schema
export const userRoleEnum = pgEnum(
  'user_role',
  Object.values(UserRole) as [string, ...string[]]
)

// Invoice-related enums - derived from GraphQL schema
export const invoiceStatusEnum = pgEnum(
  'invoice_status',
  Object.values(InvoiceStatus) as [InvoiceStatus, ...InvoiceStatus[]]
)
export const discountTypeEnum = pgEnum(
  'discount_type',
  Object.values(DiscountType) as [DiscountType, ...DiscountType[]]
)
export const sitePlanEnum = pgEnum(
  'site_plan',
  Object.values(SitePlan) as [SitePlan, ...SitePlan[]]
)

// Lead-related enums - derived from GraphQL schema
export const leadKindEnum = pgEnum(
  'lead_kind',
  Object.values(LeadKind) as [LeadKind, ...LeadKind[]]
)
export const leadStatusEnum = pgEnum(
  'lead_status',
  Object.values(LeadStatus) as [LeadStatus, ...LeadStatus[]]
)

// Site editor enums - derived from GraphQL schema
export const siteEditSourceEnum = pgEnum(
  'site_edit_source',
  Object.values(SiteEditSource) as [SiteEditSource, ...SiteEditSource[]]
)
export const siteEditStatusEnum = pgEnum(
  'site_edit_status',
  Object.values(SiteEditStatus) as [SiteEditStatus, ...SiteEditStatus[]]
)
