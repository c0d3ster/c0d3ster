import { gql } from '@apollo/client';
import * as ApolloReactHooks from '@apollo/client/react';

export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
const defaultOptions = {} as const;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  DateTimeISO: { input: any; output: any; }
};

export type ApproveProjectRequestInput = {
  readonly budget?: InputMaybe<Scalars['Float']['input']>;
  readonly estimatedCompletionDate?: InputMaybe<Scalars['String']['input']>;
  readonly internalNotes?: InputMaybe<Scalars['String']['input']>;
  readonly priority?: InputMaybe<ProjectPriority>;
  readonly startDate?: InputMaybe<Scalars['String']['input']>;
  readonly techStack?: InputMaybe<ReadonlyArray<Scalars['String']['input']>>;
};

/** Result of sending a lead follow up to Google Calendar */
export enum CalendarSyncStatus {
  Failed = 'Failed',
  NeedsAccess = 'NeedsAccess',
  NotConnected = 'NotConnected',
  Synced = 'Synced'
}

export type ClaimProjectRequestResult = {
  readonly __typename?: 'ClaimProjectRequestResult';
  readonly errorCode?: Maybe<Scalars['String']['output']>;
  readonly projectRequestId?: Maybe<Scalars['ID']['output']>;
};

export type ContactFormInput = {
  readonly email: Scalars['String']['input'];
  readonly message: Scalars['String']['input'];
  readonly name: Scalars['String']['input'];
  readonly subject: Scalars['String']['input'];
};

export type ContactFormSubmission = {
  readonly __typename?: 'ContactFormSubmission';
  readonly email: Scalars['String']['output'];
  readonly id: Scalars['ID']['output'];
  readonly message: Scalars['String']['output'];
  readonly name: Scalars['String']['output'];
  readonly subject: Scalars['String']['output'];
  readonly submittedAt: Scalars['String']['output'];
};

export type CreateInvoiceInput = {
  readonly balanceDueDate?: InputMaybe<Scalars['String']['input']>;
  readonly depositDueDate?: InputMaybe<Scalars['String']['input']>;
  readonly depositPercent?: InputMaybe<Scalars['Int']['input']>;
  readonly discountLabel?: InputMaybe<Scalars['String']['input']>;
  readonly discountType?: InputMaybe<DiscountType>;
  readonly discountValue?: InputMaybe<Scalars['Float']['input']>;
  readonly lineItems?: InputMaybe<ReadonlyArray<InvoiceLineItemInput>>;
  readonly notes?: InputMaybe<Scalars['String']['input']>;
  readonly paymentInstructions?: InputMaybe<Scalars['String']['input']>;
  readonly plan?: InputMaybe<SitePlan>;
  readonly planMonthlyPrice?: InputMaybe<Scalars['Float']['input']>;
  readonly planStartDate?: InputMaybe<Scalars['String']['input']>;
  readonly projectId: Scalars['ID']['input'];
  readonly taxRate?: InputMaybe<Scalars['Float']['input']>;
};

export type CreateProjectRequestInput = {
  readonly additionalInfo?: InputMaybe<Scalars['String']['input']>;
  readonly budget?: InputMaybe<Scalars['Float']['input']>;
  readonly contactPreference?: InputMaybe<Scalars['String']['input']>;
  readonly description: Scalars['String']['input'];
  readonly features?: InputMaybe<ReadonlyArray<ProjectFeature>>;
  readonly overview?: InputMaybe<Scalars['String']['input']>;
  readonly projectName: Scalars['String']['input'];
  readonly projectType: ProjectType;
  readonly timeline?: InputMaybe<Scalars['String']['input']>;
  readonly title?: InputMaybe<Scalars['String']['input']>;
};

export type CreateProjectRequestOnBehalfInput = {
  readonly additionalInfo?: InputMaybe<Scalars['String']['input']>;
  readonly budget?: InputMaybe<Scalars['Float']['input']>;
  readonly clientEmail: Scalars['String']['input'];
  readonly contactPreference?: InputMaybe<Scalars['String']['input']>;
  readonly description: Scalars['String']['input'];
  readonly features?: InputMaybe<ReadonlyArray<ProjectFeature>>;
  readonly overview?: InputMaybe<Scalars['String']['input']>;
  readonly projectName: Scalars['String']['input'];
  readonly projectType: ProjectType;
  readonly timeline?: InputMaybe<Scalars['String']['input']>;
  readonly title?: InputMaybe<Scalars['String']['input']>;
};

/** How an invoice discount value is applied */
export enum DiscountType {
  Flat = 'Flat',
  Percentage = 'Percentage'
}

export type DiscoveryRun = {
  readonly __typename?: 'DiscoveryRun';
  readonly city?: Maybe<Scalars['String']['output']>;
  readonly costUsd?: Maybe<Scalars['Float']['output']>;
  readonly createdAt: Scalars['String']['output'];
  readonly deadSiteCount: Scalars['Int']['output'];
  readonly externalRunId: Scalars['String']['output'];
  readonly filteredCount: Scalars['Int']['output'];
  readonly foundCount: Scalars['Int']['output'];
  readonly greenfieldCount: Scalars['Int']['output'];
  readonly id: Scalars['ID']['output'];
  readonly leadCount: Scalars['Int']['output'];
  readonly maybeCount: Scalars['Int']['output'];
  readonly maybeThreshold: Scalars['Int']['output'];
  readonly parkedDomainCount: Scalars['Int']['output'];
  readonly pitchCount: Scalars['Int']['output'];
  readonly pitchThreshold: Scalars['Int']['output'];
  readonly ranAt: Scalars['String']['output'];
  readonly schemaVersion: Scalars['Int']['output'];
  readonly skippedKnownCount: Scalars['Int']['output'];
  readonly socialPageCount: Scalars['Int']['output'];
  readonly state?: Maybe<Scalars['String']['output']>;
  readonly truncatedQueries: ReadonlyArray<Scalars['String']['output']>;
  readonly unreachableCount: Scalars['Int']['output'];
};

/** Environment for file storage */
export enum Environment {
  Dev = 'DEV',
  Prod = 'PROD'
}

export type File = {
  readonly __typename?: 'File';
  readonly caption?: Maybe<Scalars['String']['output']>;
  readonly contentType: Scalars['String']['output'];
  readonly downloadUrl?: Maybe<Scalars['String']['output']>;
  readonly environment: Environment;
  readonly fileName: Scalars['String']['output'];
  readonly fileSize: Scalars['Float']['output'];
  readonly id: Scalars['ID']['output'];
  readonly key: Scalars['String']['output'];
  readonly originalFileName: Scalars['String']['output'];
  readonly placement?: Maybe<FilePlacement>;
  readonly project?: Maybe<Scalars['String']['output']>;
  readonly projectId?: Maybe<Scalars['ID']['output']>;
  readonly projectRequestId?: Maybe<Scalars['ID']['output']>;
  readonly uploadedAt: Scalars['String']['output'];
  readonly uploadedBy?: Maybe<Scalars['String']['output']>;
  readonly uploadedById?: Maybe<Scalars['ID']['output']>;
};

export type FileFilterInput = {
  readonly contentType?: InputMaybe<Scalars['String']['input']>;
  readonly environment?: InputMaybe<Environment>;
  readonly projectId?: InputMaybe<Scalars['ID']['input']>;
  readonly userId?: InputMaybe<Scalars['ID']['input']>;
};

/** Where an uploaded project file should be displayed */
export enum FilePlacement {
  Document = 'Document',
  Gallery = 'Gallery',
  Hero = 'Hero',
  Logo = 'Logo',
  Other = 'Other',
  SitePreview = 'SitePreview'
}

export type FileUploadMetadata = {
  readonly __typename?: 'FileUploadMetadata';
  readonly contentType: Scalars['String']['output'];
  readonly environment: Environment;
  readonly fileName: Scalars['String']['output'];
  readonly fileSize: Scalars['Int']['output'];
  readonly key: Scalars['String']['output'];
  readonly originalFileName: Scalars['String']['output'];
  readonly uploadedAt: Scalars['DateTimeISO']['output'];
};

export type Invoice = {
  readonly __typename?: 'Invoice';
  readonly balanceDueDate?: Maybe<Scalars['String']['output']>;
  readonly clientEmail: Scalars['String']['output'];
  readonly clientId: Scalars['ID']['output'];
  readonly clientName: Scalars['String']['output'];
  readonly createdAt: Scalars['String']['output'];
  readonly depositAmount: Scalars['Float']['output'];
  readonly depositDueDate?: Maybe<Scalars['String']['output']>;
  readonly depositPercent?: Maybe<Scalars['Int']['output']>;
  readonly discountAmount?: Maybe<Scalars['Float']['output']>;
  readonly discountLabel?: Maybe<Scalars['String']['output']>;
  readonly discountType?: Maybe<DiscountType>;
  readonly discountValue?: Maybe<Scalars['Float']['output']>;
  readonly id: Scalars['ID']['output'];
  readonly invoiceNumber: Scalars['String']['output'];
  readonly lineItems: ReadonlyArray<InvoiceLineItem>;
  readonly notes?: Maybe<Scalars['String']['output']>;
  readonly paidAmount: Scalars['Float']['output'];
  readonly paidAt?: Maybe<Scalars['String']['output']>;
  readonly paymentInstructions?: Maybe<Scalars['String']['output']>;
  readonly plan?: Maybe<SitePlan>;
  readonly planMonthlyPrice?: Maybe<Scalars['Float']['output']>;
  readonly planStartDate?: Maybe<Scalars['String']['output']>;
  readonly projectDetails: InvoiceProjectDetails;
  readonly projectId: Scalars['ID']['output'];
  readonly projectName: Scalars['String']['output'];
  readonly sentAt?: Maybe<Scalars['String']['output']>;
  readonly status: InvoiceStatus;
  readonly subscription?: Maybe<InvoiceSubscription>;
  readonly subtotal: Scalars['Float']['output'];
  readonly taxAmount: Scalars['Float']['output'];
  readonly taxRate: Scalars['Float']['output'];
  readonly totalAmount: Scalars['Float']['output'];
  readonly updatedAt: Scalars['String']['output'];
  readonly viewedAt?: Maybe<Scalars['String']['output']>;
};

export type InvoiceDashboardSummary = {
  readonly __typename?: 'InvoiceDashboardSummary';
  readonly outstandingAmount: Scalars['Float']['output'];
  readonly outstandingCount: Scalars['Int']['output'];
  readonly overdueCount: Scalars['Int']['output'];
  readonly paidThisMonthAmount: Scalars['Float']['output'];
};

export type InvoiceLineItem = {
  readonly __typename?: 'InvoiceLineItem';
  readonly description: Scalars['String']['output'];
  readonly feature?: Maybe<ProjectFeature>;
  readonly id: Scalars['ID']['output'];
  readonly invoiceId: Scalars['ID']['output'];
  readonly quantity: Scalars['Float']['output'];
  readonly sortOrder: Scalars['Int']['output'];
  readonly total: Scalars['Float']['output'];
  readonly unitPrice: Scalars['Float']['output'];
};

export type InvoiceLineItemInput = {
  readonly description: Scalars['String']['input'];
  readonly feature?: InputMaybe<ProjectFeature>;
  readonly quantity?: InputMaybe<Scalars['Float']['input']>;
  readonly unitPrice: Scalars['Float']['input'];
};

export type InvoiceProjectDetails = {
  readonly __typename?: 'InvoiceProjectDetails';
  readonly logoUrl?: Maybe<Scalars['String']['output']>;
  readonly overview?: Maybe<Scalars['String']['output']>;
  readonly projectType: ProjectType;
  readonly sitePreviewUrl?: Maybe<Scalars['String']['output']>;
  readonly timeline?: Maybe<Scalars['String']['output']>;
};

/** Status of an invoice */
export enum InvoiceStatus {
  Cancelled = 'Cancelled',
  Draft = 'Draft',
  Paid = 'Paid',
  PartiallyPaid = 'PartiallyPaid',
  Sent = 'Sent',
  Viewed = 'Viewed'
}

export type InvoiceSubscription = {
  readonly __typename?: 'InvoiceSubscription';
  readonly cancelAtPeriodEnd: Scalars['Boolean']['output'];
  readonly currentPeriodEnd?: Maybe<Scalars['String']['output']>;
  readonly status: Scalars['String']['output'];
};

export type Lead = {
  readonly __typename?: 'Lead';
  readonly address?: Maybe<Scalars['String']['output']>;
  readonly city?: Maybe<Scalars['String']['output']>;
  readonly createdAt: Scalars['String']['output'];
  readonly detectedFeatures?: Maybe<ReadonlyArray<ProjectFeature>>;
  readonly email?: Maybe<Scalars['String']['output']>;
  readonly firstSeenRunId: Scalars['ID']['output'];
  readonly followUpAt?: Maybe<Scalars['String']['output']>;
  readonly followUpEventUrl?: Maybe<Scalars['String']['output']>;
  readonly hasLogo?: Maybe<Scalars['Boolean']['output']>;
  readonly id: Scalars['ID']['output'];
  readonly kind: LeadKind;
  readonly lastSeenRunId: Scalars['ID']['output'];
  readonly latitude?: Maybe<Scalars['Float']['output']>;
  readonly longitude?: Maybe<Scalars['Float']['output']>;
  readonly name: Scalars['String']['output'];
  readonly notes?: Maybe<Scalars['String']['output']>;
  readonly phone?: Maybe<Scalars['String']['output']>;
  readonly pitch?: Maybe<Scalars['Boolean']['output']>;
  readonly placeId: Scalars['String']['output'];
  readonly previousScore?: Maybe<Scalars['Float']['output']>;
  readonly projectRequestId?: Maybe<Scalars['ID']['output']>;
  readonly rating?: Maybe<Scalars['Float']['output']>;
  readonly reviewCount: Scalars['Int']['output'];
  readonly score?: Maybe<Scalars['Float']['output']>;
  readonly screenshotFileId?: Maybe<Scalars['ID']['output']>;
  readonly screenshotUrl?: Maybe<Scalars['String']['output']>;
  readonly signals?: Maybe<LeadSignals>;
  readonly siteContent?: Maybe<LeadSiteContent>;
  readonly state?: Maybe<Scalars['String']['output']>;
  readonly status: LeadStatus;
  readonly updatedAt: Scalars['String']['output'];
  readonly url?: Maybe<Scalars['String']['output']>;
  readonly vertical?: Maybe<Scalars['String']['output']>;
};

export type LeadActivityEntry = {
  readonly __typename?: 'LeadActivityEntry';
  readonly createdAt: Scalars['String']['output'];
  readonly followUpAt?: Maybe<Scalars['String']['output']>;
  readonly id: Scalars['ID']['output'];
  readonly note?: Maybe<Scalars['String']['output']>;
  readonly status: LeadStatus;
};

export type LeadBrandColors = {
  readonly __typename?: 'LeadBrandColors';
  readonly accent?: Maybe<Scalars['String']['output']>;
  readonly background?: Maybe<Scalars['String']['output']>;
  readonly primary: Scalars['String']['output'];
  readonly secondary?: Maybe<Scalars['String']['output']>;
  readonly text?: Maybe<Scalars['String']['output']>;
};

export type LeadConversionImageInput = {
  readonly placement: FilePlacement;
  readonly url: Scalars['String']['input'];
};

export type LeadConversionResult = {
  readonly __typename?: 'LeadConversionResult';
  readonly failedImageUrls: ReadonlyArray<Scalars['String']['output']>;
  readonly lead: Lead;
};

export type LeadFilter = {
  readonly kind?: InputMaybe<LeadKind>;
  readonly notVisited?: InputMaybe<Scalars['Boolean']['input']>;
  readonly runId?: InputMaybe<Scalars['ID']['input']>;
  readonly scoreMax?: InputMaybe<Scalars['Float']['input']>;
  readonly scoreMin?: InputMaybe<Scalars['Float']['input']>;
  readonly status?: InputMaybe<ReadonlyArray<LeadStatus>>;
  readonly vertical?: InputMaybe<Scalars['String']['input']>;
};

export type LeadFollowUpResult = {
  readonly __typename?: 'LeadFollowUpResult';
  readonly calendarStatus: CalendarSyncStatus;
  readonly lead: Lead;
};

/** How a discovered lead was classified by its latest run */
export enum LeadKind {
  DeadSite = 'DeadSite',
  Greenfield = 'Greenfield',
  ParkedDomain = 'ParkedDomain',
  Scored = 'Scored',
  SocialPage = 'SocialPage',
  Unreachable = 'Unreachable'
}

export type LeadSignals = {
  readonly __typename?: 'LeadSignals';
  readonly accessibility?: Maybe<Scalars['Float']['output']>;
  readonly bestPractices?: Maybe<Scalars['Float']['output']>;
  readonly code?: Maybe<Scalars['Float']['output']>;
  readonly performance?: Maybe<Scalars['Float']['output']>;
  readonly seo?: Maybe<Scalars['Float']['output']>;
  readonly staticV2?: Maybe<Scalars['Float']['output']>;
  readonly visual?: Maybe<Scalars['Float']['output']>;
};

export type LeadSiteContent = {
  readonly __typename?: 'LeadSiteContent';
  readonly about?: Maybe<Scalars['String']['output']>;
  readonly brandColors?: Maybe<LeadBrandColors>;
  readonly description?: Maybe<Scalars['String']['output']>;
  readonly headline?: Maybe<Scalars['String']['output']>;
  readonly heroCandidates: ReadonlyArray<Scalars['String']['output']>;
  readonly hours?: Maybe<Scalars['String']['output']>;
  readonly images: ReadonlyArray<LeadSiteImage>;
  readonly logoUrl?: Maybe<Scalars['String']['output']>;
  readonly siteName: Scalars['String']['output'];
  readonly socials: ReadonlyArray<LeadSiteSocial>;
  readonly tagline?: Maybe<Scalars['String']['output']>;
};

