// Type only: the schema pulls in type-graphql, which must stay out of the client bundle
import type { SitePlan } from '@/graphql/schema'

type SiteEditorAccess = {
  canOpen: boolean
  canEditText: boolean
  canReplacePhoto: boolean
  canEditGallery: boolean
  canRequestAiChange: boolean
  canRequestQuote: boolean
}

const noAccess: SiteEditorAccess = {
  canOpen: false,
  canEditText: false,
  canReplacePhoto: false,
  canEditGallery: false,
  canRequestAiChange: false,
  canRequestQuote: false,
}

const fullAccess: SiteEditorAccess = {
  canOpen: true,
  canEditText: true,
  canReplacePhoto: true,
  canEditGallery: true,
  canRequestAiChange: true,
  canRequestQuote: true,
}

const planAccess: Record<string, SiteEditorAccess> = {
  hosted: { ...noAccess, canOpen: true, canRequestQuote: true },
  maintained: { ...fullAccess, canRequestAiChange: false },
  managed: fullAccess,
} satisfies Record<`${SitePlan}`, SiteEditorAccess>

type SiteEditorViewer = {
  // The plan on the project's live subscription, if it has one
  plan?: string | null
  isAdmin?: boolean
}

/**
 * What someone can do in the site editor. Takes the plan from the server enum ('hosted') or the
 * codegen'd client enum ('Hosted'). Only covers the plan: the caller still has to check that the
 * user is the project's client or an admin.
 */
export const getSiteEditorAccess = ({
  plan,
  isAdmin = false,
}: SiteEditorViewer): SiteEditorAccess => {
  if (isAdmin) return fullAccess
  if (!plan) return noAccess
  return planAccess[plan.toLowerCase()] ?? noAccess
}
