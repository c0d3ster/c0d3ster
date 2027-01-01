import { vi } from 'vitest'

import { Environment } from '@/graphql/schema'

/**
 * Service mocks for resolver tests
 * Provides comprehensive mocks for all services used by GraphQL resolvers
 */

// Mock UserService
export const createMockUserService = () => ({
  getCurrentUserWithAuth: vi.fn(),
  getCurrentUserWithVerifiedEmails: vi.fn(),
  getOnlyProjectLogo: vi.fn(),
  getUserById: vi.fn(),
  getUserByEmail: vi.fn(),
  getUsers: vi.fn(),
  updateUser: vi.fn(),
  checkPermission: vi.fn(),
})

// Mock ProjectService
export const createMockProjectService = () => ({
  getProjects: vi.fn(),
  getProjectById: vi.fn(),
  getProjectBySlug: vi.fn(),
  getFeaturedProjects: vi.fn(),
  getAvailableProjects: vi.fn(),
  getAssignedProjects: vi.fn(),
  getMyProjects: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  assignProject: vi.fn(),
  updateProjectStatus: vi.fn(),
  getProjectRequestById: vi.fn(),
})

// Mock ProjectRequestService
export const createMockProjectRequestService = () => ({
  getProjectRequests: vi.fn(),
  getProjectRequestById: vi.fn(),
  getMyProjectRequests: vi.fn(),
  createProjectRequest: vi.fn(),
  updateProjectRequest: vi.fn(),
  approveProjectRequest: vi.fn(),
  rejectProjectRequest: vi.fn(),
  getProjectRequestStatusUpdates: vi.fn(),
  createProjectRequestOnBehalf: vi.fn(),
  resendProjectRequestClaimEmail: vi.fn(),
  claimProjectRequest: vi.fn(),
  claimPendingProjectRequestsForUser: vi.fn(),
})

// Mock InvoiceService
export const createMockInvoiceService = () => ({
  getInvoiceById: vi.fn(),
  getInvoiceParties: vi.fn(),
  getProjectInvoices: vi.fn(),
  getClientInvoices: vi.fn(),
  createInvoice: vi.fn(),
  updateInvoice: vi.fn(),
  sendInvoice: vi.fn(),
  markViewed: vi.fn(),
  cancelInvoice: vi.fn(),
  getAllInvoices: vi.fn(),
  getDashboardSummary: vi.fn(),
  getSuggestedLineItems: vi.fn(),
})

// Mock LeadService
export const createMockLeadService = () => ({
  getLeads: vi.fn(),
  getDiscoveryRuns: vi.fn(),
  setLeadStatus: vi.fn(),
  getLead: vi.fn(),
  getLeadActivity: vi.fn(),
  syncFollowUpToCalendar: vi.fn(),
  convertLeadToProjectRequest: vi.fn(),
  sendProjectRequestEmail: vi.fn(),
  getScreenshotUrl: vi.fn(),
})

// Mock SiteEditorService
export const createMockSiteEditorService = () => ({
  getSiteEditor: vi.fn(),
  getEdit: vi.fn(),
  getEdits: vi.fn(),
  saveDraft: vi.fn(),
  publishEdit: vi.fn(),
  discardEdit: vi.fn(),
  revertEdit: vi.fn(),
})

// Mock ProjectInferenceService
export const createMockProjectInferenceService = () => ({
  inferProjectDetails: vi.fn(),
})

// Mock ContactService
export const createMockContactService = () => ({
  submitContactForm: vi.fn(),
})

// Mock FileService
export const createMockFileService = () => ({
  listFiles: vi.fn(),
  getFileMetadata: vi.fn(),
  getProjectFiles: vi.fn(),
  uploadFile: vi.fn(),
  deleteFile: vi.fn(),
  generatePresignedDownloadUrl: vi.fn(),
  createProjectFileRecord: vi.fn(),
  getProjectFileRecordByPath: vi.fn(),
  getProjectFileRecordById: vi.fn(),
  deleteProjectFileRecordsByDescription: vi.fn(),
  deleteProjectFileRecord: vi.fn(),
  generateProjectLogoPresignedUpload: vi.fn(),
  generateProjectFilePresignedUpload: vi.fn(),
  getObjectHeadInfo: vi.fn(),
  getObjectBufferRange: vi.fn(),
  storeProjectRequestImage: vi.fn(),
  getProjectRequestFiles: vi.fn(),
  resolveEnvironment: vi.fn().mockReturnValue(Environment.DEV),
})