export type LeadSiteImage = {
  readonly __typename?: 'LeadSiteImage';
  readonly alt?: Maybe<Scalars['String']['output']>;
  readonly kind: Scalars['String']['output'];
  readonly url: Scalars['String']['output'];
};

export type LeadSiteSocial = {
  readonly __typename?: 'LeadSiteSocial';
  readonly platform: Scalars['String']['output'];
  readonly url: Scalars['String']['output'];
};

/** Outreach status of a lead */
export enum LeadStatus {
  DoNotContact = 'DoNotContact',
  FollowUp = 'FollowUp',
  Invalid = 'Invalid',
  New = 'New',
  NotInterested = 'NotInterested',
  Pass = 'Pass',
  Pitched = 'Pitched',
  RequestSent = 'RequestSent',
  Visited = 'Visited',
  Won = 'Won'
}

export type Mutation = {
  readonly __typename?: 'Mutation';
  readonly approveProjectRequest: Scalars['String']['output'];
  readonly assignProject: Project;
  readonly cancelInvoice: Invoice;
  readonly claimProjectRequest: ClaimProjectRequestResult;
  readonly convertLeadToProjectRequest: LeadConversionResult;
  readonly createInvoice: Invoice;
  readonly createProjectRequest: ProjectRequest;
  readonly createProjectRequestOnBehalf: ProjectRequest;
  readonly deleteFile: Scalars['Boolean']['output'];
  readonly discardSiteEdit: SiteEdit;
  readonly finalizeProjectFileUpload: File;
  readonly finalizeProjectLogoUpload: Scalars['String']['output'];
  readonly inferProjectDetails: ProjectInferenceSuggestion;
  readonly markInvoiceViewed: Invoice;
  readonly provisionProjectRepo: Project;
  readonly publishSiteEdit: SiteEdit;
  readonly rejectProjectRequest: Scalars['String']['output'];
  readonly requestProjectFileUpload: ProjectFileUploadResult;
  readonly requestProjectLogoUpload: ProjectLogoUploadResult;
  readonly resendProjectRequestClaimEmail: Scalars['Boolean']['output'];
  readonly revertSiteEdit: SiteEdit;
  readonly saveSiteDraft: SiteEdit;
  readonly scheduleLeadFollowUp: LeadFollowUpResult;
  readonly sendInvoice: Invoice;
  readonly sendProjectRequestEmail: Lead;
  readonly setLeadStatus: Lead;
  readonly submitContactForm: ContactFormSubmission;
  readonly syncLeadFollowUp: LeadFollowUpResult;
  readonly updateInvoice: Invoice;
  readonly updateProject: Project;
  readonly updateProjectRequest: ProjectRequest;
  readonly updateProjectRequestStatus: ProjectRequest;
  readonly updateProjectStatus: StatusUpdate;
  readonly updateUser: User;
};


export type MutationApproveProjectRequestArgs = {
  id: Scalars['ID']['input'];
  input?: InputMaybe<ApproveProjectRequestInput>;
};


export type MutationAssignProjectArgs = {
  developerId: Scalars['ID']['input'];
  projectId: Scalars['ID']['input'];
};


export type MutationCancelInvoiceArgs = {
  id: Scalars['ID']['input'];
};


export type MutationClaimProjectRequestArgs = {
  token: Scalars['String']['input'];
};


export type MutationConvertLeadToProjectRequestArgs = {
  images: ReadonlyArray<LeadConversionImageInput>;
  leadId: Scalars['ID']['input'];
};


export type MutationCreateInvoiceArgs = {
  input: CreateInvoiceInput;
};


export type MutationCreateProjectRequestArgs = {
  input: CreateProjectRequestInput;
};


export type MutationCreateProjectRequestOnBehalfArgs = {
  input: CreateProjectRequestOnBehalfInput;
};


export type MutationDeleteFileArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDiscardSiteEditArgs = {
  id: Scalars['ID']['input'];
};


export type MutationFinalizeProjectFileUploadArgs = {
  caption?: InputMaybe<Scalars['String']['input']>;
  key: Scalars['String']['input'];
  placement?: InputMaybe<FilePlacement>;
  projectId: Scalars['ID']['input'];
};


export type MutationFinalizeProjectLogoUploadArgs = {
  key: Scalars['String']['input'];
  projectId: Scalars['ID']['input'];
};


export type MutationInferProjectDetailsArgs = {
  input: ProjectInferenceInput;
};


export type MutationMarkInvoiceViewedArgs = {
  id: Scalars['ID']['input'];
};


export type MutationProvisionProjectRepoArgs = {
  projectId: Scalars['ID']['input'];
};


export type MutationPublishSiteEditArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRejectProjectRequestArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRequestProjectFileUploadArgs = {
  contentType: Scalars['String']['input'];
  fileName: Scalars['String']['input'];
  fileSize: Scalars['Int']['input'];
  projectId: Scalars['ID']['input'];
};


export type MutationRequestProjectLogoUploadArgs = {
  contentType: Scalars['String']['input'];
  fileName: Scalars['String']['input'];
  fileSize: Scalars['Int']['input'];
  projectId: Scalars['ID']['input'];
};


export type MutationResendProjectRequestClaimEmailArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRevertSiteEditArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSaveSiteDraftArgs = {
  changes: ReadonlyArray<SiteChangeInput>;
  commitSha: Scalars['String']['input'];
  draftUpdatedAt?: InputMaybe<Scalars['String']['input']>;
  projectId: Scalars['ID']['input'];
};


export type MutationScheduleLeadFollowUpArgs = {
  followUpAt: Scalars['String']['input'];
  leadId: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  timeZone: Scalars['String']['input'];
};


export type MutationSendInvoiceArgs = {
  id: Scalars['ID']['input'];
};


export type MutationSendProjectRequestEmailArgs = {
  email?: InputMaybe<Scalars['String']['input']>;
  leadId: Scalars['ID']['input'];
};


export type MutationSetLeadStatusArgs = {
  leadId: Scalars['ID']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
  status: LeadStatus;
};


export type MutationSubmitContactFormArgs = {
  input: ContactFormInput;
};


export type MutationSyncLeadFollowUpArgs = {
  leadId: Scalars['ID']['input'];
  timeZone: Scalars['String']['input'];
};


export type MutationUpdateInvoiceArgs = {
  id: Scalars['ID']['input'];
  input: UpdateInvoiceInput;
};


export type MutationUpdateProjectArgs = {
  id: Scalars['ID']['input'];
  input: UpdateProjectInput;
};


export type MutationUpdateProjectRequestArgs = {
  id: Scalars['ID']['input'];
  input: CreateProjectRequestInput;
};


export type MutationUpdateProjectRequestStatusArgs = {
  id: Scalars['ID']['input'];
  status: Scalars['String']['input'];
};


export type MutationUpdateProjectStatusArgs = {
  id: Scalars['ID']['input'];
  isClientVisible?: InputMaybe<Scalars['Boolean']['input']>;
  progressPercentage?: InputMaybe<Scalars['Float']['input']>;
  status: Scalars['String']['input'];
  updateMessage?: InputMaybe<Scalars['String']['input']>;
};


export type MutationUpdateUserArgs = {
  id: Scalars['ID']['input'];
  input: UpdateUserInput;
};

export type Project = {
  readonly __typename?: 'Project';
  readonly actualCompletionDate?: Maybe<Scalars['String']['output']>;
  readonly budget?: Maybe<Scalars['Float']['output']>;
  readonly client?: Maybe<User>;
  readonly clientId: Scalars['ID']['output'];
  readonly collaborators?: Maybe<ReadonlyArray<ProjectCollaborator>>;
  readonly createdAt: Scalars['String']['output'];
  readonly description: Scalars['String']['output'];
  readonly developer?: Maybe<User>;
  readonly developerId?: Maybe<Scalars['ID']['output']>;
  readonly estimatedCompletionDate?: Maybe<Scalars['String']['output']>;
  readonly featured: Scalars['Boolean']['output'];
  readonly features?: Maybe<ReadonlyArray<ProjectFeature>>;
  readonly id: Scalars['ID']['output'];
  readonly internalNotes?: Maybe<Scalars['String']['output']>;
  readonly liveUrl?: Maybe<Scalars['String']['output']>;
  readonly logo?: Maybe<Scalars['String']['output']>;
  readonly overview?: Maybe<Scalars['String']['output']>;
  readonly priority?: Maybe<ProjectPriority>;
  readonly progressPercentage?: Maybe<Scalars['Float']['output']>;
  readonly projectName: Scalars['String']['output'];
  readonly projectRequest?: Maybe<ProjectRequest>;
  readonly projectType: ProjectType;
  readonly repositoryUrl?: Maybe<Scalars['String']['output']>;
  readonly requestId?: Maybe<Scalars['ID']['output']>;
  readonly sitePreviewUrl?: Maybe<Scalars['String']['output']>;
  readonly stagingUrl?: Maybe<Scalars['String']['output']>;
  readonly startDate?: Maybe<Scalars['String']['output']>;
  readonly status: ProjectStatus;
  readonly statusUpdates?: Maybe<ReadonlyArray<StatusUpdate>>;
  readonly techStack?: Maybe<ReadonlyArray<Scalars['String']['output']>>;
  readonly title?: Maybe<Scalars['String']['output']>;
  readonly updatedAt: Scalars['String']['output'];
};

export type ProjectCollaborator = {
  readonly __typename?: 'ProjectCollaborator';
  readonly id: Scalars['ID']['output'];
  readonly joinedAt: Scalars['String']['output'];
  readonly role: Scalars['String']['output'];
  readonly user?: Maybe<User>;
  readonly userId?: Maybe<Scalars['ID']['output']>;
};

/** Infrastructure feature required by a project */
export enum ProjectFeature {
  AdminDashboard = 'AdminDashboard',
  Analytics = 'Analytics',
  Auth = 'Auth',
  BrandIdentity = 'BrandIdentity',
  CmsIntegration = 'CmsIntegration',
  ContentCreation = 'ContentCreation',
  CustomApi = 'CustomApi',
  CustomUi = 'CustomUi',
  Database = 'Database',
  Deployment = 'Deployment',
  DomainConfig = 'DomainConfig',
  EcommercePlatformIntegration = 'EcommercePlatformIntegration',
  Email = 'Email',
  FileUploads = 'FileUploads',
  LiveChat = 'LiveChat',
  MaintenanceRetainer = 'MaintenanceRetainer',
  OnlineBooking = 'OnlineBooking',
  PaymentProcessing = 'PaymentProcessing',
  QaLaunchTesting = 'QaLaunchTesting',
  Reviews = 'Reviews',
  Seo = 'Seo',
  SiteDesign = 'SiteDesign',
  TechnicalAdvisory = 'TechnicalAdvisory'
}

export type ProjectFileUploadResult = {
  readonly __typename?: 'ProjectFileUploadResult';
  readonly key: Scalars['String']['output'];
  readonly metadata: FileUploadMetadata;
  readonly projectId: Scalars['ID']['output'];
  readonly uploadUrl: Scalars['String']['output'];
};

export type ProjectFilter = {
  readonly clientId?: InputMaybe<Scalars['String']['input']>;
  readonly developerId?: InputMaybe<Scalars['String']['input']>;
  readonly priority?: InputMaybe<ProjectPriority>;
  readonly projectType?: InputMaybe<ProjectType>;
  readonly status?: InputMaybe<ProjectStatus>;
};

export type ProjectInferenceInput = {
  readonly description: Scalars['String']['input'];
  readonly projectName: Scalars['String']['input'];
};

export type ProjectInferenceSuggestion = {
  readonly __typename?: 'ProjectInferenceSuggestion';
  readonly features: ReadonlyArray<ProjectFeature>;
  readonly overview: Scalars['String']['output'];
  readonly projectType: ProjectType;
  readonly title: Scalars['String']['output'];
};

export type ProjectLogoUploadResult = {
  readonly __typename?: 'ProjectLogoUploadResult';
  readonly key: Scalars['String']['output'];
  readonly metadata: FileUploadMetadata;
  readonly projectId: Scalars['ID']['output'];
  readonly uploadUrl: Scalars['String']['output'];
};

/** Priority level of a project */
export enum ProjectPriority {
  High = 'High',
  Low = 'Low',
  Medium = 'Medium',
  Urgent = 'Urgent'
}

export type ProjectRequest = {
  readonly __typename?: 'ProjectRequest';
  readonly additionalInfo?: Maybe<Scalars['String']['output']>;
  readonly budget?: Maybe<Scalars['Float']['output']>;
  readonly claimedAt?: Maybe<Scalars['String']['output']>;
  readonly contactEmail?: Maybe<Scalars['String']['output']>;
  readonly contactPreference?: Maybe<Scalars['String']['output']>;
  readonly createdAt: Scalars['String']['output'];
  readonly description: Scalars['String']['output'];
  readonly features?: Maybe<ReadonlyArray<ProjectFeature>>;
  readonly id: Scalars['ID']['output'];
  readonly overview?: Maybe<Scalars['String']['output']>;
  readonly projectName: Scalars['String']['output'];
  readonly projectType: ProjectType;
  readonly reviewer?: Maybe<User>;
  readonly reviewerId?: Maybe<Scalars['ID']['output']>;
  readonly status: ProjectStatus;
  readonly statusUpdates: ReadonlyArray<StatusUpdate>;
  readonly timeline?: Maybe<Scalars['String']['output']>;
  readonly title?: Maybe<Scalars['String']['output']>;
  readonly updatedAt: Scalars['String']['output'];
  readonly user?: Maybe<User>;
  readonly userId?: Maybe<Scalars['ID']['output']>;
};

export type ProjectRequestFilter = {
  readonly projectName?: InputMaybe<Scalars['String']['input']>;
  readonly projectType?: InputMaybe<ProjectType>;
  readonly reviewerId?: InputMaybe<Scalars['String']['input']>;
  readonly status?: InputMaybe<Scalars['String']['input']>;
  readonly userId?: InputMaybe<Scalars['String']['input']>;
};

/** Status of a project */
export enum ProjectStatus {
  Approved = 'Approved',
  Cancelled = 'Cancelled',
  Completed = 'Completed',
  InProgress = 'InProgress',
  InReview = 'InReview',
  InTesting = 'InTesting',
  Live = 'Live',
  ReadyForLaunch = 'ReadyForLaunch',
  Requested = 'Requested'
}

export type ProjectSummary = {
  readonly __typename?: 'ProjectSummary';
  readonly activeProjects: Scalars['Float']['output'];
  readonly completedProjects: Scalars['Float']['output'];
  readonly inReviewRequests: Scalars['Float']['output'];
  readonly pendingReviewRequests: Scalars['Float']['output'];
  readonly totalProjects: Scalars['Float']['output'];
  readonly totalRequests: Scalars['Float']['output'];
};

/** Type of project */
export enum ProjectType {
  Api = 'Api',
  Consultation = 'Consultation',
  ECommerce = 'ECommerce',
  Maintenance = 'Maintenance',
  MobileApp = 'MobileApp',
  Other = 'Other',
  WebApp = 'WebApp',
  Website = 'Website'
}

export type Query = {
  readonly __typename?: 'Query';
  readonly discoveryRuns: ReadonlyArray<DiscoveryRun>;
  readonly featuredProjects: ReadonlyArray<Project>;
  readonly file?: Maybe<File>;
  readonly files: ReadonlyArray<File>;
  readonly getAllInvoices: ReadonlyArray<Invoice>;
  readonly getInvoice?: Maybe<Invoice>;
  readonly getMyInvoices: ReadonlyArray<Invoice>;
  readonly getProjectInvoices: ReadonlyArray<Invoice>;
  readonly invoiceDashboardSummary: InvoiceDashboardSummary;
  readonly lead: Lead;
  readonly leadActivity: ReadonlyArray<LeadActivityEntry>;
  readonly leads: ReadonlyArray<Lead>;
  readonly me?: Maybe<User>;
  readonly myDashboard: UserDashboard;
  readonly project?: Maybe<Project>;
  readonly projectBySlug?: Maybe<Project>;
  readonly projectFiles: ReadonlyArray<File>;
  readonly projectRequest?: Maybe<ProjectRequest>;
  readonly projectRequestFiles: ReadonlyArray<File>;
  readonly projectRequests: ReadonlyArray<ProjectRequest>;
  readonly projects: ReadonlyArray<Project>;
  readonly siteEdit: SiteEdit;
  readonly siteEditor: SiteEditor;
  readonly siteEdits: ReadonlyArray<SiteEdit>;
  readonly suggestedInvoiceLineItems: ReadonlyArray<SuggestedInvoiceLineItem>;
  readonly suggestedInvoicePlan?: Maybe<SitePlan>;
  readonly user?: Maybe<User>;
  readonly userFiles: ReadonlyArray<File>;
  readonly users: ReadonlyArray<User>;
};


export type QueryFeaturedProjectsArgs = {
  userEmail?: InputMaybe<Scalars['String']['input']>;
};


export type QueryFileArgs = {
  key: Scalars['String']['input'];
};


export type QueryFilesArgs = {
  filter?: InputMaybe<FileFilterInput>;
};


export type QueryGetAllInvoicesArgs = {
  overdue?: InputMaybe<Scalars['Boolean']['input']>;
  status?: InputMaybe<InvoiceStatus>;
};


export type QueryGetInvoiceArgs = {
  id: Scalars['ID']['input'];
};


export type QueryGetProjectInvoicesArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryLeadArgs = {
  leadId: Scalars['ID']['input'];
};


export type QueryLeadActivityArgs = {
  leadId: Scalars['ID']['input'];
};


