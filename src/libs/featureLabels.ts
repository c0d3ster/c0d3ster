type FeatureLabel = {
  label: string
  description: string
}

/**
 * Client-safe display copy for each ProjectFeature - shared by the request form's
 * checklist and featurePricing.ts's admin-only pricing map. Keyed by the enum's raw
 * string value (not the enum type itself) so it can be indexed from either the
 * server-side schema enum or the codegen'd client enum, which are structurally
 * distinct TS types despite sharing the same string values.
 */
const featureLabels: Record<string, FeatureLabel> = {
  database: {
    label: 'Database Design & Setup',
    description: 'Schema design, migrations, and database provisioning',
  },
  auth: {
    label: 'Authentication System',
    description: 'User sign-up, sign-in, and session management',
  },
  email: {
    label: 'Email Integration',
    description: 'Contact form and automated email delivery',
  },
  site_design: {
    label: 'Design: Site',
    description:
      "Page or screen layouts, typography, and color system built from the client's existing logo and brand colors, mobile-responsive by default",
  },
  brand_identity: {
    label: 'Design: Brand Identity',
    description:
      'Logo, color palette, and typography selection for clients without existing brand assets',
  },
  custom_ui: {
    label: 'Design: Custom UI & Motion',
    description:
      'Bespoke components, illustrations, and animations beyond standard layouts',
  },
  payment_processing: {
    label: 'Payment Processing',
    description: 'Stripe checkout and payment handling',
  },
  ecommerce_platform_integration: {
    label: 'E-Commerce Platform Integration',
    description:
      'Shopify/WooCommerce setup, inventory sync, and product catalog management',
  },
  cms_integration: {
    label: 'CMS Integration',
    description: 'Content management system setup and integration',
  },
  content_creation: {
    label: 'Content & Photography',
    description:
      'Copywriting, on-site photography, and content population for site pages, distinct from CMS setup itself',
  },
  seo: {
    label: 'SEO Setup',
    description: 'Metadata, sitemap, and search engine optimization',
  },
  analytics: {
    label: 'Analytics Setup',
    description: 'Usage tracking and analytics dashboards',
  },
  deployment: {
    label: 'Deployment & CI/CD Setup',
    description: 'Automated build and deployment pipeline',
  },
  domain_config: {
    label: 'Domain Configuration',
    description: 'DNS setup and custom domain configuration',
  },
  admin_dashboard: {
    label: 'Admin Dashboard',
    description: 'Internal dashboard for managing content and users',
  },
  custom_api: {
    label: 'Custom API Endpoints',
    description:
      "Public or partner-facing API endpoints for external consumption (a companion mobile app, third-party integrations, partner access) - not billed for a web app's own internal backend, which is part of the base build",
  },
  file_uploads: {
    label: 'File Upload System',
    description: 'File storage, upload, and retrieval',
  },
  qa_launch_testing: {
    label: 'QA & Launch Testing',
    description:
      'Hands-on testing across browsers and devices, plus a final review with you before launch',
  },
  maintenance_retainer: {
    label: 'Ongoing Maintenance & Support',
    description: 'Monthly retainer covering updates, bug fixes, and support after launch',
  },
  technical_advisory: {
    label: 'Technical Advisory',
    description: 'Technical consultation and planning session',
  },
  online_booking: {
    label: 'Online Booking',
    description: 'Appointment or reservation scheduling customers can complete on the site',
  },
  live_chat: {
    label: 'Live Chat',
    description: 'Chat or text-messaging widget so visitors can reach the business from the site',
  },
  reviews: {
    label: 'Reviews & Testimonials',
    description: 'Customer reviews pulled from Google or other platforms and shown on the site',
  },
}

/**
 * The server schema enum's runtime values are snake_case ('admin_dashboard'); the
 * codegen'd client enum's are PascalCase ('AdminDashboard') - same member names, two
 * different wire representations. Normalizing to snake_case lets one lookup serve both.
 */
const toSnakeCase = (value: string): string =>
  value.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()

/**
 * Looks up display copy by a feature's raw string value, from either enum. Throws
 * rather than returning undefined - every ProjectFeature member (server or client)
 * must have an entry here, so a missing one means featureLabels is out of sync with
 * the enum.
 */
export const getFeatureLabel = (value: string): FeatureLabel => {
  const entry = featureLabels[toSnakeCase(value)]
  if (!entry) {
    throw new Error(`No feature label defined for "${value}"`)
  }
  return entry
}

/**
 * The note under an invoice line. Only for lines still named after their feature: once an admin
 * rewords one, the stock description may no longer be true.
 */
export const getLineItemNotes = ({
  feature,
  description,
}: {
  feature?: string | null
  description: string
}): string | null => {
  if (!feature) return null
  const entry = getFeatureLabel(feature)
  return entry.label === description ? entry.description : null
}
