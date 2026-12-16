import { ProjectFeature } from '@/graphql/schema'

import { getFeatureLabel } from './featureLabels'

export type FeaturePricing = {
  label: string
  defaultPrice: number
  description: string
}

/**
 * Internal reference data for auto-populating invoice line items (InvoiceService, Phase 3).
 * Default prices sit near the low end of the ranges in docs/INVOICE_BILLING_EPIC.md, since
 * every build starts from a Modernizer-generated site rather than hand-written code. Never expose these to clients - only the admin-set per-invoice
 * price is client-facing. Label/description text lives in featureLabels.ts, which is safe to
 * share with client-facing code; only defaultPrice is admin-only.
 */
export const featurePricing: Record<ProjectFeature, FeaturePricing> = {
  [ProjectFeature.Database]: {
    ...getFeatureLabel(ProjectFeature.Database),
    defaultPrice: 250,
  },
  [ProjectFeature.Auth]: {
    ...getFeatureLabel(ProjectFeature.Auth),
    defaultPrice: 150,
  },
  [ProjectFeature.Email]: {
    ...getFeatureLabel(ProjectFeature.Email),
    defaultPrice: 100,
  },
  [ProjectFeature.SiteDesign]: {
    ...getFeatureLabel(ProjectFeature.SiteDesign),
    defaultPrice: 250,
  },
  [ProjectFeature.BrandIdentity]: {
    ...getFeatureLabel(ProjectFeature.BrandIdentity),
    defaultPrice: 500,
  },
  [ProjectFeature.CustomUi]: {
    ...getFeatureLabel(ProjectFeature.CustomUi),
    defaultPrice: 300,
  },
  [ProjectFeature.PaymentProcessing]: {
    ...getFeatureLabel(ProjectFeature.PaymentProcessing),
    defaultPrice: 250,
  },
  [ProjectFeature.EcommercePlatformIntegration]: {
    ...getFeatureLabel(ProjectFeature.EcommercePlatformIntegration),
    defaultPrice: 750,
  },
  [ProjectFeature.CmsIntegration]: {
    ...getFeatureLabel(ProjectFeature.CmsIntegration),
    defaultPrice: 250,
  },
  [ProjectFeature.ContentCreation]: {
    ...getFeatureLabel(ProjectFeature.ContentCreation),
    defaultPrice: 300,
  },
  [ProjectFeature.Seo]: {
    ...getFeatureLabel(ProjectFeature.Seo),
    defaultPrice: 150,
  },
  [ProjectFeature.Analytics]: {
    ...getFeatureLabel(ProjectFeature.Analytics),
    defaultPrice: 50,
  },
  [ProjectFeature.Deployment]: {
    ...getFeatureLabel(ProjectFeature.Deployment),
    defaultPrice: 50,
  },
  [ProjectFeature.DomainConfig]: {
    ...getFeatureLabel(ProjectFeature.DomainConfig),
    defaultPrice: 25,
  },
  [ProjectFeature.AdminDashboard]: {
    ...getFeatureLabel(ProjectFeature.AdminDashboard),
    defaultPrice: 500,
  },
  [ProjectFeature.CustomApi]: {
    ...getFeatureLabel(ProjectFeature.CustomApi),
    defaultPrice: 200,
  },
  [ProjectFeature.FileUploads]: {
    ...getFeatureLabel(ProjectFeature.FileUploads),
    defaultPrice: 150,
  },
  [ProjectFeature.QaLaunchTesting]: {
    ...getFeatureLabel(ProjectFeature.QaLaunchTesting),
    defaultPrice: 75,
  },
  [ProjectFeature.MaintenanceRetainer]: {
    ...getFeatureLabel(ProjectFeature.MaintenanceRetainer),
    defaultPrice: 50,
  },
  [ProjectFeature.TechnicalAdvisory]: {
    ...getFeatureLabel(ProjectFeature.TechnicalAdvisory),
    defaultPrice: 450,
  },
  [ProjectFeature.OnlineBooking]: {
    ...getFeatureLabel(ProjectFeature.OnlineBooking),
    defaultPrice: 250,
  },
  [ProjectFeature.LiveChat]: {
    ...getFeatureLabel(ProjectFeature.LiveChat),
    defaultPrice: 100,
  },
  [ProjectFeature.Reviews]: {
    ...getFeatureLabel(ProjectFeature.Reviews),
    defaultPrice: 100,
  },
}