export type QueryLeadsArgs = {
  filter?: InputMaybe<LeadFilter>;
};


export type QueryProjectArgs = {
  id: Scalars['ID']['input'];
};


export type QueryProjectBySlugArgs = {
  slug: Scalars['String']['input'];
};


export type QueryProjectFilesArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryProjectRequestArgs = {
  id: Scalars['ID']['input'];
};


export type QueryProjectRequestFilesArgs = {
  projectRequestId: Scalars['ID']['input'];
};


export type QueryProjectRequestsArgs = {
  filter?: InputMaybe<ProjectRequestFilter>;
};


export type QueryProjectsArgs = {
  filter?: InputMaybe<ProjectFilter>;
  userEmail?: InputMaybe<Scalars['String']['input']>;
};


export type QuerySiteEditArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySiteEditorArgs = {
  projectId: Scalars['ID']['input'];
};


export type QuerySiteEditsArgs = {
  projectId: Scalars['ID']['input'];
};


export type QuerySuggestedInvoiceLineItemsArgs = {
  projectId: Scalars['ID']['input'];
};


export type QuerySuggestedInvoicePlanArgs = {
  projectId: Scalars['ID']['input'];
};


export type QueryUserArgs = {
  id: Scalars['ID']['input'];
};


export type QueryUserFilesArgs = {
  userId: Scalars['ID']['input'];
};


export type QueryUsersArgs = {
  filter?: InputMaybe<UserFilter>;
};

export type SiteChange = {
  readonly __typename?: 'SiteChange';
  readonly after: Scalars['String']['output'];
  readonly before: Scalars['String']['output'];
  readonly kind: SiteSlotKind;
  readonly slotId: Scalars['ID']['output'];
};

export type SiteChangeInput = {
  readonly after: Scalars['String']['input'];
  readonly slotId: Scalars['ID']['input'];
};

export type SiteEdit = {
  readonly __typename?: 'SiteEdit';
  readonly changes: ReadonlyArray<SiteChange>;
  readonly createdAt: Scalars['String']['output'];
  readonly createdBy: Scalars['ID']['output'];
  readonly error?: Maybe<Scalars['String']['output']>;
  readonly id: Scalars['ID']['output'];
  readonly mergedSha?: Maybe<Scalars['String']['output']>;
  readonly prNumber?: Maybe<Scalars['Int']['output']>;
  readonly projectId: Scalars['ID']['output'];
  readonly publishStartedAt?: Maybe<Scalars['String']['output']>;
  readonly publishedAt?: Maybe<Scalars['String']['output']>;
  readonly source: SiteEditSource;
  readonly status: SiteEditStatus;
  readonly updatedAt: Scalars['String']['output'];
};

/** Where a site edit came from */
export enum SiteEditSource {
  Ai = 'Ai',
  Manual = 'Manual',
  Revert = 'Revert'
}

/** How far a site edit is toward being live */
export enum SiteEditStatus {
  AwaitingApproval = 'AwaitingApproval',
  Discarded = 'Discarded',
  Draft = 'Draft',
  Failed = 'Failed',
  Generating = 'Generating',
  Held = 'Held',
  Published = 'Published',
  Publishing = 'Publishing'
}

export type SiteEditor = {
  readonly __typename?: 'SiteEditor';
  readonly access: SiteEditorAccess;
  readonly draft?: Maybe<SiteEdit>;
  readonly inProgress?: Maybe<SiteEdit>;
  readonly latestFailed?: Maybe<SiteEdit>;
  readonly manifest?: Maybe<SiteManifest>;
  readonly setup?: Maybe<SiteSetup>;
  readonly staleSlotIds: ReadonlyArray<Scalars['ID']['output']>;
};

export type SiteEditorAccess = {
  readonly __typename?: 'SiteEditorAccess';
  readonly canEditGallery: Scalars['Boolean']['output'];
  readonly canEditText: Scalars['Boolean']['output'];
  readonly canOpen: Scalars['Boolean']['output'];
  readonly canReplacePhoto: Scalars['Boolean']['output'];
  readonly canRequestAiChange: Scalars['Boolean']['output'];
  readonly canRequestQuote: Scalars['Boolean']['output'];
};

export type SiteManifest = {
  readonly __typename?: 'SiteManifest';
  readonly commitSha: Scalars['String']['output'];
  readonly indexedAt: Scalars['String']['output'];
  readonly slots: ReadonlyArray<SiteSlot>;
};

/** Monthly plan that keeps a delivered site running */
export enum SitePlan {
  Hosted = 'Hosted',
  Maintained = 'Maintained',
  Managed = 'Managed'
}

export type SiteSetup = {
  readonly __typename?: 'SiteSetup';
  readonly aiWorkflowPresent: Scalars['Boolean']['output'];
  readonly bridgeInstalled: Scalars['Boolean']['output'];
  readonly imageHostAllowed: Scalars['Boolean']['output'];
};

export type SiteSlot = {
  readonly __typename?: 'SiteSlot';
  readonly context: Scalars['String']['output'];
  readonly id: Scalars['ID']['output'];
  readonly kind: SiteSlotKind;
  readonly value: Scalars['String']['output'];
};

/** What an editable place on a site holds */
export enum SiteSlotKind {
  Image = 'Image',
  List = 'List',
  Text = 'Text'
}

export type StatusUpdate = {
  readonly __typename?: 'StatusUpdate';
  readonly createdAt: Scalars['String']['output'];
  readonly entityId: Scalars['ID']['output'];
  readonly entityType: Scalars['String']['output'];
  readonly id: Scalars['ID']['output'];
  readonly isClientVisible: Scalars['Boolean']['output'];
  readonly newStatus: ProjectStatus;
  readonly oldStatus?: Maybe<ProjectStatus>;
  readonly progressPercentage?: Maybe<Scalars['Float']['output']>;
  readonly updateMessage: Scalars['String']['output'];
  readonly updatedBy: Scalars['ID']['output'];
  readonly updatedByUser?: Maybe<User>;
};

export type SuggestedInvoiceLineItem = {
  readonly __typename?: 'SuggestedInvoiceLineItem';
  readonly description: Scalars['String']['output'];
  readonly feature?: Maybe<ProjectFeature>;
  readonly quantity: Scalars['Float']['output'];
  readonly unitPrice: Scalars['Float']['output'];
};

export type UpdateInvoiceInput = {
  readonly balanceDueDate?: InputMaybe<Scalars['String']['input']>;
  readonly depositDueDate?: InputMaybe<Scalars['String']['input']>;
  readonly depositPercent?: InputMaybe<Scalars['Int']['input']>;
  readonly discountLabel?: InputMaybe<Scalars['String']['input']>;
  readonly discountType?: InputMaybe<DiscountType>;
  readonly discountValue?: InputMaybe<Scalars['Float']['input']>;
  readonly lineItems?: InputMaybe<ReadonlyArray<InvoiceLineItemInput>>;
  readonly notes?: InputMaybe<Scalars['String']['input']>;
  readonly paymentInstructions?: InputMaybe<Scalars['String']['input']>;
  readonly plan?: InputMaybe<SitePlan>;
  readonly planMonthlyPrice?: InputMaybe<Scalars['Float']['input']>;
  readonly planStartDate?: InputMaybe<Scalars['String']['input']>;
  readonly taxRate?: InputMaybe<Scalars['Float']['input']>;
};

export type UpdateProjectInput = {
  readonly actualCompletionDate?: InputMaybe<Scalars['String']['input']>;
  readonly budget?: InputMaybe<Scalars['Float']['input']>;
  readonly description?: InputMaybe<Scalars['String']['input']>;
  readonly estimatedCompletionDate?: InputMaybe<Scalars['String']['input']>;
  readonly featured?: InputMaybe<Scalars['Boolean']['input']>;
  readonly liveUrl?: InputMaybe<Scalars['String']['input']>;
  readonly logo?: InputMaybe<Scalars['String']['input']>;
  readonly overview?: InputMaybe<Scalars['String']['input']>;
  readonly progressPercentage?: InputMaybe<Scalars['Float']['input']>;
  readonly projectName?: InputMaybe<Scalars['String']['input']>;
  readonly projectType?: InputMaybe<ProjectType>;
  readonly startDate?: InputMaybe<Scalars['String']['input']>;
  readonly status?: InputMaybe<ProjectStatus>;
  readonly techStack?: InputMaybe<ReadonlyArray<Scalars['String']['input']>>;
  readonly title?: InputMaybe<Scalars['String']['input']>;
};

export type UpdateUserInput = {
  readonly availability?: InputMaybe<Scalars['String']['input']>;
  readonly avatarUrl?: InputMaybe<Scalars['String']['input']>;
  readonly bio?: InputMaybe<Scalars['String']['input']>;
  readonly firstName?: InputMaybe<Scalars['String']['input']>;
  readonly hourlyRate?: InputMaybe<Scalars['Float']['input']>;
  readonly lastName?: InputMaybe<Scalars['String']['input']>;
  readonly portfolio?: InputMaybe<Scalars['String']['input']>;
  readonly skills?: InputMaybe<ReadonlyArray<Scalars['String']['input']>>;
};

export type User = {
  readonly __typename?: 'User';
  readonly availability?: Maybe<Scalars['String']['output']>;
  readonly avatarUrl?: Maybe<Scalars['String']['output']>;
  readonly bio?: Maybe<Scalars['String']['output']>;
  readonly clerkId?: Maybe<Scalars['String']['output']>;
  readonly createdAt?: Maybe<Scalars['String']['output']>;
  readonly email: Scalars['String']['output'];
  readonly firstName?: Maybe<Scalars['String']['output']>;
  readonly hourlyRate?: Maybe<Scalars['Float']['output']>;
  readonly id: Scalars['ID']['output'];
  readonly lastName?: Maybe<Scalars['String']['output']>;
  /** The logo of the client's project, when they have exactly one */
  readonly logo?: Maybe<Scalars['String']['output']>;
  readonly portfolio?: Maybe<Scalars['String']['output']>;
  readonly role?: Maybe<UserRole>;
  readonly skills?: Maybe<ReadonlyArray<Scalars['String']['output']>>;
  readonly updatedAt?: Maybe<Scalars['String']['output']>;
};

export type UserDashboard = {
  readonly __typename?: 'UserDashboard';
  readonly assignedProjects: ReadonlyArray<Project>;
  readonly availableProjects: ReadonlyArray<Project>;
  readonly projectRequests: ReadonlyArray<ProjectRequest>;
  readonly projects: ReadonlyArray<Project>;
  readonly summary: ProjectSummary;
};

export type UserFilter = {
  readonly availability?: InputMaybe<Scalars['String']['input']>;
  readonly email?: InputMaybe<Scalars['String']['input']>;
  readonly firstName?: InputMaybe<Scalars['String']['input']>;
  readonly lastName?: InputMaybe<Scalars['String']['input']>;
  readonly role?: InputMaybe<UserRole>;
};

/** User role in the system */
export enum UserRole {
  Admin = 'Admin',
  Client = 'Client',
  Developer = 'Developer',
  SuperAdmin = 'SuperAdmin'
}

export type SubmitContactFormMutationVariables = Exact<{
  input: ContactFormInput;
}>;


export type SubmitContactFormMutation = { readonly __typename?: 'Mutation', readonly submitContactForm: { readonly __typename?: 'ContactFormSubmission', readonly id: string, readonly name: string, readonly email: string, readonly subject: string, readonly message: string, readonly submittedAt: string } };

export type GetMyDashboardQueryVariables = Exact<{ [key: string]: never; }>;


export type GetMyDashboardQuery = { readonly __typename?: 'Query', readonly myDashboard: { readonly __typename?: 'UserDashboard', readonly summary: { readonly __typename?: 'ProjectSummary', readonly totalProjects: number, readonly activeProjects: number, readonly completedProjects: number, readonly totalRequests: number, readonly pendingReviewRequests: number, readonly inReviewRequests: number }, readonly projects: ReadonlyArray<{ readonly __typename?: 'Project', readonly budget?: number | null, readonly progressPercentage?: number | null, readonly startDate?: string | null, readonly estimatedCompletionDate?: string | null, readonly actualCompletionDate?: string | null, readonly internalNotes?: string | null, readonly updatedAt: string, readonly stagingUrl?: string | null, readonly requestId?: string | null, readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string, readonly projectRequest?: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null } | null, readonly client?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null, readonly developer?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null }>, readonly projectRequests: ReadonlyArray<{ readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null }>, readonly availableProjects: ReadonlyArray<{ readonly __typename?: 'Project', readonly budget?: number | null, readonly priority?: ProjectPriority | null, readonly internalNotes?: string | null, readonly startDate?: string | null, readonly estimatedCompletionDate?: string | null, readonly updatedAt: string, readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string, readonly client?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null }>, readonly assignedProjects: ReadonlyArray<{ readonly __typename?: 'Project', readonly budget?: number | null, readonly progressPercentage?: number | null, readonly startDate?: string | null, readonly estimatedCompletionDate?: string | null, readonly actualCompletionDate?: string | null, readonly internalNotes?: string | null, readonly updatedAt: string, readonly stagingUrl?: string | null, readonly requestId?: string | null, readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string, readonly projectRequest?: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null } | null, readonly client?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null, readonly developer?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null }> } };

export type RequestProjectLogoUploadMutationVariables = Exact<{
  projectId: Scalars['ID']['input'];
  fileName: Scalars['String']['input'];
  contentType: Scalars['String']['input'];
  fileSize: Scalars['Int']['input'];
}>;


export type RequestProjectLogoUploadMutation = { readonly __typename?: 'Mutation', readonly requestProjectLogoUpload: { readonly __typename?: 'ProjectLogoUploadResult', readonly uploadUrl: string, readonly key: string, readonly projectId: string, readonly metadata: { readonly __typename?: 'FileUploadMetadata', readonly key: string, readonly fileName: string, readonly originalFileName: string, readonly fileSize: number, readonly contentType: string, readonly environment: Environment, readonly uploadedAt: any } } };

export type FinalizeProjectLogoUploadMutationVariables = Exact<{
  projectId: Scalars['ID']['input'];
  key: Scalars['String']['input'];
}>;


export type FinalizeProjectLogoUploadMutation = { readonly __typename?: 'Mutation', readonly finalizeProjectLogoUpload: string };

export type RequestProjectFileUploadMutationVariables = Exact<{
  projectId: Scalars['ID']['input'];
  fileName: Scalars['String']['input'];
  contentType: Scalars['String']['input'];
  fileSize: Scalars['Int']['input'];
}>;


export type RequestProjectFileUploadMutation = { readonly __typename?: 'Mutation', readonly requestProjectFileUpload: { readonly __typename?: 'ProjectFileUploadResult', readonly uploadUrl: string, readonly key: string, readonly projectId: string, readonly metadata: { readonly __typename?: 'FileUploadMetadata', readonly key: string, readonly fileName: string, readonly originalFileName: string, readonly fileSize: number, readonly contentType: string, readonly environment: Environment, readonly uploadedAt: any } } };

export type FinalizeProjectFileUploadMutationVariables = Exact<{
  projectId: Scalars['ID']['input'];
  key: Scalars['String']['input'];
  caption?: InputMaybe<Scalars['String']['input']>;
  placement?: InputMaybe<FilePlacement>;
}>;


export type FinalizeProjectFileUploadMutation = { readonly __typename?: 'Mutation', readonly finalizeProjectFileUpload: { readonly __typename?: 'File', readonly id: string, readonly fileName: string, readonly originalFileName: string, readonly fileSize: number, readonly contentType: string, readonly caption?: string | null, readonly placement?: FilePlacement | null, readonly uploadedAt: string, readonly downloadUrl?: string | null } };

export type GetProjectFilesQueryVariables = Exact<{
  projectId: Scalars['ID']['input'];
}>;


export type GetProjectFilesQuery = { readonly __typename?: 'Query', readonly projectFiles: ReadonlyArray<{ readonly __typename?: 'File', readonly id: string, readonly fileName: string, readonly originalFileName: string, readonly fileSize: number, readonly contentType: string, readonly caption?: string | null, readonly placement?: FilePlacement | null, readonly uploadedAt: string, readonly downloadUrl?: string | null }> };

export type GetFilesQueryVariables = Exact<{
  filter?: InputMaybe<FileFilterInput>;
}>;


export type GetFilesQuery = { readonly __typename?: 'Query', readonly files: ReadonlyArray<{ readonly __typename?: 'File', readonly id: string, readonly fileName: string, readonly originalFileName: string, readonly fileSize: number, readonly contentType: string, readonly uploadedAt: string, readonly downloadUrl?: string | null, readonly environment: Environment }> };

export type GetFileQueryVariables = Exact<{
  key: Scalars['String']['input'];
}>;


export type GetFileQuery = { readonly __typename?: 'Query', readonly file?: { readonly __typename?: 'File', readonly id: string, readonly fileName: string, readonly originalFileName: string, readonly fileSize: number, readonly contentType: string, readonly uploadedAt: string, readonly downloadUrl?: string | null, readonly environment: Environment } | null };

export type DeleteFileMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteFileMutation = { readonly __typename?: 'Mutation', readonly deleteFile: boolean };

export type UserDisplayFragment = { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string };

export type ProjectDisplayFragment = { readonly __typename?: 'Project', readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string };

export type ProjectRequestDisplayFragment = { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null };

export type DashboardProjectFragment = { readonly __typename?: 'Project', readonly budget?: number | null, readonly progressPercentage?: number | null, readonly startDate?: string | null, readonly estimatedCompletionDate?: string | null, readonly actualCompletionDate?: string | null, readonly internalNotes?: string | null, readonly updatedAt: string, readonly stagingUrl?: string | null, readonly requestId?: string | null, readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string, readonly projectRequest?: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null } | null, readonly client?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null, readonly developer?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null };

