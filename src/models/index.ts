// Re-export for convenience
import { domains } from './domains'
import { files } from './files'
import { invoiceLineItems, invoices } from './invoices'
import { discoveryRuns, leadActivity, leads } from './leads'
import {
  projectCollaborators,
  projectRequests,
  projects,
  statusUpdates,
} from './projects'
import { siteEdits, siteManifests } from './siteEditor'
import { projectSubscriptions } from './subscriptions'
import { users } from './users'

export * from './domains'

// Export all enums
export * from './enums'
export * from './files'
export * from './invoices'
export * from './leads'
export * from './projects'
export * from './siteEditor'
export * from './subscriptions'
// Export all tables
export * from './users'

export const schemas = {
  users,
  projectRequests,
  projects,
  statusUpdates,
  files,
  domains,
  projectCollaborators,
  invoices,
  invoiceLineItems,
  projectSubscriptions,
  discoveryRuns,
  leads,
  leadActivity,
  siteManifests,
  siteEdits,
}