export type GetMyInvoicesQueryVariables = Exact<{ [key: string]: never; }>;


export type GetMyInvoicesQuery = { readonly __typename?: 'Query', readonly getMyInvoices: ReadonlyArray<{ readonly __typename?: 'Invoice', readonly id: string, readonly invoiceNumber: string, readonly status: InvoiceStatus, readonly totalAmount: number, readonly paidAmount: number, readonly balanceDueDate?: string | null, readonly sentAt?: string | null, readonly createdAt: string }> };

export type GetProjectInvoicesQueryVariables = Exact<{
  projectId: Scalars['ID']['input'];
}>;


export type GetProjectInvoicesQuery = { readonly __typename?: 'Query', readonly getProjectInvoices: ReadonlyArray<{ readonly __typename?: 'Invoice', readonly id: string, readonly invoiceNumber: string, readonly status: InvoiceStatus, readonly totalAmount: number, readonly paidAmount: number, readonly balanceDueDate?: string | null, readonly sentAt?: string | null, readonly createdAt: string }> };

export type GetInvoiceQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetInvoiceQuery = { readonly __typename?: 'Query', readonly getInvoice?: { readonly __typename?: 'Invoice', readonly id: string, readonly projectId: string, readonly projectName: string, readonly clientName: string, readonly clientEmail: string, readonly invoiceNumber: string, readonly status: InvoiceStatus, readonly depositPercent?: number | null, readonly depositAmount: number, readonly depositDueDate?: string | null, readonly balanceDueDate?: string | null, readonly subtotal: number, readonly discountType?: DiscountType | null, readonly discountValue?: number | null, readonly discountLabel?: string | null, readonly discountAmount?: number | null, readonly taxRate: number, readonly taxAmount: number, readonly totalAmount: number, readonly paidAmount: number, readonly notes?: string | null, readonly paymentInstructions?: string | null, readonly plan?: SitePlan | null, readonly planMonthlyPrice?: number | null, readonly planStartDate?: string | null, readonly sentAt?: string | null, readonly paidAt?: string | null, readonly createdAt: string, readonly projectDetails: { readonly __typename?: 'InvoiceProjectDetails', readonly projectType: ProjectType, readonly overview?: string | null, readonly timeline?: string | null, readonly sitePreviewUrl?: string | null, readonly logoUrl?: string | null }, readonly subscription?: { readonly __typename?: 'InvoiceSubscription', readonly status: string, readonly currentPeriodEnd?: string | null, readonly cancelAtPeriodEnd: boolean } | null, readonly lineItems: ReadonlyArray<{ readonly __typename?: 'InvoiceLineItem', readonly id: string, readonly feature?: ProjectFeature | null, readonly description: string, readonly quantity: number, readonly unitPrice: number, readonly total: number, readonly sortOrder: number }> } | null };

export type MarkInvoiceViewedMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type MarkInvoiceViewedMutation = { readonly __typename?: 'Mutation', readonly markInvoiceViewed: { readonly __typename?: 'Invoice', readonly id: string, readonly status: InvoiceStatus, readonly viewedAt?: string | null } };

export type GetAllInvoicesQueryVariables = Exact<{
  status?: InputMaybe<InvoiceStatus>;
  overdue?: InputMaybe<Scalars['Boolean']['input']>;
}>;


export type GetAllInvoicesQuery = { readonly __typename?: 'Query', readonly getAllInvoices: ReadonlyArray<{ readonly __typename?: 'Invoice', readonly id: string, readonly projectId: string, readonly invoiceNumber: string, readonly status: InvoiceStatus, readonly totalAmount: number, readonly paidAmount: number, readonly balanceDueDate?: string | null, readonly sentAt?: string | null, readonly createdAt: string }> };

export type InvoiceDashboardSummaryQueryVariables = Exact<{ [key: string]: never; }>;


export type InvoiceDashboardSummaryQuery = { readonly __typename?: 'Query', readonly invoiceDashboardSummary: { readonly __typename?: 'InvoiceDashboardSummary', readonly outstandingAmount: number, readonly outstandingCount: number, readonly overdueCount: number, readonly paidThisMonthAmount: number } };

export type SuggestedInvoiceLineItemsQueryVariables = Exact<{
  projectId: Scalars['ID']['input'];
}>;


export type SuggestedInvoiceLineItemsQuery = { readonly __typename?: 'Query', readonly suggestedInvoicePlan?: SitePlan | null, readonly suggestedInvoiceLineItems: ReadonlyArray<{ readonly __typename?: 'SuggestedInvoiceLineItem', readonly feature?: ProjectFeature | null, readonly description: string, readonly quantity: number, readonly unitPrice: number }> };

export type CreateInvoiceMutationVariables = Exact<{
  input: CreateInvoiceInput;
}>;


export type CreateInvoiceMutation = { readonly __typename?: 'Mutation', readonly createInvoice: { readonly __typename?: 'Invoice', readonly id: string, readonly status: InvoiceStatus } };

export type UpdateInvoiceMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input: UpdateInvoiceInput;
}>;


export type UpdateInvoiceMutation = { readonly __typename?: 'Mutation', readonly updateInvoice: { readonly __typename?: 'Invoice', readonly id: string, readonly status: InvoiceStatus } };

export type SendInvoiceMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type SendInvoiceMutation = { readonly __typename?: 'Mutation', readonly sendInvoice: { readonly __typename?: 'Invoice', readonly id: string, readonly status: InvoiceStatus, readonly sentAt?: string | null } };

export type CancelInvoiceMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type CancelInvoiceMutation = { readonly __typename?: 'Mutation', readonly cancelInvoice: { readonly __typename?: 'Invoice', readonly id: string, readonly status: InvoiceStatus } };

export type GetLeadsQueryVariables = Exact<{
  filter?: InputMaybe<LeadFilter>;
}>;


export type GetLeadsQuery = { readonly __typename?: 'Query', readonly leads: ReadonlyArray<{ readonly __typename?: 'Lead', readonly id: string, readonly placeId: string, readonly name: string, readonly vertical?: string | null, readonly phone?: string | null, readonly address?: string | null, readonly city?: string | null, readonly state?: string | null, readonly email?: string | null, readonly url?: string | null, readonly latitude?: number | null, readonly longitude?: number | null, readonly kind: LeadKind, readonly reviewCount: number, readonly rating?: number | null, readonly score?: number | null, readonly previousScore?: number | null, readonly pitch?: boolean | null, readonly detectedFeatures?: ReadonlyArray<ProjectFeature> | null, readonly notes?: string | null, readonly hasLogo?: boolean | null, readonly status: LeadStatus, readonly lastSeenRunId: string, readonly projectRequestId?: string | null, readonly followUpAt?: string | null, readonly followUpEventUrl?: string | null, readonly updatedAt: string, readonly signals?: { readonly __typename?: 'LeadSignals', readonly visual?: number | null, readonly staticV2?: number | null, readonly code?: number | null, readonly seo?: number | null, readonly accessibility?: number | null, readonly bestPractices?: number | null, readonly performance?: number | null } | null }> };

export type GetDiscoveryRunsQueryVariables = Exact<{ [key: string]: never; }>;


export type GetDiscoveryRunsQuery = { readonly __typename?: 'Query', readonly discoveryRuns: ReadonlyArray<{ readonly __typename?: 'DiscoveryRun', readonly id: string, readonly externalRunId: string, readonly city?: string | null, readonly state?: string | null, readonly ranAt: string, readonly pitchThreshold: number, readonly leadCount: number, readonly pitchCount: number, readonly maybeThreshold: number, readonly maybeCount: number, readonly greenfieldCount: number, readonly deadSiteCount: number, readonly parkedDomainCount: number, readonly socialPageCount: number, readonly unreachableCount: number, readonly foundCount: number, readonly truncatedQueries: ReadonlyArray<string>, readonly costUsd?: number | null }> };

export type SetLeadStatusMutationVariables = Exact<{
  leadId: Scalars['ID']['input'];
  status: LeadStatus;
  note?: InputMaybe<Scalars['String']['input']>;
}>;


export type SetLeadStatusMutation = { readonly __typename?: 'Mutation', readonly setLeadStatus: { readonly __typename?: 'Lead', readonly id: string, readonly status: LeadStatus, readonly followUpAt?: string | null, readonly followUpEventUrl?: string | null, readonly updatedAt: string } };

export type GetLeadActivityQueryVariables = Exact<{
  leadId: Scalars['ID']['input'];
}>;


export type GetLeadActivityQuery = { readonly __typename?: 'Query', readonly leadActivity: ReadonlyArray<{ readonly __typename?: 'LeadActivityEntry', readonly id: string, readonly status: LeadStatus, readonly note?: string | null, readonly followUpAt?: string | null, readonly createdAt: string }> };

export type ScheduleLeadFollowUpMutationVariables = Exact<{
  leadId: Scalars['ID']['input'];
  followUpAt: Scalars['String']['input'];
  timeZone: Scalars['String']['input'];
  note?: InputMaybe<Scalars['String']['input']>;
}>;


export type ScheduleLeadFollowUpMutation = { readonly __typename?: 'Mutation', readonly scheduleLeadFollowUp: { readonly __typename?: 'LeadFollowUpResult', readonly calendarStatus: CalendarSyncStatus, readonly lead: { readonly __typename?: 'Lead', readonly id: string, readonly status: LeadStatus, readonly followUpAt?: string | null, readonly followUpEventUrl?: string | null, readonly updatedAt: string } } };

export type SyncLeadFollowUpMutationVariables = Exact<{
  leadId: Scalars['ID']['input'];
  timeZone: Scalars['String']['input'];
}>;


export type SyncLeadFollowUpMutation = { readonly __typename?: 'Mutation', readonly syncLeadFollowUp: { readonly __typename?: 'LeadFollowUpResult', readonly calendarStatus: CalendarSyncStatus, readonly lead: { readonly __typename?: 'Lead', readonly id: string, readonly status: LeadStatus, readonly followUpAt?: string | null, readonly followUpEventUrl?: string | null, readonly updatedAt: string } } };

export type GetLeadSiteContentQueryVariables = Exact<{
  leadId: Scalars['ID']['input'];
}>;


export type GetLeadSiteContentQuery = { readonly __typename?: 'Query', readonly lead: { readonly __typename?: 'Lead', readonly id: string, readonly hasLogo?: boolean | null, readonly screenshotUrl?: string | null, readonly siteContent?: { readonly __typename?: 'LeadSiteContent', readonly siteName: string, readonly tagline?: string | null, readonly headline?: string | null, readonly about?: string | null, readonly logoUrl?: string | null, readonly heroCandidates: ReadonlyArray<string>, readonly hours?: string | null, readonly images: ReadonlyArray<{ readonly __typename?: 'LeadSiteImage', readonly url: string, readonly alt?: string | null, readonly kind: string }>, readonly brandColors?: { readonly __typename?: 'LeadBrandColors', readonly primary: string, readonly secondary?: string | null, readonly accent?: string | null, readonly background?: string | null, readonly text?: string | null } | null, readonly socials: ReadonlyArray<{ readonly __typename?: 'LeadSiteSocial', readonly platform: string, readonly url: string }> } | null } };

export type ConvertLeadToProjectRequestMutationVariables = Exact<{
  leadId: Scalars['ID']['input'];
  images: ReadonlyArray<LeadConversionImageInput> | LeadConversionImageInput;
}>;


export type ConvertLeadToProjectRequestMutation = { readonly __typename?: 'Mutation', readonly convertLeadToProjectRequest: { readonly __typename?: 'LeadConversionResult', readonly failedImageUrls: ReadonlyArray<string>, readonly lead: { readonly __typename?: 'Lead', readonly id: string, readonly projectRequestId?: string | null, readonly updatedAt: string } } };

export type SendProjectRequestEmailMutationVariables = Exact<{
  leadId: Scalars['ID']['input'];
  email?: InputMaybe<Scalars['String']['input']>;
}>;


export type SendProjectRequestEmailMutation = { readonly __typename?: 'Mutation', readonly sendProjectRequestEmail: { readonly __typename?: 'Lead', readonly id: string, readonly email?: string | null, readonly status: LeadStatus, readonly followUpAt?: string | null, readonly followUpEventUrl?: string | null, readonly updatedAt: string } };

export type GetProjectsQueryVariables = Exact<{
  filter?: InputMaybe<ProjectFilter>;
  userEmail?: InputMaybe<Scalars['String']['input']>;
}>;


export type GetProjectsQuery = { readonly __typename?: 'Query', readonly projects: ReadonlyArray<{ readonly __typename?: 'Project', readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string }> };

export type GetFeaturedProjectsQueryVariables = Exact<{
  userEmail?: InputMaybe<Scalars['String']['input']>;
}>;


export type GetFeaturedProjectsQuery = { readonly __typename?: 'Query', readonly featuredProjects: ReadonlyArray<{ readonly __typename?: 'Project', readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string }> };

export type GetProjectBySlugQueryVariables = Exact<{
  slug: Scalars['String']['input'];
}>;


export type GetProjectBySlugQuery = { readonly __typename?: 'Query', readonly projectBySlug?: { readonly __typename?: 'Project', readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly budget?: number | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly techStack?: ReadonlyArray<string> | null, readonly status: ProjectStatus, readonly progressPercentage?: number | null, readonly priority?: ProjectPriority | null, readonly startDate?: string | null, readonly estimatedCompletionDate?: string | null, readonly actualCompletionDate?: string | null, readonly internalNotes?: string | null, readonly repositoryUrl?: string | null, readonly liveUrl?: string | null, readonly stagingUrl?: string | null, readonly featured: boolean, readonly logo?: string | null, readonly sitePreviewUrl?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly clientId: string, readonly developerId?: string | null, readonly requestId?: string | null, readonly client?: { readonly __typename?: 'User', readonly avatarUrl?: string | null, readonly logo?: string | null, readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null, readonly developer?: { readonly __typename?: 'User', readonly avatarUrl?: string | null, readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null, readonly collaborators?: ReadonlyArray<{ readonly __typename?: 'ProjectCollaborator', readonly id: string, readonly role: string, readonly joinedAt: string, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null }> | null, readonly statusUpdates?: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly entityType: string, readonly entityId: string, readonly oldStatus?: ProjectStatus | null, readonly newStatus: ProjectStatus, readonly progressPercentage?: number | null, readonly updateMessage: string, readonly isClientVisible: boolean, readonly updatedBy: string, readonly createdAt: string, readonly updatedByUser?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null }> | null } | null };

export type UpdateProjectMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  featured?: InputMaybe<Scalars['Boolean']['input']>;
  liveUrl?: InputMaybe<Scalars['String']['input']>;
  overview?: InputMaybe<Scalars['String']['input']>;
}>;


export type UpdateProjectMutation = { readonly __typename?: 'Mutation', readonly updateProject: { readonly __typename?: 'Project', readonly id: string, readonly featured: boolean, readonly liveUrl?: string | null, readonly overview?: string | null } };

export type AssignProjectMutationVariables = Exact<{
  projectId: Scalars['ID']['input'];
  developerId: Scalars['ID']['input'];
}>;


export type AssignProjectMutation = { readonly __typename?: 'Mutation', readonly assignProject: { readonly __typename?: 'Project', readonly budget?: number | null, readonly progressPercentage?: number | null, readonly startDate?: string | null, readonly estimatedCompletionDate?: string | null, readonly actualCompletionDate?: string | null, readonly internalNotes?: string | null, readonly updatedAt: string, readonly stagingUrl?: string | null, readonly requestId?: string | null, readonly id: string, readonly title?: string | null, readonly projectName: string, readonly description: string, readonly overview?: string | null, readonly projectType: ProjectType, readonly status: ProjectStatus, readonly techStack?: ReadonlyArray<string> | null, readonly featured: boolean, readonly logo?: string | null, readonly liveUrl?: string | null, readonly repositoryUrl?: string | null, readonly createdAt: string, readonly projectRequest?: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null } | null, readonly client?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null, readonly developer?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null } };

export type ProvisionProjectRepoMutationVariables = Exact<{
  projectId: Scalars['ID']['input'];
}>;


export type ProvisionProjectRepoMutation = { readonly __typename?: 'Mutation', readonly provisionProjectRepo: { readonly __typename?: 'Project', readonly id: string, readonly projectName: string, readonly repositoryUrl?: string | null, readonly stagingUrl?: string | null } };

export type UpdateProjectStatusMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  status: Scalars['String']['input'];
  progressPercentage?: InputMaybe<Scalars['Float']['input']>;
  updateMessage?: InputMaybe<Scalars['String']['input']>;
  isClientVisible?: InputMaybe<Scalars['Boolean']['input']>;
}>;


export type UpdateProjectStatusMutation = { readonly __typename?: 'Mutation', readonly updateProjectStatus: { readonly __typename?: 'StatusUpdate', readonly id: string, readonly entityType: string, readonly entityId: string, readonly oldStatus?: ProjectStatus | null, readonly newStatus: ProjectStatus, readonly progressPercentage?: number | null, readonly updateMessage: string, readonly isClientVisible: boolean, readonly updatedBy: string, readonly createdAt: string, readonly updatedByUser?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null } };

export type GetProjectRequestsQueryVariables = Exact<{ [key: string]: never; }>;


export type GetProjectRequestsQuery = { readonly __typename?: 'Query', readonly projectRequests: ReadonlyArray<{ readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null }> };

export type GetProjectRequestByIdQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetProjectRequestByIdQuery = { readonly __typename?: 'Query', readonly projectRequest?: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly contactEmail?: string | null, readonly claimedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly statusUpdates: ReadonlyArray<{ readonly __typename?: 'StatusUpdate', readonly id: string, readonly newStatus: ProjectStatus, readonly updateMessage: string, readonly createdAt: string }>, readonly user?: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly email: string } | null } | null };

export type CreateProjectRequestMutationVariables = Exact<{
  input: CreateProjectRequestInput;
}>;


export type CreateProjectRequestMutation = { readonly __typename?: 'Mutation', readonly createProjectRequest: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly title?: string | null, readonly overview?: string | null, readonly description: string, readonly projectType: ProjectType, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly contactPreference?: string | null, readonly additionalInfo?: string | null, readonly status: ProjectStatus, readonly createdAt: string, readonly updatedAt: string } };

export type CreateProjectRequestOnBehalfMutationVariables = Exact<{
  input: CreateProjectRequestOnBehalfInput;
}>;


export type CreateProjectRequestOnBehalfMutation = { readonly __typename?: 'Mutation', readonly createProjectRequestOnBehalf: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly projectName: string, readonly contactEmail?: string | null, readonly status: ProjectStatus } };

export type ResendProjectRequestClaimEmailMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ResendProjectRequestClaimEmailMutation = { readonly __typename?: 'Mutation', readonly resendProjectRequestClaimEmail: boolean };

export type ClaimProjectRequestMutationVariables = Exact<{
  token: Scalars['String']['input'];
}>;


export type ClaimProjectRequestMutation = { readonly __typename?: 'Mutation', readonly claimProjectRequest: { readonly __typename?: 'ClaimProjectRequestResult', readonly projectRequestId?: string | null, readonly errorCode?: string | null } };

export type InferProjectDetailsMutationVariables = Exact<{
  input: ProjectInferenceInput;
}>;


export type InferProjectDetailsMutation = { readonly __typename?: 'Mutation', readonly inferProjectDetails: { readonly __typename?: 'ProjectInferenceSuggestion', readonly projectType: ProjectType, readonly features: ReadonlyArray<ProjectFeature>, readonly title: string, readonly overview: string } };

export type ApproveProjectRequestMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input?: InputMaybe<ApproveProjectRequestInput>;
}>;


export type ApproveProjectRequestMutation = { readonly __typename?: 'Mutation', readonly approveProjectRequest: string };

export type UpdateProjectRequestMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input: CreateProjectRequestInput;
}>;


export type UpdateProjectRequestMutation = { readonly __typename?: 'Mutation', readonly updateProjectRequest: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly description: string, readonly budget?: number | null, readonly timeline?: string | null, readonly features?: ReadonlyArray<ProjectFeature> | null, readonly additionalInfo?: string | null, readonly updatedAt: string } };

export type UpdateProjectRequestStatusMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  status: Scalars['String']['input'];
}>;


export type UpdateProjectRequestStatusMutation = { readonly __typename?: 'Mutation', readonly updateProjectRequestStatus: { readonly __typename?: 'ProjectRequest', readonly id: string, readonly status: ProjectStatus, readonly updatedAt: string } };

export type SiteEditFieldsFragment = { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> };

export type GetSiteEditorQueryVariables = Exact<{
  projectId: Scalars['ID']['input'];
}>;


export type GetSiteEditorQuery = { readonly __typename?: 'Query', readonly siteEditor: { readonly __typename?: 'SiteEditor', readonly staleSlotIds: ReadonlyArray<string>, readonly access: { readonly __typename?: 'SiteEditorAccess', readonly canOpen: boolean, readonly canEditText: boolean, readonly canReplacePhoto: boolean, readonly canEditGallery: boolean, readonly canRequestAiChange: boolean, readonly canRequestQuote: boolean }, readonly setup?: { readonly __typename?: 'SiteSetup', readonly bridgeInstalled: boolean, readonly imageHostAllowed: boolean, readonly aiWorkflowPresent: boolean } | null, readonly manifest?: { readonly __typename?: 'SiteManifest', readonly commitSha: string, readonly indexedAt: string, readonly slots: ReadonlyArray<{ readonly __typename?: 'SiteSlot', readonly id: string, readonly kind: SiteSlotKind, readonly value: string, readonly context: string }> } | null, readonly draft?: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } | null, readonly inProgress?: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } | null, readonly latestFailed?: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } | null } };

export type GetSiteEditQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetSiteEditQuery = { readonly __typename?: 'Query', readonly siteEdit: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } };

export type GetSiteEditsQueryVariables = Exact<{
  projectId: Scalars['ID']['input'];
}>;


export type GetSiteEditsQuery = { readonly __typename?: 'Query', readonly siteEdits: ReadonlyArray<{ readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> }> };

export type SaveSiteDraftMutationVariables = Exact<{
  projectId: Scalars['ID']['input'];
  changes: ReadonlyArray<SiteChangeInput> | SiteChangeInput;
  commitSha: Scalars['String']['input'];
  draftUpdatedAt?: InputMaybe<Scalars['String']['input']>;
}>;


export type SaveSiteDraftMutation = { readonly __typename?: 'Mutation', readonly saveSiteDraft: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } };

export type PublishSiteEditMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type PublishSiteEditMutation = { readonly __typename?: 'Mutation', readonly publishSiteEdit: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } };

export type DiscardSiteEditMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DiscardSiteEditMutation = { readonly __typename?: 'Mutation', readonly discardSiteEdit: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } };

export type RevertSiteEditMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type RevertSiteEditMutation = { readonly __typename?: 'Mutation', readonly revertSiteEdit: { readonly __typename?: 'SiteEdit', readonly id: string, readonly projectId: string, readonly createdBy: string, readonly source: SiteEditSource, readonly status: SiteEditStatus, readonly prNumber?: number | null, readonly mergedSha?: string | null, readonly error?: string | null, readonly publishStartedAt?: string | null, readonly publishedAt?: string | null, readonly createdAt: string, readonly updatedAt: string, readonly changes: ReadonlyArray<{ readonly __typename?: 'SiteChange', readonly slotId: string, readonly kind: SiteSlotKind, readonly before: string, readonly after: string }> } };

export type GetMeQueryVariables = Exact<{ [key: string]: never; }>;


export type GetMeQuery = { readonly __typename?: 'Query', readonly me?: { readonly __typename?: 'User', readonly id: string, readonly clerkId?: string | null, readonly email: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly role?: UserRole | null, readonly bio?: string | null, readonly skills?: ReadonlyArray<string> | null, readonly portfolio?: string | null, readonly hourlyRate?: number | null, readonly availability?: string | null, readonly avatarUrl?: string | null, readonly logo?: string | null, readonly createdAt?: string | null, readonly updatedAt?: string | null } | null };

export type GetUserQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetUserQuery = { readonly __typename?: 'Query', readonly user?: { readonly __typename?: 'User', readonly id: string, readonly clerkId?: string | null, readonly email: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly role?: UserRole | null, readonly bio?: string | null, readonly skills?: ReadonlyArray<string> | null, readonly portfolio?: string | null, readonly hourlyRate?: number | null, readonly availability?: string | null, readonly avatarUrl?: string | null, readonly createdAt?: string | null, readonly updatedAt?: string | null } | null };

export type UpdateUserMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  input: UpdateUserInput;
}>;


export type UpdateUserMutation = { readonly __typename?: 'Mutation', readonly updateUser: { readonly __typename?: 'User', readonly id: string, readonly firstName?: string | null, readonly lastName?: string | null, readonly bio?: string | null, readonly skills?: ReadonlyArray<string> | null, readonly portfolio?: string | null, readonly hourlyRate?: number | null, readonly availability?: string | null, readonly updatedAt?: string | null } };

export const ProjectDisplayFragmentDoc = gql`
    fragment ProjectDisplay on Project {
  id
  title
  projectName
  description
  overview
  projectType
  status
  techStack
  featured
  logo
  liveUrl
  repositoryUrl
  createdAt
}
    `;
export const UserDisplayFragmentDoc = gql`
    fragment UserDisplay on User {
  id
  firstName
  lastName
  email
}
    `;
export const ProjectRequestDisplayFragmentDoc = gql`
    fragment ProjectRequestDisplay on ProjectRequest {
  id
  projectName
  title
  overview
  description
  projectType
  budget
  timeline
  features
  additionalInfo
  status
  contactEmail
  claimedAt
  statusUpdates {
    id
    newStatus
    updateMessage
    createdAt
  }
  createdAt
  updatedAt
  user {
    ...UserDisplay
  }
}
    ${UserDisplayFragmentDoc}`;
export const DashboardProjectFragmentDoc = gql`
    fragment DashboardProject on Project {
  ...ProjectDisplay
  budget
  progressPercentage
  startDate
  estimatedCompletionDate
  actualCompletionDate
  internalNotes
  updatedAt
  stagingUrl
  requestId
  projectRequest {
    ...ProjectRequestDisplay
  }
  client {
    ...UserDisplay
  }
  developer {
    ...UserDisplay
  }
}
    ${ProjectDisplayFragmentDoc}
${ProjectRequestDisplayFragmentDoc}
${UserDisplayFragmentDoc}`;
export const SiteEditFieldsFragmentDoc = gql`
    fragment SiteEditFields on SiteEdit {
  id
  projectId
  createdBy
  source
  status
  changes {
    slotId
    kind
    before
    after
  }
  prNumber
  mergedSha
  error
  publishStartedAt
  publishedAt
  createdAt
  updatedAt
}
    `;
export const SubmitContactFormDocument = gql`
    mutation SubmitContactForm($input: ContactFormInput!) {
  submitContactForm(input: $input) {
    id
    name
    email
    subject
    message
    submittedAt
  }
}
    `;

/**
 * __useSubmitContactFormMutation__
 *
 * To run a mutation, you first call `useSubmitContactFormMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSubmitContactFormMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [submitContactFormMutation, { data, loading, error }] = useSubmitContactFormMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useSubmitContactFormMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SubmitContactFormMutation, SubmitContactFormMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SubmitContactFormMutation, SubmitContactFormMutationVariables>(SubmitContactFormDocument, options);
      }
export type SubmitContactFormMutationHookResult = ReturnType<typeof useSubmitContactFormMutation>;
export const GetMyDashboardDocument = gql`
    query GetMyDashboard {
  myDashboard {
    summary {
      totalProjects
      activeProjects
      completedProjects
      totalRequests
      pendingReviewRequests
      inReviewRequests
    }
    projects {
      ...DashboardProject
    }
    projectRequests {
      ...ProjectRequestDisplay
    }
    availableProjects {
      ...ProjectDisplay
      budget
      priority
      internalNotes
      startDate
      estimatedCompletionDate
      updatedAt
      client {
        ...UserDisplay
      }
    }
    assignedProjects {
      ...DashboardProject
    }
  }
}
    ${DashboardProjectFragmentDoc}
${ProjectRequestDisplayFragmentDoc}
${ProjectDisplayFragmentDoc}
${UserDisplayFragmentDoc}`;

/**
 * __useGetMyDashboardQuery__
 *
 * To run a query within a React component, call `useGetMyDashboardQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMyDashboardQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMyDashboardQuery({
 *   variables: {
 *   },
 * });
 */
export function useGetMyDashboardQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetMyDashboardQuery, GetMyDashboardQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMyDashboardQuery, GetMyDashboardQueryVariables>(GetMyDashboardDocument, options);
      }
export function useGetMyDashboardLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMyDashboardQuery, GetMyDashboardQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMyDashboardQuery, GetMyDashboardQueryVariables>(GetMyDashboardDocument, options);
        }
export type GetMyDashboardQueryHookResult = ReturnType<typeof useGetMyDashboardQuery>;
export type GetMyDashboardLazyQueryHookResult = ReturnType<typeof useGetMyDashboardLazyQuery>;
export const RequestProjectLogoUploadDocument = gql`
    mutation RequestProjectLogoUpload($projectId: ID!, $fileName: String!, $contentType: String!, $fileSize: Int!) {
  requestProjectLogoUpload(
    projectId: $projectId
    fileName: $fileName
    contentType: $contentType
    fileSize: $fileSize
  ) {
    uploadUrl
    key
    projectId
    metadata {
      key
      fileName
      originalFileName
      fileSize
      contentType
      environment
      uploadedAt
    }
  }
}
    `;

/**
 * __useRequestProjectLogoUploadMutation__
 *
 * To run a mutation, you first call `useRequestProjectLogoUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRequestProjectLogoUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [requestProjectLogoUploadMutation, { data, loading, error }] = useRequestProjectLogoUploadMutation({
 *   variables: {
 *      projectId: // value for 'projectId'
 *      fileName: // value for 'fileName'
 *      contentType: // value for 'contentType'
 *      fileSize: // value for 'fileSize'
 *   },
 * });
 */
export function useRequestProjectLogoUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RequestProjectLogoUploadMutation, RequestProjectLogoUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RequestProjectLogoUploadMutation, RequestProjectLogoUploadMutationVariables>(RequestProjectLogoUploadDocument, options);
      }
export type RequestProjectLogoUploadMutationHookResult = ReturnType<typeof useRequestProjectLogoUploadMutation>;
export const FinalizeProjectLogoUploadDocument = gql`
    mutation FinalizeProjectLogoUpload($projectId: ID!, $key: String!) {
  finalizeProjectLogoUpload(projectId: $projectId, key: $key)
}
    `;

/**
 * __useFinalizeProjectLogoUploadMutation__
 *
 * To run a mutation, you first call `useFinalizeProjectLogoUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useFinalizeProjectLogoUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [finalizeProjectLogoUploadMutation, { data, loading, error }] = useFinalizeProjectLogoUploadMutation({
 *   variables: {
 *      projectId: // value for 'projectId'
 *      key: // value for 'key'
 *   },
 * });
 */
export function useFinalizeProjectLogoUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<FinalizeProjectLogoUploadMutation, FinalizeProjectLogoUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<FinalizeProjectLogoUploadMutation, FinalizeProjectLogoUploadMutationVariables>(FinalizeProjectLogoUploadDocument, options);
      }
export type FinalizeProjectLogoUploadMutationHookResult = ReturnType<typeof useFinalizeProjectLogoUploadMutation>;
export const RequestProjectFileUploadDocument = gql`
    mutation RequestProjectFileUpload($projectId: ID!, $fileName: String!, $contentType: String!, $fileSize: Int!) {
  requestProjectFileUpload(
    projectId: $projectId
    fileName: $fileName
    contentType: $contentType
    fileSize: $fileSize
  ) {
    uploadUrl
    key
    projectId
    metadata {
      key
      fileName
      originalFileName
      fileSize
      contentType
      environment
      uploadedAt
    }
  }
}
    `;

/**
 * __useRequestProjectFileUploadMutation__
 *
 * To run a mutation, you first call `useRequestProjectFileUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRequestProjectFileUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [requestProjectFileUploadMutation, { data, loading, error }] = useRequestProjectFileUploadMutation({
 *   variables: {
 *      projectId: // value for 'projectId'
 *      fileName: // value for 'fileName'
 *      contentType: // value for 'contentType'
 *      fileSize: // value for 'fileSize'
 *   },
 * });
 */
export function useRequestProjectFileUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RequestProjectFileUploadMutation, RequestProjectFileUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RequestProjectFileUploadMutation, RequestProjectFileUploadMutationVariables>(RequestProjectFileUploadDocument, options);
      }
export type RequestProjectFileUploadMutationHookResult = ReturnType<typeof useRequestProjectFileUploadMutation>;
export const FinalizeProjectFileUploadDocument = gql`
    mutation FinalizeProjectFileUpload($projectId: ID!, $key: String!, $caption: String, $placement: FilePlacement) {
  finalizeProjectFileUpload(
    projectId: $projectId
    key: $key
    caption: $caption
    placement: $placement
  ) {
    id
    fileName
    originalFileName
    fileSize
    contentType
    caption
    placement
    uploadedAt
    downloadUrl
  }
}
    `;

/**
 * __useFinalizeProjectFileUploadMutation__
 *
 * To run a mutation, you first call `useFinalizeProjectFileUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useFinalizeProjectFileUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [finalizeProjectFileUploadMutation, { data, loading, error }] = useFinalizeProjectFileUploadMutation({
 *   variables: {
 *      projectId: // value for 'projectId'
 *      key: // value for 'key'
 *      caption: // value for 'caption'
 *      placement: // value for 'placement'
 *   },
 * });
 */
export function useFinalizeProjectFileUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<FinalizeProjectFileUploadMutation, FinalizeProjectFileUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<FinalizeProjectFileUploadMutation, FinalizeProjectFileUploadMutationVariables>(FinalizeProjectFileUploadDocument, options);
      }
export type FinalizeProjectFileUploadMutationHookResult = ReturnType<typeof useFinalizeProjectFileUploadMutation>;
export const GetProjectFilesDocument = gql`
    query GetProjectFiles($projectId: ID!) {
  projectFiles(projectId: $projectId) {
    id
    fileName
    originalFileName
    fileSize
    contentType
    caption
    placement
    uploadedAt
    downloadUrl
  }
}
    `;

/**
 * __useGetProjectFilesQuery__
 *
 * To run a query within a React component, call `useGetProjectFilesQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetProjectFilesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetProjectFilesQuery({
 *   variables: {
 *      projectId: // value for 'projectId'
 *   },
 * });
 */
export function useGetProjectFilesQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetProjectFilesQuery, GetProjectFilesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetProjectFilesQuery, GetProjectFilesQueryVariables>(GetProjectFilesDocument, options);
      }
export function useGetProjectFilesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetProjectFilesQuery, GetProjectFilesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetProjectFilesQuery, GetProjectFilesQueryVariables>(GetProjectFilesDocument, options);
        }
export type GetProjectFilesQueryHookResult = ReturnType<typeof useGetProjectFilesQuery>;
export type GetProjectFilesLazyQueryHookResult = ReturnType<typeof useGetProjectFilesLazyQuery>;
export const GetFilesDocument = gql`
    query GetFiles($filter: FileFilterInput) {
  files(filter: $filter) {
    id
    fileName
    originalFileName
    fileSize
    contentType
    uploadedAt
    downloadUrl
    environment
  }
}
    `;

/**
 * __useGetFilesQuery__
 *
 * To run a query within a React component, call `useGetFilesQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetFilesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetFilesQuery({
 *   variables: {
 *      filter: // value for 'filter'
 *   },
 * });
 */
export function useGetFilesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetFilesQuery, GetFilesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetFilesQuery, GetFilesQueryVariables>(GetFilesDocument, options);
      }
export function useGetFilesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetFilesQuery, GetFilesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetFilesQuery, GetFilesQueryVariables>(GetFilesDocument, options);
        }
export type GetFilesQueryHookResult = ReturnType<typeof useGetFilesQuery>;
export type GetFilesLazyQueryHookResult = ReturnType<typeof useGetFilesLazyQuery>;
export const GetFileDocument = gql`
    query GetFile($key: String!) {
  file(key: $key) {
    id
    fileName
    originalFileName
    fileSize
    contentType
    uploadedAt
    downloadUrl
    environment
  }
}
    `;

/**
 * __useGetFileQuery__
 *
 * To run a query within a React component, call `useGetFileQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetFileQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetFileQuery({
 *   variables: {
 *      key: // value for 'key'
 *   },
 * });
 */
export function useGetFileQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetFileQuery, GetFileQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetFileQuery, GetFileQueryVariables>(GetFileDocument, options);
      }
export function useGetFileLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetFileQuery, GetFileQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetFileQuery, GetFileQueryVariables>(GetFileDocument, options);
        }
export type GetFileQueryHookResult = ReturnType<typeof useGetFileQuery>;
export type GetFileLazyQueryHookResult = ReturnType<typeof useGetFileLazyQuery>;
export const DeleteFileDocument = gql`
    mutation DeleteFile($id: ID!) {
  deleteFile(id: $id)
}
    `;

/**
 * __useDeleteFileMutation__
 *
 * To run a mutation, you first call `useDeleteFileMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteFileMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteFileMutation, { data, loading, error }] = useDeleteFileMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteFileMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteFileMutation, DeleteFileMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteFileMutation, DeleteFileMutationVariables>(DeleteFileDocument, options);
      }
export type DeleteFileMutationHookResult = ReturnType<typeof useDeleteFileMutation>;
export const GetMyInvoicesDocument = gql`
    query GetMyInvoices {
  getMyInvoices {
    id
    invoiceNumber
    status
    totalAmount
    paidAmount
    balanceDueDate
    sentAt
    createdAt
  }
}
    `;

/**
 * __useGetMyInvoicesQuery__
 *
 * To run a query within a React component, call `useGetMyInvoicesQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMyInvoicesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMyInvoicesQuery({
 *   variables: {
 *   },
 * });
 */
export function useGetMyInvoicesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetMyInvoicesQuery, GetMyInvoicesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMyInvoicesQuery, GetMyInvoicesQueryVariables>(GetMyInvoicesDocument, options);
      }
export function useGetMyInvoicesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMyInvoicesQuery, GetMyInvoicesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMyInvoicesQuery, GetMyInvoicesQueryVariables>(GetMyInvoicesDocument, options);
        }
export type GetMyInvoicesQueryHookResult = ReturnType<typeof useGetMyInvoicesQuery>;
export type GetMyInvoicesLazyQueryHookResult = ReturnType<typeof useGetMyInvoicesLazyQuery>;
export const GetProjectInvoicesDocument = gql`
    query GetProjectInvoices($projectId: ID!) {
  getProjectInvoices(projectId: $projectId) {
    id
    invoiceNumber
    status
    totalAmount
    paidAmount
    balanceDueDate
    sentAt
    createdAt
  }
}
    `;

/**
 * __useGetProjectInvoicesQuery__
 *
 * To run a query within a React component, call `useGetProjectInvoicesQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetProjectInvoicesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetProjectInvoicesQuery({
 *   variables: {
 *      projectId: // value for 'projectId'
 *   },
 * });
 */
export function useGetProjectInvoicesQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetProjectInvoicesQuery, GetProjectInvoicesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetProjectInvoicesQuery, GetProjectInvoicesQueryVariables>(GetProjectInvoicesDocument, options);
      }
export function useGetProjectInvoicesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetProjectInvoicesQuery, GetProjectInvoicesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetProjectInvoicesQuery, GetProjectInvoicesQueryVariables>(GetProjectInvoicesDocument, options);
        }
export type GetProjectInvoicesQueryHookResult = ReturnType<typeof useGetProjectInvoicesQuery>;
export type GetProjectInvoicesLazyQueryHookResult = ReturnType<typeof useGetProjectInvoicesLazyQuery>;
export const GetInvoiceDocument = gql`
    query GetInvoice($id: ID!) {
  getInvoice(id: $id) {
    id
    projectId
    projectName
    clientName
    clientEmail
    projectDetails {
      projectType
      overview
      timeline
      sitePreviewUrl
      logoUrl
    }
    invoiceNumber
    status
    depositPercent
    depositAmount
    depositDueDate
    balanceDueDate
    subtotal
    discountType
    discountValue
    discountLabel
    discountAmount
    taxRate
    taxAmount
    totalAmount
    paidAmount
    notes
    paymentInstructions
    plan
    planMonthlyPrice
    planStartDate
    subscription {
      status
      currentPeriodEnd
      cancelAtPeriodEnd
    }
    sentAt
    paidAt
    createdAt
    lineItems {
      id
      feature
      description
      quantity
      unitPrice
      total
      sortOrder
    }
  }
}
    `;

/**
 * __useGetInvoiceQuery__
 *
 * To run a query within a React component, call `useGetInvoiceQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetInvoiceQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetInvoiceQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetInvoiceQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetInvoiceQuery, GetInvoiceQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetInvoiceQuery, GetInvoiceQueryVariables>(GetInvoiceDocument, options);
      }
export function useGetInvoiceLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetInvoiceQuery, GetInvoiceQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetInvoiceQuery, GetInvoiceQueryVariables>(GetInvoiceDocument, options);
        }
export type GetInvoiceQueryHookResult = ReturnType<typeof useGetInvoiceQuery>;
export type GetInvoiceLazyQueryHookResult = ReturnType<typeof useGetInvoiceLazyQuery>;
export const MarkInvoiceViewedDocument = gql`
    mutation MarkInvoiceViewed($id: ID!) {
  markInvoiceViewed(id: $id) {
    id
    status
    viewedAt
  }
}
    `;

/**
 * __useMarkInvoiceViewedMutation__
 *
 * To run a mutation, you first call `useMarkInvoiceViewedMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useMarkInvoiceViewedMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [markInvoiceViewedMutation, { data, loading, error }] = useMarkInvoiceViewedMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useMarkInvoiceViewedMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<MarkInvoiceViewedMutation, MarkInvoiceViewedMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<MarkInvoiceViewedMutation, MarkInvoiceViewedMutationVariables>(MarkInvoiceViewedDocument, options);
      }
export type MarkInvoiceViewedMutationHookResult = ReturnType<typeof useMarkInvoiceViewedMutation>;
export const GetAllInvoicesDocument = gql`
    query GetAllInvoices($status: InvoiceStatus, $overdue: Boolean) {
  getAllInvoices(status: $status, overdue: $overdue) {
    id
    projectId
    invoiceNumber
    status
    totalAmount
    paidAmount
    balanceDueDate
    sentAt
    createdAt
  }
}
    `;

/**
 * __useGetAllInvoicesQuery__
 *
 * To run a query within a React component, call `useGetAllInvoicesQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetAllInvoicesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetAllInvoicesQuery({
 *   variables: {
 *      status: // value for 'status'
 *      overdue: // value for 'overdue'
 *   },
 * });
 */
export function useGetAllInvoicesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetAllInvoicesQuery, GetAllInvoicesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetAllInvoicesQuery, GetAllInvoicesQueryVariables>(GetAllInvoicesDocument, options);
      }
export function useGetAllInvoicesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetAllInvoicesQuery, GetAllInvoicesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetAllInvoicesQuery, GetAllInvoicesQueryVariables>(GetAllInvoicesDocument, options);
        }
export type GetAllInvoicesQueryHookResult = ReturnType<typeof useGetAllInvoicesQuery>;
export type GetAllInvoicesLazyQueryHookResult = ReturnType<typeof useGetAllInvoicesLazyQuery>;
export const InvoiceDashboardSummaryDocument = gql`
    query InvoiceDashboardSummary {
  invoiceDashboardSummary {
    outstandingAmount
    outstandingCount
    overdueCount
    paidThisMonthAmount
  }
}
    `;

/**
 * __useInvoiceDashboardSummaryQuery__
 *
 * To run a query within a React component, call `useInvoiceDashboardSummaryQuery` and pass it any options that fit your needs.
 * When your component renders, `useInvoiceDashboardSummaryQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useInvoiceDashboardSummaryQuery({
 *   variables: {
 *   },
 * });
 */
export function useInvoiceDashboardSummaryQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<InvoiceDashboardSummaryQuery, InvoiceDashboardSummaryQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<InvoiceDashboardSummaryQuery, InvoiceDashboardSummaryQueryVariables>(InvoiceDashboardSummaryDocument, options);
      }
export function useInvoiceDashboardSummaryLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<InvoiceDashboardSummaryQuery, InvoiceDashboardSummaryQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<InvoiceDashboardSummaryQuery, InvoiceDashboardSummaryQueryVariables>(InvoiceDashboardSummaryDocument, options);
        }
export type InvoiceDashboardSummaryQueryHookResult = ReturnType<typeof useInvoiceDashboardSummaryQuery>;
export type InvoiceDashboardSummaryLazyQueryHookResult = ReturnType<typeof useInvoiceDashboardSummaryLazyQuery>;
export const SuggestedInvoiceLineItemsDocument = gql`
    query SuggestedInvoiceLineItems($projectId: ID!) {
  suggestedInvoiceLineItems(projectId: $projectId) {
    feature
    description
    quantity
    unitPrice
  }
  suggestedInvoicePlan(projectId: $projectId)
}
    `;

/**
 * __useSuggestedInvoiceLineItemsQuery__
 *
 * To run a query within a React component, call `useSuggestedInvoiceLineItemsQuery` and pass it any options that fit your needs.
 * When your component renders, `useSuggestedInvoiceLineItemsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSuggestedInvoiceLineItemsQuery({
 *   variables: {
 *      projectId: // value for 'projectId'
 *   },
 * });
 */
export function useSuggestedInvoiceLineItemsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<SuggestedInvoiceLineItemsQuery, SuggestedInvoiceLineItemsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SuggestedInvoiceLineItemsQuery, SuggestedInvoiceLineItemsQueryVariables>(SuggestedInvoiceLineItemsDocument, options);
      }
export function useSuggestedInvoiceLineItemsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SuggestedInvoiceLineItemsQuery, SuggestedInvoiceLineItemsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SuggestedInvoiceLineItemsQuery, SuggestedInvoiceLineItemsQueryVariables>(SuggestedInvoiceLineItemsDocument, options);
        }
export type SuggestedInvoiceLineItemsQueryHookResult = ReturnType<typeof useSuggestedInvoiceLineItemsQuery>;
export type SuggestedInvoiceLineItemsLazyQueryHookResult = ReturnType<typeof useSuggestedInvoiceLineItemsLazyQuery>;
export const CreateInvoiceDocument = gql`
    mutation CreateInvoice($input: CreateInvoiceInput!) {
  createInvoice(input: $input) {
    id
    status
  }
}
    `;

/**
 * __useCreateInvoiceMutation__
 *
 * To run a mutation, you first call `useCreateInvoiceMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateInvoiceMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createInvoiceMutation, { data, loading, error }] = useCreateInvoiceMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateInvoiceMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateInvoiceMutation, CreateInvoiceMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateInvoiceMutation, CreateInvoiceMutationVariables>(CreateInvoiceDocument, options);
      }
export type CreateInvoiceMutationHookResult = ReturnType<typeof useCreateInvoiceMutation>;
export const UpdateInvoiceDocument = gql`
    mutation UpdateInvoice($id: ID!, $input: UpdateInvoiceInput!) {
  updateInvoice(id: $id, input: $input) {
    id
    status
  }
}
    `;

/**
 * __useUpdateInvoiceMutation__
 *
 * To run a mutation, you first call `useUpdateInvoiceMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateInvoiceMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateInvoiceMutation, { data, loading, error }] = useUpdateInvoiceMutation({
 *   variables: {
 *      id: // value for 'id'
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateInvoiceMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateInvoiceMutation, UpdateInvoiceMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateInvoiceMutation, UpdateInvoiceMutationVariables>(UpdateInvoiceDocument, options);
      }
export type UpdateInvoiceMutationHookResult = ReturnType<typeof useUpdateInvoiceMutation>;
export const SendInvoiceDocument = gql`
    mutation SendInvoice($id: ID!) {
  sendInvoice(id: $id) {
    id
    status
    sentAt
  }
}
    `;

/**
 * __useSendInvoiceMutation__
 *
 * To run a mutation, you first call `useSendInvoiceMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSendInvoiceMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [sendInvoiceMutation, { data, loading, error }] = useSendInvoiceMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useSendInvoiceMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SendInvoiceMutation, SendInvoiceMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SendInvoiceMutation, SendInvoiceMutationVariables>(SendInvoiceDocument, options);
      }
export type SendInvoiceMutationHookResult = ReturnType<typeof useSendInvoiceMutation>;
export const CancelInvoiceDocument = gql`
    mutation CancelInvoice($id: ID!) {
  cancelInvoice(id: $id) {
    id
    status
  }
}
    `;

/**
 * __useCancelInvoiceMutation__
 *
 * To run a mutation, you first call `useCancelInvoiceMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCancelInvoiceMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [cancelInvoiceMutation, { data, loading, error }] = useCancelInvoiceMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useCancelInvoiceMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CancelInvoiceMutation, CancelInvoiceMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CancelInvoiceMutation, CancelInvoiceMutationVariables>(CancelInvoiceDocument, options);
      }
export type CancelInvoiceMutationHookResult = ReturnType<typeof useCancelInvoiceMutation>;
export const GetLeadsDocument = gql`
    query GetLeads($filter: LeadFilter) {
  leads(filter: $filter) {
    id
    placeId
    name
    vertical
    phone
    address
    city
    state
    email
    url
    latitude
    longitude
    kind
    reviewCount
    rating
    score
    previousScore
    pitch
    signals {
      visual
      staticV2
      code
      seo
      accessibility
      bestPractices
      performance
    }
    detectedFeatures
    notes
    hasLogo
    status
    lastSeenRunId
    projectRequestId
    followUpAt
    followUpEventUrl
    updatedAt
  }
}
    `;

/**
 * __useGetLeadsQuery__
 *
 * To run a query within a React component, call `useGetLeadsQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetLeadsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetLeadsQuery({
 *   variables: {
 *      filter: // value for 'filter'
 *   },
 * });
 */
export function useGetLeadsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetLeadsQuery, GetLeadsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetLeadsQuery, GetLeadsQueryVariables>(GetLeadsDocument, options);
      }
export function useGetLeadsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetLeadsQuery, GetLeadsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetLeadsQuery, GetLeadsQueryVariables>(GetLeadsDocument, options);
        }
export type GetLeadsQueryHookResult = ReturnType<typeof useGetLeadsQuery>;
export type GetLeadsLazyQueryHookResult = ReturnType<typeof useGetLeadsLazyQuery>;
export const GetDiscoveryRunsDocument = gql`
    query GetDiscoveryRuns {
  discoveryRuns {
    id
    externalRunId
    city
    state
    ranAt
    pitchThreshold
    leadCount
    pitchCount
    maybeThreshold
    maybeCount
    greenfieldCount
    deadSiteCount
    parkedDomainCount
    socialPageCount
    unreachableCount
    foundCount
    truncatedQueries
    costUsd
  }
}
    `;

/**
 * __useGetDiscoveryRunsQuery__
 *
 * To run a query within a React component, call `useGetDiscoveryRunsQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetDiscoveryRunsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetDiscoveryRunsQuery({
 *   variables: {
 *   },
 * });
 */
export function useGetDiscoveryRunsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetDiscoveryRunsQuery, GetDiscoveryRunsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetDiscoveryRunsQuery, GetDiscoveryRunsQueryVariables>(GetDiscoveryRunsDocument, options);
      }
export function useGetDiscoveryRunsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetDiscoveryRunsQuery, GetDiscoveryRunsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetDiscoveryRunsQuery, GetDiscoveryRunsQueryVariables>(GetDiscoveryRunsDocument, options);
        }
export type GetDiscoveryRunsQueryHookResult = ReturnType<typeof useGetDiscoveryRunsQuery>;
export type GetDiscoveryRunsLazyQueryHookResult = ReturnType<typeof useGetDiscoveryRunsLazyQuery>;
export const SetLeadStatusDocument = gql`
    mutation SetLeadStatus($leadId: ID!, $status: LeadStatus!, $note: String) {
  setLeadStatus(leadId: $leadId, status: $status, note: $note) {
    id
    status
    followUpAt
    followUpEventUrl
    updatedAt
  }
}
    `;

/**
 * __useSetLeadStatusMutation__
 *
 * To run a mutation, you first call `useSetLeadStatusMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSetLeadStatusMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [setLeadStatusMutation, { data, loading, error }] = useSetLeadStatusMutation({
 *   variables: {
 *      leadId: // value for 'leadId'
 *      status: // value for 'status'
 *      note: // value for 'note'
 *   },
 * });
 */
export function useSetLeadStatusMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SetLeadStatusMutation, SetLeadStatusMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SetLeadStatusMutation, SetLeadStatusMutationVariables>(SetLeadStatusDocument, options);
      }
export type SetLeadStatusMutationHookResult = ReturnType<typeof useSetLeadStatusMutation>;
export const GetLeadActivityDocument = gql`
    query GetLeadActivity($leadId: ID!) {
  leadActivity(leadId: $leadId) {
    id
    status
    note
    followUpAt
    createdAt
  }
}
    `;

/**
 * __useGetLeadActivityQuery__
 *
 * To run a query within a React component, call `useGetLeadActivityQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetLeadActivityQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetLeadActivityQuery({
 *   variables: {
 *      leadId: // value for 'leadId'
 *   },
 * });
 */
export function useGetLeadActivityQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetLeadActivityQuery, GetLeadActivityQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetLeadActivityQuery, GetLeadActivityQueryVariables>(GetLeadActivityDocument, options);
      }
export function useGetLeadActivityLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetLeadActivityQuery, GetLeadActivityQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetLeadActivityQuery, GetLeadActivityQueryVariables>(GetLeadActivityDocument, options);
        }
export type GetLeadActivityQueryHookResult = ReturnType<typeof useGetLeadActivityQuery>;
export type GetLeadActivityLazyQueryHookResult = ReturnType<typeof useGetLeadActivityLazyQuery>;
export const ScheduleLeadFollowUpDocument = gql`
    mutation ScheduleLeadFollowUp($leadId: ID!, $followUpAt: String!, $timeZone: String!, $note: String) {
  scheduleLeadFollowUp(
    leadId: $leadId
    followUpAt: $followUpAt
    timeZone: $timeZone
    note: $note
  ) {
    calendarStatus
    lead {
      id
      status
      followUpAt
      followUpEventUrl
      updatedAt
    }
  }
}
    `;

/**
 * __useScheduleLeadFollowUpMutation__
 *
 * To run a mutation, you first call `useScheduleLeadFollowUpMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useScheduleLeadFollowUpMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [scheduleLeadFollowUpMutation, { data, loading, error }] = useScheduleLeadFollowUpMutation({
 *   variables: {
 *      leadId: // value for 'leadId'
 *      followUpAt: // value for 'followUpAt'
 *      timeZone: // value for 'timeZone'
 *      note: // value for 'note'
 *   },
 * });
 */
export function useScheduleLeadFollowUpMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ScheduleLeadFollowUpMutation, ScheduleLeadFollowUpMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ScheduleLeadFollowUpMutation, ScheduleLeadFollowUpMutationVariables>(ScheduleLeadFollowUpDocument, options);
      }
export type ScheduleLeadFollowUpMutationHookResult = ReturnType<typeof useScheduleLeadFollowUpMutation>;
export const SyncLeadFollowUpDocument = gql`
    mutation SyncLeadFollowUp($leadId: ID!, $timeZone: String!) {
  syncLeadFollowUp(leadId: $leadId, timeZone: $timeZone) {
    calendarStatus
    lead {
      id
      status
      followUpAt
      followUpEventUrl
      updatedAt
    }
  }
}
    `;

/**
 * __useSyncLeadFollowUpMutation__
 *
 * To run a mutation, you first call `useSyncLeadFollowUpMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSyncLeadFollowUpMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [syncLeadFollowUpMutation, { data, loading, error }] = useSyncLeadFollowUpMutation({
 *   variables: {
 *      leadId: // value for 'leadId'
 *      timeZone: // value for 'timeZone'
 *   },
 * });
 */
export function useSyncLeadFollowUpMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SyncLeadFollowUpMutation, SyncLeadFollowUpMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SyncLeadFollowUpMutation, SyncLeadFollowUpMutationVariables>(SyncLeadFollowUpDocument, options);
      }
export type SyncLeadFollowUpMutationHookResult = ReturnType<typeof useSyncLeadFollowUpMutation>;
export const GetLeadSiteContentDocument = gql`
    query GetLeadSiteContent($leadId: ID!) {
  lead(leadId: $leadId) {
    id
    hasLogo
    screenshotUrl
    siteContent {
      siteName
      tagline
      headline
      about
      logoUrl
      heroCandidates
      images {
        url
        alt
        kind
      }
      brandColors {
        primary
        secondary
        accent
        background
        text
      }
      socials {
        platform
        url
      }
      hours
    }
  }
}
    `;

/**
 * __useGetLeadSiteContentQuery__
 *
 * To run a query within a React component, call `useGetLeadSiteContentQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetLeadSiteContentQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetLeadSiteContentQuery({
 *   variables: {
 *      leadId: // value for 'leadId'
 *   },
 * });
 */
export function useGetLeadSiteContentQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetLeadSiteContentQuery, GetLeadSiteContentQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetLeadSiteContentQuery, GetLeadSiteContentQueryVariables>(GetLeadSiteContentDocument, options);
      }
export function useGetLeadSiteContentLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetLeadSiteContentQuery, GetLeadSiteContentQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetLeadSiteContentQuery, GetLeadSiteContentQueryVariables>(GetLeadSiteContentDocument, options);
        }
export type GetLeadSiteContentQueryHookResult = ReturnType<typeof useGetLeadSiteContentQuery>;
export type GetLeadSiteContentLazyQueryHookResult = ReturnType<typeof useGetLeadSiteContentLazyQuery>;
export const ConvertLeadToProjectRequestDocument = gql`
    mutation ConvertLeadToProjectRequest($leadId: ID!, $images: [LeadConversionImageInput!]!) {
  convertLeadToProjectRequest(leadId: $leadId, images: $images) {
    failedImageUrls
    lead {
      id
      projectRequestId
      updatedAt
    }
  }
}
    `;

/**
 * __useConvertLeadToProjectRequestMutation__
 *
 * To run a mutation, you first call `useConvertLeadToProjectRequestMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useConvertLeadToProjectRequestMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [convertLeadToProjectRequestMutation, { data, loading, error }] = useConvertLeadToProjectRequestMutation({
 *   variables: {
 *      leadId: // value for 'leadId'
 *      images: // value for 'images'
 *   },
 * });
 */
export function useConvertLeadToProjectRequestMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ConvertLeadToProjectRequestMutation, ConvertLeadToProjectRequestMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ConvertLeadToProjectRequestMutation, ConvertLeadToProjectRequestMutationVariables>(ConvertLeadToProjectRequestDocument, options);
      }
export type ConvertLeadToProjectRequestMutationHookResult = ReturnType<typeof useConvertLeadToProjectRequestMutation>;
export const SendProjectRequestEmailDocument = gql`
    mutation SendProjectRequestEmail($leadId: ID!, $email: String) {
  sendProjectRequestEmail(leadId: $leadId, email: $email) {
    id
    email
    status
    followUpAt
    followUpEventUrl
    updatedAt
  }
}
    `;

/**
 * __useSendProjectRequestEmailMutation__
 *
 * To run a mutation, you first call `useSendProjectRequestEmailMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSendProjectRequestEmailMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [sendProjectRequestEmailMutation, { data, loading, error }] = useSendProjectRequestEmailMutation({
 *   variables: {
 *      leadId: // value for 'leadId'
 *      email: // value for 'email'
 *   },
 * });
 */
export function useSendProjectRequestEmailMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SendProjectRequestEmailMutation, SendProjectRequestEmailMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SendProjectRequestEmailMutation, SendProjectRequestEmailMutationVariables>(SendProjectRequestEmailDocument, options);
      }
export type SendProjectRequestEmailMutationHookResult = ReturnType<typeof useSendProjectRequestEmailMutation>;
export const GetProjectsDocument = gql`
    query GetProjects($filter: ProjectFilter, $userEmail: String) {
  projects(filter: $filter, userEmail: $userEmail) {
    ...ProjectDisplay
  }
}
    ${ProjectDisplayFragmentDoc}`;

/**
 * __useGetProjectsQuery__
 *
 * To run a query within a React component, call `useGetProjectsQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetProjectsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetProjectsQuery({
 *   variables: {
 *      filter: // value for 'filter'
 *      userEmail: // value for 'userEmail'
 *   },
 * });
 */
export function useGetProjectsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetProjectsQuery, GetProjectsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetProjectsQuery, GetProjectsQueryVariables>(GetProjectsDocument, options);
      }
export function useGetProjectsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetProjectsQuery, GetProjectsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetProjectsQuery, GetProjectsQueryVariables>(GetProjectsDocument, options);
        }
export type GetProjectsQueryHookResult = ReturnType<typeof useGetProjectsQuery>;
export type GetProjectsLazyQueryHookResult = ReturnType<typeof useGetProjectsLazyQuery>;
export const GetFeaturedProjectsDocument = gql`
    query GetFeaturedProjects($userEmail: String) {
  featuredProjects(userEmail: $userEmail) {
    ...ProjectDisplay
  }
}
    ${ProjectDisplayFragmentDoc}`;

/**
 * __useGetFeaturedProjectsQuery__
 *
 * To run a query within a React component, call `useGetFeaturedProjectsQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetFeaturedProjectsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetFeaturedProjectsQuery({
 *   variables: {
 *      userEmail: // value for 'userEmail'
 *   },
 * });
 */
export function useGetFeaturedProjectsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetFeaturedProjectsQuery, GetFeaturedProjectsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetFeaturedProjectsQuery, GetFeaturedProjectsQueryVariables>(GetFeaturedProjectsDocument, options);
      }
export function useGetFeaturedProjectsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetFeaturedProjectsQuery, GetFeaturedProjectsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetFeaturedProjectsQuery, GetFeaturedProjectsQueryVariables>(GetFeaturedProjectsDocument, options);
        }
export type GetFeaturedProjectsQueryHookResult = ReturnType<typeof useGetFeaturedProjectsQuery>;
export type GetFeaturedProjectsLazyQueryHookResult = ReturnType<typeof useGetFeaturedProjectsLazyQuery>;
export const GetProjectBySlugDocument = gql`
    query GetProjectBySlug($slug: String!) {
  projectBySlug(slug: $slug) {
    id
    title
    projectName
    description
    overview
    projectType
    budget
    features
    techStack
    status
    progressPercentage
    priority
    startDate
    estimatedCompletionDate
    actualCompletionDate
    internalNotes
    repositoryUrl
    liveUrl
    stagingUrl
    featured
    logo
    sitePreviewUrl
    createdAt
    updatedAt
    clientId
    developerId
    requestId
    client {
      ...UserDisplay
      avatarUrl
      logo
    }
    developer {
      ...UserDisplay
      avatarUrl
    }
    collaborators {
      id
      role
      joinedAt
      user {
        ...UserDisplay
      }
    }
    statusUpdates {
      id
      entityType
      entityId
      oldStatus
      newStatus
      progressPercentage
      updateMessage
      isClientVisible
      updatedBy
      createdAt
      updatedByUser {
        ...UserDisplay
      }
    }
  }
}
    ${UserDisplayFragmentDoc}`;

/**
 * __useGetProjectBySlugQuery__
 *
 * To run a query within a React component, call `useGetProjectBySlugQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetProjectBySlugQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetProjectBySlugQuery({
 *   variables: {
 *      slug: // value for 'slug'
 *   },
 * });
 */
export function useGetProjectBySlugQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetProjectBySlugQuery, GetProjectBySlugQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetProjectBySlugQuery, GetProjectBySlugQueryVariables>(GetProjectBySlugDocument, options);
      }
export function useGetProjectBySlugLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetProjectBySlugQuery, GetProjectBySlugQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetProjectBySlugQuery, GetProjectBySlugQueryVariables>(GetProjectBySlugDocument, options);
        }
export type GetProjectBySlugQueryHookResult = ReturnType<typeof useGetProjectBySlugQuery>;
export type GetProjectBySlugLazyQueryHookResult = ReturnType<typeof useGetProjectBySlugLazyQuery>;
export const UpdateProjectDocument = gql`
    mutation UpdateProject($id: ID!, $featured: Boolean, $liveUrl: String, $overview: String) {
  updateProject(
    id: $id
    input: {featured: $featured, liveUrl: $liveUrl, overview: $overview}
  ) {
    id
    featured
    liveUrl
    overview
  }
}
    `;

/**
 * __useUpdateProjectMutation__
 *
 * To run a mutation, you first call `useUpdateProjectMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateProjectMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateProjectMutation, { data, loading, error }] = useUpdateProjectMutation({
 *   variables: {
 *      id: // value for 'id'
 *      featured: // value for 'featured'
 *      liveUrl: // value for 'liveUrl'
 *      overview: // value for 'overview'
 *   },
 * });
 */
export function useUpdateProjectMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateProjectMutation, UpdateProjectMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateProjectMutation, UpdateProjectMutationVariables>(UpdateProjectDocument, options);
      }
export type UpdateProjectMutationHookResult = ReturnType<typeof useUpdateProjectMutation>;
export const AssignProjectDocument = gql`
    mutation AssignProject($projectId: ID!, $developerId: ID!) {
  assignProject(projectId: $projectId, developerId: $developerId) {
    ...DashboardProject
  }
}
    ${DashboardProjectFragmentDoc}`;

/**
 * __useAssignProjectMutation__
 *
 * To run a mutation, you first call `useAssignProjectMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useAssignProjectMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [assignProjectMutation, { data, loading, error }] = useAssignProjectMutation({
 *   variables: {
 *      projectId: // value for 'projectId'
 *      developerId: // value for 'developerId'
 *   },
 * });
 */
export function useAssignProjectMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<AssignProjectMutation, AssignProjectMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<AssignProjectMutation, AssignProjectMutationVariables>(AssignProjectDocument, options);
      }
export type AssignProjectMutationHookResult = ReturnType<typeof useAssignProjectMutation>;
export const ProvisionProjectRepoDocument = gql`
    mutation ProvisionProjectRepo($projectId: ID!) {
  provisionProjectRepo(projectId: $projectId) {
    id
    projectName
    repositoryUrl
    stagingUrl
  }
}
    `;

/**
 * __useProvisionProjectRepoMutation__
 *
 * To run a mutation, you first call `useProvisionProjectRepoMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useProvisionProjectRepoMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [provisionProjectRepoMutation, { data, loading, error }] = useProvisionProjectRepoMutation({
 *   variables: {
 *      projectId: // value for 'projectId'
 *   },
 * });
 */
export function useProvisionProjectRepoMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ProvisionProjectRepoMutation, ProvisionProjectRepoMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ProvisionProjectRepoMutation, ProvisionProjectRepoMutationVariables>(ProvisionProjectRepoDocument, options);
      }
export type ProvisionProjectRepoMutationHookResult = ReturnType<typeof useProvisionProjectRepoMutation>;
export const UpdateProjectStatusDocument = gql`
    mutation UpdateProjectStatus($id: ID!, $status: String!, $progressPercentage: Float, $updateMessage: String, $isClientVisible: Boolean) {
  updateProjectStatus(
    id: $id
    status: $status
    progressPercentage: $progressPercentage
    updateMessage: $updateMessage
    isClientVisible: $isClientVisible
  ) {
    id
    entityType
    entityId
    oldStatus
    newStatus
    progressPercentage
    updateMessage
    isClientVisible
    updatedBy
    createdAt
    updatedByUser {
      ...UserDisplay
    }
  }
}
    ${UserDisplayFragmentDoc}`;

/**
 * __useUpdateProjectStatusMutation__
 *
 * To run a mutation, you first call `useUpdateProjectStatusMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateProjectStatusMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateProjectStatusMutation, { data, loading, error }] = useUpdateProjectStatusMutation({
 *   variables: {
 *      id: // value for 'id'
 *      status: // value for 'status'
 *      progressPercentage: // value for 'progressPercentage'
 *      updateMessage: // value for 'updateMessage'
 *      isClientVisible: // value for 'isClientVisible'
 *   },
 * });
 */
export function useUpdateProjectStatusMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateProjectStatusMutation, UpdateProjectStatusMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateProjectStatusMutation, UpdateProjectStatusMutationVariables>(UpdateProjectStatusDocument, options);
      }
export type UpdateProjectStatusMutationHookResult = ReturnType<typeof useUpdateProjectStatusMutation>;
export const GetProjectRequestsDocument = gql`
    query GetProjectRequests {
  projectRequests {
    ...ProjectRequestDisplay
  }
}
    ${ProjectRequestDisplayFragmentDoc}`;

/**
 * __useGetProjectRequestsQuery__
 *
 * To run a query within a React component, call `useGetProjectRequestsQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetProjectRequestsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetProjectRequestsQuery({
 *   variables: {
 *   },
 * });
 */
export function useGetProjectRequestsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetProjectRequestsQuery, GetProjectRequestsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetProjectRequestsQuery, GetProjectRequestsQueryVariables>(GetProjectRequestsDocument, options);
      }
export function useGetProjectRequestsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetProjectRequestsQuery, GetProjectRequestsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetProjectRequestsQuery, GetProjectRequestsQueryVariables>(GetProjectRequestsDocument, options);
        }
export type GetProjectRequestsQueryHookResult = ReturnType<typeof useGetProjectRequestsQuery>;
export type GetProjectRequestsLazyQueryHookResult = ReturnType<typeof useGetProjectRequestsLazyQuery>;
export const GetProjectRequestByIdDocument = gql`
    query GetProjectRequestById($id: ID!) {
  projectRequest(id: $id) {
    ...ProjectRequestDisplay
  }
}
    ${ProjectRequestDisplayFragmentDoc}`;

/**
 * __useGetProjectRequestByIdQuery__
 *
 * To run a query within a React component, call `useGetProjectRequestByIdQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetProjectRequestByIdQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetProjectRequestByIdQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetProjectRequestByIdQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetProjectRequestByIdQuery, GetProjectRequestByIdQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetProjectRequestByIdQuery, GetProjectRequestByIdQueryVariables>(GetProjectRequestByIdDocument, options);
      }
export function useGetProjectRequestByIdLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetProjectRequestByIdQuery, GetProjectRequestByIdQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetProjectRequestByIdQuery, GetProjectRequestByIdQueryVariables>(GetProjectRequestByIdDocument, options);
        }
export type GetProjectRequestByIdQueryHookResult = ReturnType<typeof useGetProjectRequestByIdQuery>;
export type GetProjectRequestByIdLazyQueryHookResult = ReturnType<typeof useGetProjectRequestByIdLazyQuery>;
export const CreateProjectRequestDocument = gql`
    mutation CreateProjectRequest($input: CreateProjectRequestInput!) {
  createProjectRequest(input: $input) {
    id
    projectName
    title
    overview
    description
    projectType
    budget
    timeline
    features
    contactPreference
    additionalInfo
    status
    createdAt
    updatedAt
  }
}
    `;

/**
 * __useCreateProjectRequestMutation__
 *
 * To run a mutation, you first call `useCreateProjectRequestMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateProjectRequestMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createProjectRequestMutation, { data, loading, error }] = useCreateProjectRequestMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateProjectRequestMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateProjectRequestMutation, CreateProjectRequestMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateProjectRequestMutation, CreateProjectRequestMutationVariables>(CreateProjectRequestDocument, options);
      }
export type CreateProjectRequestMutationHookResult = ReturnType<typeof useCreateProjectRequestMutation>;
export const CreateProjectRequestOnBehalfDocument = gql`
    mutation CreateProjectRequestOnBehalf($input: CreateProjectRequestOnBehalfInput!) {
  createProjectRequestOnBehalf(input: $input) {
    id
    projectName
    contactEmail
    status
  }
}
    `;

/**
 * __useCreateProjectRequestOnBehalfMutation__
 *
 * To run a mutation, you first call `useCreateProjectRequestOnBehalfMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateProjectRequestOnBehalfMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createProjectRequestOnBehalfMutation, { data, loading, error }] = useCreateProjectRequestOnBehalfMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateProjectRequestOnBehalfMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateProjectRequestOnBehalfMutation, CreateProjectRequestOnBehalfMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateProjectRequestOnBehalfMutation, CreateProjectRequestOnBehalfMutationVariables>(CreateProjectRequestOnBehalfDocument, options);
      }
export type CreateProjectRequestOnBehalfMutationHookResult = ReturnType<typeof useCreateProjectRequestOnBehalfMutation>;
export const ResendProjectRequestClaimEmailDocument = gql`
    mutation ResendProjectRequestClaimEmail($id: ID!) {
  resendProjectRequestClaimEmail(id: $id)
}
    `;

/**
 * __useResendProjectRequestClaimEmailMutation__
 *
 * To run a mutation, you first call `useResendProjectRequestClaimEmailMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useResendProjectRequestClaimEmailMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [resendProjectRequestClaimEmailMutation, { data, loading, error }] = useResendProjectRequestClaimEmailMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useResendProjectRequestClaimEmailMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ResendProjectRequestClaimEmailMutation, ResendProjectRequestClaimEmailMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ResendProjectRequestClaimEmailMutation, ResendProjectRequestClaimEmailMutationVariables>(ResendProjectRequestClaimEmailDocument, options);
      }
export type ResendProjectRequestClaimEmailMutationHookResult = ReturnType<typeof useResendProjectRequestClaimEmailMutation>;
export const ClaimProjectRequestDocument = gql`
    mutation ClaimProjectRequest($token: String!) {
  claimProjectRequest(token: $token) {
    projectRequestId
    errorCode
  }
}
    `;

/**
 * __useClaimProjectRequestMutation__
 *
 * To run a mutation, you first call `useClaimProjectRequestMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useClaimProjectRequestMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [claimProjectRequestMutation, { data, loading, error }] = useClaimProjectRequestMutation({
 *   variables: {
 *      token: // value for 'token'
 *   },
 * });
 */
export function useClaimProjectRequestMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ClaimProjectRequestMutation, ClaimProjectRequestMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ClaimProjectRequestMutation, ClaimProjectRequestMutationVariables>(ClaimProjectRequestDocument, options);
      }
export type ClaimProjectRequestMutationHookResult = ReturnType<typeof useClaimProjectRequestMutation>;
export const InferProjectDetailsDocument = gql`
    mutation InferProjectDetails($input: ProjectInferenceInput!) {
  inferProjectDetails(input: $input) {
    projectType
    features
    title
    overview
  }
}
    `;

/**
 * __useInferProjectDetailsMutation__
 *
 * To run a mutation, you first call `useInferProjectDetailsMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useInferProjectDetailsMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [inferProjectDetailsMutation, { data, loading, error }] = useInferProjectDetailsMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useInferProjectDetailsMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<InferProjectDetailsMutation, InferProjectDetailsMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<InferProjectDetailsMutation, InferProjectDetailsMutationVariables>(InferProjectDetailsDocument, options);
      }
export type InferProjectDetailsMutationHookResult = ReturnType<typeof useInferProjectDetailsMutation>;
export const ApproveProjectRequestDocument = gql`
    mutation ApproveProjectRequest($id: ID!, $input: ApproveProjectRequestInput) {
  approveProjectRequest(id: $id, input: $input)
}
    `;

/**
 * __useApproveProjectRequestMutation__
 *
 * To run a mutation, you first call `useApproveProjectRequestMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useApproveProjectRequestMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [approveProjectRequestMutation, { data, loading, error }] = useApproveProjectRequestMutation({
 *   variables: {
 *      id: // value for 'id'
 *      input: // value for 'input'
 *   },
 * });
 */
export function useApproveProjectRequestMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ApproveProjectRequestMutation, ApproveProjectRequestMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ApproveProjectRequestMutation, ApproveProjectRequestMutationVariables>(ApproveProjectRequestDocument, options);
      }
export type ApproveProjectRequestMutationHookResult = ReturnType<typeof useApproveProjectRequestMutation>;
export const UpdateProjectRequestDocument = gql`
    mutation UpdateProjectRequest($id: ID!, $input: CreateProjectRequestInput!) {
  updateProjectRequest(id: $id, input: $input) {
    id
    description
    budget
    timeline
    features
    additionalInfo
    updatedAt
  }
}
    `;

/**
 * __useUpdateProjectRequestMutation__
 *
 * To run a mutation, you first call `useUpdateProjectRequestMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateProjectRequestMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateProjectRequestMutation, { data, loading, error }] = useUpdateProjectRequestMutation({
 *   variables: {
 *      id: // value for 'id'
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateProjectRequestMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateProjectRequestMutation, UpdateProjectRequestMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateProjectRequestMutation, UpdateProjectRequestMutationVariables>(UpdateProjectRequestDocument, options);
      }
export type UpdateProjectRequestMutationHookResult = ReturnType<typeof useUpdateProjectRequestMutation>;
export const UpdateProjectRequestStatusDocument = gql`
    mutation UpdateProjectRequestStatus($id: ID!, $status: String!) {
  updateProjectRequestStatus(id: $id, status: $status) {
    id
    status
    updatedAt
  }
}
    `;

/**
 * __useUpdateProjectRequestStatusMutation__
 *
 * To run a mutation, you first call `useUpdateProjectRequestStatusMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateProjectRequestStatusMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateProjectRequestStatusMutation, { data, loading, error }] = useUpdateProjectRequestStatusMutation({
 *   variables: {
 *      id: // value for 'id'
 *      status: // value for 'status'
 *   },
 * });
 */
export function useUpdateProjectRequestStatusMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateProjectRequestStatusMutation, UpdateProjectRequestStatusMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateProjectRequestStatusMutation, UpdateProjectRequestStatusMutationVariables>(UpdateProjectRequestStatusDocument, options);
      }
export type UpdateProjectRequestStatusMutationHookResult = ReturnType<typeof useUpdateProjectRequestStatusMutation>;
export const GetSiteEditorDocument = gql`
    query GetSiteEditor($projectId: ID!) {
  siteEditor(projectId: $projectId) {
    access {
      canOpen
      canEditText
      canReplacePhoto
      canEditGallery
      canRequestAiChange
      canRequestQuote
    }
    setup {
      bridgeInstalled
      imageHostAllowed
      aiWorkflowPresent
    }
    manifest {
      commitSha
      indexedAt
      slots {
        id
        kind
        value
        context
      }
    }
    draft {
      ...SiteEditFields
    }
    staleSlotIds
    inProgress {
      ...SiteEditFields
    }
    latestFailed {
      ...SiteEditFields
    }
  }
}
    ${SiteEditFieldsFragmentDoc}`;

/**
 * __useGetSiteEditorQuery__
 *
 * To run a query within a React component, call `useGetSiteEditorQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetSiteEditorQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetSiteEditorQuery({
 *   variables: {
 *      projectId: // value for 'projectId'
 *   },
 * });
 */
export function useGetSiteEditorQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetSiteEditorQuery, GetSiteEditorQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetSiteEditorQuery, GetSiteEditorQueryVariables>(GetSiteEditorDocument, options);
      }
export function useGetSiteEditorLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetSiteEditorQuery, GetSiteEditorQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetSiteEditorQuery, GetSiteEditorQueryVariables>(GetSiteEditorDocument, options);
        }
export type GetSiteEditorQueryHookResult = ReturnType<typeof useGetSiteEditorQuery>;
export type GetSiteEditorLazyQueryHookResult = ReturnType<typeof useGetSiteEditorLazyQuery>;
export const GetSiteEditDocument = gql`
    query GetSiteEdit($id: ID!) {
  siteEdit(id: $id) {
    ...SiteEditFields
  }
}
    ${SiteEditFieldsFragmentDoc}`;

/**
 * __useGetSiteEditQuery__
 *
 * To run a query within a React component, call `useGetSiteEditQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetSiteEditQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetSiteEditQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetSiteEditQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetSiteEditQuery, GetSiteEditQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetSiteEditQuery, GetSiteEditQueryVariables>(GetSiteEditDocument, options);
      }
export function useGetSiteEditLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetSiteEditQuery, GetSiteEditQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetSiteEditQuery, GetSiteEditQueryVariables>(GetSiteEditDocument, options);
        }
export type GetSiteEditQueryHookResult = ReturnType<typeof useGetSiteEditQuery>;
export type GetSiteEditLazyQueryHookResult = ReturnType<typeof useGetSiteEditLazyQuery>;
export const GetSiteEditsDocument = gql`
    query GetSiteEdits($projectId: ID!) {
  siteEdits(projectId: $projectId) {
    ...SiteEditFields
  }
}
    ${SiteEditFieldsFragmentDoc}`;

/**
 * __useGetSiteEditsQuery__
 *
 * To run a query within a React component, call `useGetSiteEditsQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetSiteEditsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetSiteEditsQuery({
 *   variables: {
 *      projectId: // value for 'projectId'
 *   },
 * });
 */
export function useGetSiteEditsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetSiteEditsQuery, GetSiteEditsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetSiteEditsQuery, GetSiteEditsQueryVariables>(GetSiteEditsDocument, options);
      }
export function useGetSiteEditsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetSiteEditsQuery, GetSiteEditsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetSiteEditsQuery, GetSiteEditsQueryVariables>(GetSiteEditsDocument, options);
        }
export type GetSiteEditsQueryHookResult = ReturnType<typeof useGetSiteEditsQuery>;
export type GetSiteEditsLazyQueryHookResult = ReturnType<typeof useGetSiteEditsLazyQuery>;
export const SaveSiteDraftDocument = gql`
    mutation SaveSiteDraft($projectId: ID!, $changes: [SiteChangeInput!]!, $commitSha: String!, $draftUpdatedAt: String) {
  saveSiteDraft(
    projectId: $projectId
    changes: $changes
    commitSha: $commitSha
    draftUpdatedAt: $draftUpdatedAt
  ) {
    ...SiteEditFields
  }
}
    ${SiteEditFieldsFragmentDoc}`;

/**
 * __useSaveSiteDraftMutation__
 *
 * To run a mutation, you first call `useSaveSiteDraftMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSaveSiteDraftMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [saveSiteDraftMutation, { data, loading, error }] = useSaveSiteDraftMutation({
 *   variables: {
 *      projectId: // value for 'projectId'
 *      changes: // value for 'changes'
 *      commitSha: // value for 'commitSha'
 *      draftUpdatedAt: // value for 'draftUpdatedAt'
 *   },
 * });
 */
export function useSaveSiteDraftMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SaveSiteDraftMutation, SaveSiteDraftMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SaveSiteDraftMutation, SaveSiteDraftMutationVariables>(SaveSiteDraftDocument, options);
      }
export type SaveSiteDraftMutationHookResult = ReturnType<typeof useSaveSiteDraftMutation>;
export const PublishSiteEditDocument = gql`
    mutation PublishSiteEdit($id: ID!) {
  publishSiteEdit(id: $id) {
    ...SiteEditFields
  }
}
    ${SiteEditFieldsFragmentDoc}`;

/**
 * __usePublishSiteEditMutation__
 *
 * To run a mutation, you first call `usePublishSiteEditMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePublishSiteEditMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [publishSiteEditMutation, { data, loading, error }] = usePublishSiteEditMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function usePublishSiteEditMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PublishSiteEditMutation, PublishSiteEditMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PublishSiteEditMutation, PublishSiteEditMutationVariables>(PublishSiteEditDocument, options);
      }
export type PublishSiteEditMutationHookResult = ReturnType<typeof usePublishSiteEditMutation>;
export const DiscardSiteEditDocument = gql`
    mutation DiscardSiteEdit($id: ID!) {
  discardSiteEdit(id: $id) {
    ...SiteEditFields
  }
}
    ${SiteEditFieldsFragmentDoc}`;

/**
 * __useDiscardSiteEditMutation__
 *
 * To run a mutation, you first call `useDiscardSiteEditMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDiscardSiteEditMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [discardSiteEditMutation, { data, loading, error }] = useDiscardSiteEditMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDiscardSiteEditMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DiscardSiteEditMutation, DiscardSiteEditMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DiscardSiteEditMutation, DiscardSiteEditMutationVariables>(DiscardSiteEditDocument, options);
      }
export type DiscardSiteEditMutationHookResult = ReturnType<typeof useDiscardSiteEditMutation>;
export const RevertSiteEditDocument = gql`
    mutation RevertSiteEdit($id: ID!) {
  revertSiteEdit(id: $id) {
    ...SiteEditFields
  }
}
    ${SiteEditFieldsFragmentDoc}`;

/**
 * __useRevertSiteEditMutation__
 *
 * To run a mutation, you first call `useRevertSiteEditMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRevertSiteEditMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [revertSiteEditMutation, { data, loading, error }] = useRevertSiteEditMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useRevertSiteEditMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RevertSiteEditMutation, RevertSiteEditMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RevertSiteEditMutation, RevertSiteEditMutationVariables>(RevertSiteEditDocument, options);
      }
export type RevertSiteEditMutationHookResult = ReturnType<typeof useRevertSiteEditMutation>;
export const GetMeDocument = gql`
    query GetMe {
  me {
    id
    clerkId
    email
    firstName
    lastName
    role
    bio
    skills
    portfolio
    hourlyRate
    availability
    avatarUrl
    logo
    createdAt
    updatedAt
  }
}
    `;

/**
 * __useGetMeQuery__
 *
 * To run a query within a React component, call `useGetMeQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMeQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMeQuery({
 *   variables: {
 *   },
 * });
 */
export function useGetMeQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<GetMeQuery, GetMeQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMeQuery, GetMeQueryVariables>(GetMeDocument, options);
      }
export function useGetMeLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMeQuery, GetMeQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMeQuery, GetMeQueryVariables>(GetMeDocument, options);
        }
export type GetMeQueryHookResult = ReturnType<typeof useGetMeQuery>;
export type GetMeLazyQueryHookResult = ReturnType<typeof useGetMeLazyQuery>;
export const GetUserDocument = gql`
    query GetUser($id: ID!) {
  user(id: $id) {
    id
    clerkId
    email
    firstName
    lastName
    role
    bio
    skills
    portfolio
    hourlyRate
    availability
    avatarUrl
    createdAt
    updatedAt
  }
}
    `;

/**
 * __useGetUserQuery__
 *
 * To run a query within a React component, call `useGetUserQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetUserQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetUserQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetUserQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetUserQuery, GetUserQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetUserQuery, GetUserQueryVariables>(GetUserDocument, options);
      }
export function useGetUserLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetUserQuery, GetUserQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetUserQuery, GetUserQueryVariables>(GetUserDocument, options);
        }
export type GetUserQueryHookResult = ReturnType<typeof useGetUserQuery>;
export type GetUserLazyQueryHookResult = ReturnType<typeof useGetUserLazyQuery>;
export const UpdateUserDocument = gql`
    mutation UpdateUser($id: ID!, $input: UpdateUserInput!) {
  updateUser(id: $id, input: $input) {
    id
    firstName
    lastName
    bio
    skills
    portfolio
    hourlyRate
    availability
    updatedAt
  }
}
    `;

/**
 * __useUpdateUserMutation__
 *
 * To run a mutation, you first call `useUpdateUserMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateUserMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateUserMutation, { data, loading, error }] = useUpdateUserMutation({
 *   variables: {
 *      id: // value for 'id'
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateUserMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateUserMutation, UpdateUserMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateUserMutation, UpdateUserMutationVariables>(UpdateUserDocument, options);
      }
export type UpdateUserMutationHookResult = ReturnType<typeof useUpdateUserMutation>;