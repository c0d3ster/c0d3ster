import { GraphQLError } from 'graphql'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sendProjectRequestClaimEmail } from '@/emails'
import {
  LeadStatus,
  ProjectFeature,
  ProjectPriority,
  ProjectStatus,
  ProjectType,
} from '@/graphql/schema'
import { db } from '@/libs/DB'
import { schemas } from '@/models'
import { isAdminRole } from '@/utils'
import { assertProjectNameAvailable } from '@/utils/ProjectName'

import { ProjectRequestService } from './ProjectRequestService'

vi.mock('@/emails', () => ({
  sendProjectRequestClaimEmail: vi.fn(),
}))

// Mock specific dependencies not covered by global setup
vi.mock('@/utils', () => ({
  isAdminRole: vi.fn(),
}))

// Slug availability is covered by the ProjectName tests
vi.mock('@/utils/ProjectName', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/ProjectName')>()),
  assertProjectNameAvailable: vi.fn(),
}))

describe('ProjectRequestService', () => {
  let projectRequestService: ProjectRequestService
  const mockDbQuery = vi.mocked(db.query.projectRequests)
  const mockDbQueryStatusUpdates = vi.mocked(db.query.statusUpdates)
  const mockDbInsert = vi.mocked(db.insert)
  const mockDbUpdate = vi.mocked(db.update)
  const mockDbTransaction = vi.mocked(db.transaction)
  const mockIsAdminRole = vi.mocked(isAdminRole)
  const mockAssertProjectNameAvailable = vi.mocked(assertProjectNameAvailable)
  const mockDbDelete = vi.mocked(db.delete)
  const mockSendClaimEmail = vi.mocked(sendProjectRequestClaimEmail)

  const mockProjectRequest = {
    id: 'request-123',
    userId: 'user-123',
    contactEmail: null,
    claimToken: null,
    createdBy: null,
    claimedAt: null,
    projectName: 'Test Project',
    title: 'Test Title',
    overview: null,
    description: 'Test Description',
    projectType: ProjectType.WebApp,
    budget: 5000,
    timeline: '3 months',
    features: null,
    contactPreference: 'EMAIL',
    additionalInfo: 'Additional info',
    status: ProjectStatus.Requested,
    createdAt: new Date(),
    updatedAt: new Date(),
    reviewedAt: null,
    reviewedBy: null,
  }

  const mockCreateInput = {
    projectName: 'New Project',
    title: 'New Title',
    description: 'New Description',
    projectType: ProjectType.WebApp,
    budget: 3000,
    timeline: '2 months',
    contactPreference: 'EMAIL',
    additionalInfo: 'Info',
  }

  // Claims run in a transaction: first the request update, then the lead update for won
  const mockClaimTransaction = (
    requestRows: unknown[],
    wonLeads: unknown[] = []
  ) => {
    const chain = (rows: unknown[]) =>
      vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue(rows),
        }),
      })
    const requestSet = chain(requestRows)
    const leadSet = chain(wonLeads)
    const activityValues = vi.fn().mockResolvedValue(undefined)
    const update = vi
      .fn()
      .mockReturnValueOnce({ set: requestSet })
      .mockReturnValueOnce({ set: leadSet })
    mockDbTransaction.mockImplementation(async (cb: any) =>
      cb({ update, insert: () => ({ values: activityValues }) }))
    return { requestSet, leadSet, activityValues }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    projectRequestService = new ProjectRequestService()
  })

  describe('getProjectRequests', () => {
    it('should return all project requests without filter', async () => {
      const mockRequests = [
        mockProjectRequest,
        { ...mockProjectRequest, id: 'request-456' },
      ]
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result = await projectRequestService.getProjectRequests()

      expect(mockDbQuery.findMany).toHaveBeenCalled()
      expect(result).toEqual(mockRequests)
    })

    it('should return filtered project requests by status', async () => {
      const mockRequests = [mockProjectRequest]
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result = await projectRequestService.getProjectRequests({
        status: ProjectStatus.Requested,
      })

      expect(mockDbQuery.findMany).toHaveBeenCalled()
      expect(result).toEqual(mockRequests)
    })

    it('should return filtered project requests by project type', async () => {
      const mockRequests = [mockProjectRequest]
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result = await projectRequestService.getProjectRequests({
        projectType: ProjectType.WebApp,
      })

      expect(result).toEqual(mockRequests)
    })

    it('should return filtered project requests by userId', async () => {
      const mockRequests = [mockProjectRequest]
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result = await projectRequestService.getProjectRequests({
        userId: 'user-123',
      })

      expect(result).toEqual(mockRequests)
    })

    it('should return filtered project requests with multiple filters', async () => {
      const mockRequests = [mockProjectRequest]
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result = await projectRequestService.getProjectRequests({
        status: ProjectStatus.Requested,
        projectType: ProjectType.WebApp,
        userId: 'user-123',
      })

      expect(result).toEqual(mockRequests)
    })
  })

  describe('getProjectRequestById', () => {
    it('should return project request when found and user has access', async () => {
      mockDbQuery.findFirst.mockResolvedValue(mockProjectRequest)

      const result = await projectRequestService.getProjectRequestById(
        'request-123',
        'user-123',
        'client'
      )

      expect(mockDbQuery.findFirst).toHaveBeenCalled()
      expect(result).toEqual(mockProjectRequest)
    })

    it('should throw error when project request not found', async () => {
      mockDbQuery.findFirst.mockResolvedValue(undefined)

      await expect(
        projectRequestService.getProjectRequestById(
          'request-123',
          'user-123',
          'client'
        )
      ).rejects.toThrow(GraphQLError)
    })

    it('should throw access denied error when user is not owner and not admin', async () => {
      const otherUserRequest = { ...mockProjectRequest, userId: 'other-user' }
      mockDbQuery.findFirst.mockResolvedValue(otherUserRequest)
      mockIsAdminRole.mockReturnValue(false)

      await expect(
        projectRequestService.getProjectRequestById(
          'request-123',
          'user-123',
          'client'
        )
      ).rejects.toThrow(GraphQLError)
    })

    it('should allow admin access to any project request', async () => {
      const otherUserRequest = { ...mockProjectRequest, userId: 'other-user' }
      mockDbQuery.findFirst.mockResolvedValue(otherUserRequest)
      mockIsAdminRole.mockReturnValue(true)

      const result = await projectRequestService.getProjectRequestById(
        'request-123',
        'user-123',
        'admin'
      )

      expect(result).toEqual(otherUserRequest)
    })
  })

  describe('getMyProjectRequests', () => {
    it('should return all project requests for admin', async () => {
      const mockRequests = [
        mockProjectRequest,
        { ...mockProjectRequest, id: 'request-456' },
      ]
      mockIsAdminRole.mockReturnValue(true)
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result = await projectRequestService.getMyProjectRequests(
        'user-123',
        'admin'
      )

      expect(result).toEqual(mockRequests)
    })

    it('should return only user project requests for non-admin', async () => {
      const mockRequests = [mockProjectRequest]
      mockIsAdminRole.mockReturnValue(false)
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result = await projectRequestService.getMyProjectRequests(
        'user-123',
        'client'
      )

      expect(mockDbQuery.findMany).toHaveBeenCalled()
      expect(result).toEqual(mockRequests)
    })
  })

  describe('getProjectRequestsByUserId', () => {
    it('should return project requests for specific user', async () => {
      const mockRequests = [mockProjectRequest]
      mockDbQuery.findMany.mockResolvedValue(mockRequests)

      const result =
        await projectRequestService.getProjectRequestsByUserId('user-123')

      expect(mockDbQuery.findMany).toHaveBeenCalled()
      expect(result).toEqual(mockRequests)
    })
  })

  describe('createProjectRequest', () => {
    it('should create project request successfully', async () => {
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([mockProjectRequest]),
        }),
      } as any)

      const result = await projectRequestService.createProjectRequest(
        mockCreateInput,
        'user-123'
      )

      expect(mockDbInsert).toHaveBeenCalled()
      expect(result).toEqual(mockProjectRequest)
    })

    it('should check the requested name against existing projects', async () => {
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([mockProjectRequest]),
        }),
      } as any)

      await projectRequestService.createProjectRequest(
        mockCreateInput,
        'user-123'
      )

      expect(mockAssertProjectNameAvailable).toHaveBeenCalledWith(
        mockCreateInput.projectName
      )
    })

    it('should not create a request whose name matches an existing project', async () => {
      mockAssertProjectNameAvailable.mockRejectedValueOnce(
        new GraphQLError('A project with this name already exists', {
          extensions: { code: 'DUPLICATE_SLUG' },
        })
      )

      await expect(
        projectRequestService.createProjectRequest(mockCreateInput, 'user-123')
      ).rejects.toMatchObject({ extensions: { code: 'DUPLICATE_SLUG' } })

      expect(mockDbInsert).not.toHaveBeenCalled()
    })

    it('should persist client-selected features', async () => {
      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockProjectRequest]),
      })
      mockDbInsert.mockReturnValue({ values: mockValues } as any)

      await projectRequestService.createProjectRequest(
        {
          ...mockCreateInput,
          features: [ProjectFeature.Auth, ProjectFeature.PaymentProcessing],
        },
        'user-123'
      )

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          features: [ProjectFeature.Auth, ProjectFeature.PaymentProcessing],
        })
      )
    })

    it('should persist the overview and store null when it is blank', async () => {
      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockProjectRequest]),
      })
      mockDbInsert.mockReturnValue({
        values: mockValues,
      } as unknown as ReturnType<typeof db.insert>)

      await projectRequestService.createProjectRequest(
        { ...mockCreateInput, overview: 'A short pitch.' },
        'user-123'
      )
      await projectRequestService.createProjectRequest(
        { ...mockCreateInput, overview: '' },
        'user-123'
      )

      expect(mockValues).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ overview: 'A short pitch.' })
      )
      expect(mockValues).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ overview: null })
      )
    })

    it('should throw error when creation fails', async () => {
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([]),
        }),
      } as any)

      await expect(
        projectRequestService.createProjectRequest(mockCreateInput, 'user-123')
      ).rejects.toThrow(GraphQLError)
    })
  })

  describe('updateProjectRequest', () => {
    it('should update project request successfully', async () => {
      const updatedRequest = { ...mockProjectRequest, title: 'Updated Title' }
      mockDbQuery.findFirst.mockResolvedValue(mockProjectRequest)
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updatedRequest]),
          }),
        }),
      } as any)
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      } as any)

      const result = await projectRequestService.updateProjectRequest(
        'request-123',
        { title: 'Updated Title' },
        'user-123',
        'client'
      )

      expect(mockDbUpdate).toHaveBeenCalled()
      expect(result).toEqual(updatedRequest)
    })

    it('should throw error when project request not found', async () => {
      mockDbQuery.findFirst.mockResolvedValue(undefined)

      await expect(
        projectRequestService.updateProjectRequest(
          'request-123',
          { title: 'Updated Title' },
          'user-123',
          'client'
        )
      ).rejects.toThrow(GraphQLError)
    })

    it('should throw access denied error when user is not owner and not admin', async () => {
      const otherUserRequest = { ...mockProjectRequest, userId: 'other-user' }
      mockDbQuery.findFirst.mockResolvedValue(otherUserRequest)
      mockIsAdminRole.mockReturnValue(false)

      await expect(
        projectRequestService.updateProjectRequest(
          'request-123',
          { title: 'Updated Title' },
          'user-123',
          'client'
        )
      ).rejects.toThrow(GraphQLError)
    })

    it('should prevent setting status to APPROVED directly', async () => {
      mockDbQuery.findFirst.mockResolvedValue(mockProjectRequest)

      await expect(
        projectRequestService.updateProjectRequest(
          'request-123',
          { status: 'approved' },
          'user-123',
          'client'
        )
      ).rejects.toThrow(GraphQLError)
    })

    it('should create status update when status is changed', async () => {
      const updatedRequest = { ...mockProjectRequest, status: 'in_review' }
      mockDbQuery.findFirst.mockResolvedValue(mockProjectRequest)
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updatedRequest]),
          }),
        }),
      } as any)
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      } as any)

      await projectRequestService.updateProjectRequest(
        'request-123',
        { status: 'in_review' },
        'user-123',
        'client'
      )

      expect(mockDbInsert).toHaveBeenCalledTimes(1) // For status update
    })
  })

  describe('approveProjectRequest', () => {
    it('should approve project request and create project', async () => {
      const inReviewRequest = { ...mockProjectRequest, status: ProjectStatus.InReview }
      const mockProject = {
        id: 'project-123',
        clientId: 'user-123',
        requestId: 'request-123',
        projectName: 'Test Project',
      }

      mockDbQuery.findFirst.mockResolvedValue(inReviewRequest)
      mockIsAdminRole.mockReturnValue(true)

      mockDbTransaction.mockImplementation(async (callback) => {
        return callback({
          update: vi.fn().mockReturnValue({
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                returning: vi.fn().mockResolvedValue([{ id: 'request-123' }]),
              }),
            }),
          }),
          insert: vi.fn().mockReturnValue({
            values: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([mockProject]),
            }),
          }),
        } as any)
      })

      const result = await projectRequestService.approveProjectRequest(
        'request-123',
        'admin-user',
        'admin'
      )

      expect(mockDbTransaction).toHaveBeenCalled()
      expect(result).toEqual(mockProject)
    })

    it("moves the request's files to the new project in the same transaction", async () => {
      mockDbQuery.findFirst.mockResolvedValue({
        ...mockProjectRequest,
        status: ProjectStatus.InReview,
      })
      mockIsAdminRole.mockReturnValue(true)
      const update = vi.fn()
      const set = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ id: 'request-123' }]),
        }),
      })
      update.mockReturnValue({ set })

      mockDbTransaction.mockImplementation(async (callback) =>
        callback({
          update,
          insert: vi.fn().mockReturnValue({
            values: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([{ id: 'project-123' }]),
            }),
          }),
        } as any))

      await projectRequestService.approveProjectRequest(
        'request-123',
        'admin-user',
        'admin'
      )

      expect(update).toHaveBeenCalledWith(schemas.files)
      expect(set).toHaveBeenCalledWith({ projectId: 'project-123' })
    })

    it('should not approve a request whose name now matches an existing project', async () => {
      mockDbQuery.findFirst.mockResolvedValue({
        ...mockProjectRequest,
        status: ProjectStatus.InReview,
      })
      mockIsAdminRole.mockReturnValue(true)
      mockAssertProjectNameAvailable.mockRejectedValueOnce(
        new GraphQLError('A project with this name already exists', {
          extensions: { code: 'DUPLICATE_SLUG' },
        })
      )

      await expect(
        projectRequestService.approveProjectRequest(
          'request-123',
          'admin-user',
          'admin'
        )
      ).rejects.toMatchObject({ extensions: { code: 'DUPLICATE_SLUG' } })

      expect(mockDbTransaction).not.toHaveBeenCalled()
    })

    it('should report DUPLICATE_SLUG when the slug index rejects the new project', async () => {
      mockDbQuery.findFirst.mockResolvedValue({
        ...mockProjectRequest,
        status: ProjectStatus.InReview,
      })
      mockIsAdminRole.mockReturnValue(true)

      // Two approvals passed the availability check together, this one lost
      mockDbTransaction.mockImplementation(async (callback) => {
        return callback({
          update: vi.fn().mockReturnValue({
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                returning: vi.fn().mockResolvedValue([{ id: 'request-123' }]),
              }),
            }),
          }),
          insert: vi.fn().mockReturnValue({
            values: vi.fn().mockReturnValue({
              returning: vi.fn().mockRejectedValue(
                Object.assign(new Error('duplicate key value'), {
                  code: '23505',
                  constraint: 'uq_projects_slug',
                })
              ),
            }),
          }),
        } as any)
      })

      await expect(
        projectRequestService.approveProjectRequest(
          'request-123',
          'admin-user',
          'admin'
        )
      ).rejects.toMatchObject({ extensions: { code: 'DUPLICATE_SLUG' } })
    })

    it("should prefer the request's explicit features over project-type defaults", async () => {
      const inReviewRequest = {
        ...mockProjectRequest,
        status: ProjectStatus.InReview,
        features: [ProjectFeature.PaymentProcessing],
      }
      const mockProject = { id: 'project-123', clientId: 'user-123' }
      const insertValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockProject]),
      })

      mockDbQuery.findFirst.mockResolvedValue(inReviewRequest)
      mockIsAdminRole.mockReturnValue(true)

      mockDbTransaction.mockImplementation(async (callback) => {
        return callback({
          update: vi.fn().mockReturnValue({
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                returning: vi.fn().mockResolvedValue([{ id: 'request-123' }]),
              }),
            }),
          }),
          insert: vi.fn().mockReturnValue({ values: insertValues }),
        } as any)
      })

      await projectRequestService.approveProjectRequest(
        'request-123',
        'admin-user',
        'admin'
      )

      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          features: [ProjectFeature.PaymentProcessing],
        })
      )
    })

    it('should persist approval form data on the created project', async () => {
      const inReviewRequest = {
        ...mockProjectRequest,
        status: ProjectStatus.InReview,
      }
      const mockProject = { id: 'project-123', clientId: 'user-123' }
      const insertValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockProject]),
      })

      mockDbQuery.findFirst.mockResolvedValue(inReviewRequest)
      mockIsAdminRole.mockReturnValue(true)

      mockDbTransaction.mockImplementation(async (callback) => {
        return callback({
          update: vi.fn().mockReturnValue({
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                returning: vi.fn().mockResolvedValue([{ id: 'request-123' }]),
              }),
            }),
          }),
          insert: vi.fn().mockReturnValue({ values: insertValues }),
        } as any)
      })

      await projectRequestService.approveProjectRequest(
        'request-123',
        'admin-user',
        'admin',
        {
          internalNotes: 'Watch the scope',
          priority: ProjectPriority.High,
          techStack: ['Next.js'],
          budget: 9000,
          startDate: '2026-10-01',
          estimatedCompletionDate: '2026-12-01',
        }
      )

      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          internalNotes: 'Watch the scope',
          priority: ProjectPriority.High,
          techStack: ['Next.js'],
          budget: 9000,
          startDate: new Date('2026-10-01'),
          estimatedCompletionDate: new Date('2026-12-01'),
        })
      )
    })

    it('should fall back to project-type default features when the request has none', async () => {
      const inReviewRequest = {
        ...mockProjectRequest,
        status: ProjectStatus.InReview,
        projectType: ProjectType.WebApp,
        features: null,
      }
      const mockProject = { id: 'project-123', clientId: 'user-123' }
      const insertValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockProject]),
      })

      mockDbQuery.findFirst.mockResolvedValue(inReviewRequest)
      mockIsAdminRole.mockReturnValue(true)

      mockDbTransaction.mockImplementation(async (callback) => {
        return callback({
          update: vi.fn().mockReturnValue({
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                returning: vi.fn().mockResolvedValue([{ id: 'request-123' }]),
              }),
            }),
          }),
          insert: vi.fn().mockReturnValue({ values: insertValues }),
        } as any)
      })

      await projectRequestService.approveProjectRequest(
        'request-123',
        'admin-user',
        'admin'
      )

      expect(insertValues).toHaveBeenCalledWith(
        expect.objectContaining({
          features: [
            ProjectFeature.Database,
            ProjectFeature.Auth,
            ProjectFeature.Email,
            ProjectFeature.ResponsiveDesign,
          ],
        })
      )
    })

    it('should throw access denied error for non-admin', async () => {
      mockIsAdminRole.mockReturnValue(false)

      await expect(
        projectRequestService.approveProjectRequest(
          'request-123',
          'user-123',
          'client'
        )
      ).rejects.toThrow(GraphQLError)
    })

    it('should throw error when project request not found', async () => {
      mockDbQuery.findFirst.mockResolvedValue(undefined)
      mockIsAdminRole.mockReturnValue(true)

      await expect(
        projectRequestService.approveProjectRequest(
          'request-123',
          'admin-user',
          'admin'
        )
      ).rejects.toThrow(GraphQLError)
    })

    it('should throw error when project request is not in review', async () => {
      mockDbQuery.findFirst.mockResolvedValue(mockProjectRequest) // status is PENDING
      mockIsAdminRole.mockReturnValue(true)

      await expect(
        projectRequestService.approveProjectRequest(
          'request-123',
          'admin-user',
          'admin'
        )
      ).rejects.toThrow(GraphQLError)
    })
  })

  describe('rejectProjectRequest', () => {
    it('should reject project request successfully', async () => {
      const rejectedRequest = { ...mockProjectRequest, status: 'CANCELLED' }
      mockDbQuery.findFirst.mockResolvedValue(mockProjectRequest)
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([rejectedRequest]),
          }),
        }),
      } as any)
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      } as any)

      const result = await projectRequestService.rejectProjectRequest(
        'request-123',
        'admin-user'
      )

      expect(mockDbUpdate).toHaveBeenCalled()
      expect(mockDbInsert).toHaveBeenCalled() // For status update
      expect(result).toEqual(rejectedRequest)
    })

    it('should throw error when project request not found', async () => {
      mockDbQuery.findFirst.mockResolvedValue(undefined)

      await expect(
        projectRequestService.rejectProjectRequest('request-123', 'admin-user')
      ).rejects.toThrow(GraphQLError)
    })

    it('should throw error when rejection fails', async () => {
      mockDbQuery.findFirst.mockResolvedValue(mockProjectRequest)
      mockDbUpdate.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      } as any)

      await expect(
        projectRequestService.rejectProjectRequest('request-123', 'admin-user')
      ).rejects.toThrow(GraphQLError)
    })
  })

  describe('getProjectRequestStatusUpdates', () => {
    it('should return all status updates for admin', async () => {
      const mockStatusUpdates = [
        {
          id: 'update-1',
          createdAt: new Date(),
          progressPercentage: null,
          entityType: 'project_request',
          entityId: 'request-123',
          oldStatus: null,
          newStatus: ProjectStatus.InReview,
          updateMessage: 'Request moved to review',
          isClientVisible: true,
          updatedBy: 'admin-123',
        },
        {
          id: 'update-2',
          createdAt: new Date(),
          progressPercentage: null,
          entityType: 'project_request',
          entityId: 'request-123',
          oldStatus: ProjectStatus.InReview,
          newStatus: ProjectStatus.Approved,
          updateMessage: 'Request approved',
          isClientVisible: false,
          updatedBy: 'admin-123',
        },
      ]

      mockIsAdminRole.mockReturnValue(true)
      mockDbQueryStatusUpdates.findMany.mockResolvedValue(mockStatusUpdates)

      const result = await projectRequestService.getProjectRequestStatusUpdates(
        'request-123',
        'admin'
      )

      expect(mockDbQueryStatusUpdates.findMany).toHaveBeenCalled()
      expect(result).toEqual(mockStatusUpdates)
    })

    it('should return only client-visible status updates for non-admin', async () => {
      const mockStatusUpdates = [
        {
          id: 'update-1',
          createdAt: new Date(),
          progressPercentage: null,
          entityType: 'project_request',
          entityId: 'request-123',
          oldStatus: null,
          newStatus: ProjectStatus.InReview,
          updateMessage: 'Request moved to review',
          isClientVisible: true,
          updatedBy: 'admin-123',
        },
      ]

      mockIsAdminRole.mockReturnValue(false)
      mockDbQueryStatusUpdates.findMany.mockResolvedValue(mockStatusUpdates)

      const result = await projectRequestService.getProjectRequestStatusUpdates(
        'request-123',
        'client'
      )

      expect(result).toEqual(mockStatusUpdates)
    })
  })

  describe('createProjectRequestOnBehalf', () => {
    const mockInsertReturning = (rows: unknown[]) => {
      const values = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue(rows),
      })
      mockDbInsert.mockReturnValue({ values } as any)
      return values
    }

    const pendingRequest = {
      ...mockProjectRequest,
      userId: null,
      contactEmail: 'client@example.com',
      claimToken: 'token-abc',
      createdBy: 'admin-1',
    }

    it('creates an unowned request and emails the claim link', async () => {
      mockIsAdminRole.mockReturnValue(true)
      const values = mockInsertReturning([pendingRequest])

      const result = await projectRequestService.createProjectRequestOnBehalf(
        mockCreateInput,
        '  Client@Example.com ',
        'admin-1',
        'admin'
      )

      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: null,
          contactEmail: 'client@example.com',
          createdBy: 'admin-1',
          claimToken: expect.any(String),
        })
      )
      expect(mockSendClaimEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          contactEmail: 'client@example.com',
          claimUrl: expect.stringContaining('/dashboard/claim/token-abc'),
        })
      )
      expect(result).toEqual(pendingRequest)
    })

    it('rejects non-admins', async () => {
      mockIsAdminRole.mockReturnValue(false)

      await expect(
        projectRequestService.createProjectRequestOnBehalf(
          mockCreateInput,
          'client@example.com',
          'user-1',
          'client'
        )
      ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
      expect(mockDbInsert).not.toHaveBeenCalled()
    })

    it('rejects an invalid email', async () => {
      mockIsAdminRole.mockReturnValue(true)

      await expect(
        projectRequestService.createProjectRequestOnBehalf(
          mockCreateInput,
          'not-an-email',
          'admin-1',
          'admin'
        )
      ).rejects.toMatchObject({ extensions: { code: 'INVALID_EMAIL' } })
      expect(mockDbInsert).not.toHaveBeenCalled()
    })

    it('deletes the request when the email fails to send', async () => {
      mockIsAdminRole.mockReturnValue(true)
      mockInsertReturning([pendingRequest])
      mockSendClaimEmail.mockRejectedValueOnce(new Error('resend down'))
      const where = vi.fn()
      mockDbDelete.mockReturnValue({ where } as any)

      await expect(
        projectRequestService.createProjectRequestOnBehalf(
          mockCreateInput,
          'client@example.com',
          'admin-1',
          'admin'
        )
      ).rejects.toMatchObject({ extensions: { code: 'CLAIM_EMAIL_ERROR' } })
      expect(mockDbDelete).toHaveBeenCalled()
      expect(where).toHaveBeenCalled()
    })
  })

  describe('resendProjectRequestClaimEmail', () => {
    it('resends the same link for an unclaimed request', async () => {
      mockIsAdminRole.mockReturnValue(true)
      mockDbQuery.findFirst.mockResolvedValue({
        ...mockProjectRequest,
        userId: null,
        contactEmail: 'client@example.com',
        claimToken: 'token-abc',
      })

      const result = await projectRequestService.resendProjectRequestClaimEmail(
        'request-123',
        'admin'
      )

      expect(result).toBe(true)
      expect(mockSendClaimEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          claimUrl: expect.stringContaining('/dashboard/claim/token-abc'),
        })
      )
    })

    it('refuses once the request is claimed', async () => {
      mockIsAdminRole.mockReturnValue(true)
      mockDbQuery.findFirst.mockResolvedValue({
        ...mockProjectRequest,
        contactEmail: 'client@example.com',
        claimToken: 'token-abc',
      })

      await expect(
        projectRequestService.resendProjectRequestClaimEmail(
          'request-123',
          'admin'
        )
      ).rejects.toMatchObject({ extensions: { code: 'ALREADY_CLAIMED' } })
      expect(mockSendClaimEmail).not.toHaveBeenCalled()
    })
  })

  describe('claimProjectRequest', () => {
    const unclaimed = {
      ...mockProjectRequest,
      userId: null,
      contactEmail: 'client@example.com',
      claimToken: 'token-abc',
    }

    const mockUpdateReturning = (rows: unknown[], wonLeads: unknown[] = []) =>
      mockClaimTransaction(rows, wonLeads).requestSet

    it('assigns the request when a verified email matches', async () => {
      mockDbQuery.findFirst.mockResolvedValue(unclaimed)
      const claimed = { ...unclaimed, userId: 'user-9' }
      const set = mockUpdateReturning([claimed])

      const result = await projectRequestService.claimProjectRequest(
        'token-abc',
        'user-9',
        ['other@example.com', 'CLIENT@example.com']
      )

      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-9', claimedAt: expect.any(Date) })
      )
      expect(result).toEqual(claimed)
    })

    it('moves the converted lead to won with activity in the same transaction', async () => {
      mockDbQuery.findFirst.mockResolvedValue(unclaimed)
      const { leadSet, activityValues } = mockClaimTransaction(
        [{ ...unclaimed, userId: 'user-9', createdBy: 'admin-1' }],
        [{ id: 'lead-1', projectRequestId: unclaimed.id }]
      )

      await projectRequestService.claimProjectRequest('token-abc', 'user-9', [
        'client@example.com',
      ])

      expect(mockDbTransaction).toHaveBeenCalledTimes(1)
      expect(leadSet).toHaveBeenCalledWith(
        expect.objectContaining({ status: LeadStatus.Won, followUpAt: null })
      )
      // Credited to the admin who made the request, so the client's account stays deletable
      expect(activityValues).toHaveBeenCalledWith([
        expect.objectContaining({
          leadId: 'lead-1',
          status: LeadStatus.Won,
          createdBy: 'admin-1',
        }),
      ])
    })

    it('credits the claimant when the request creator was removed', async () => {
      mockDbQuery.findFirst.mockResolvedValue(unclaimed)
      const { activityValues } = mockClaimTransaction(
        [{ ...unclaimed, userId: 'user-9', createdBy: null }],
        [{ id: 'lead-1', projectRequestId: unclaimed.id }]
      )

      await projectRequestService.claimProjectRequest('token-abc', 'user-9', [
        'client@example.com',
      ])

      expect(activityValues).toHaveBeenCalledWith([
        expect.objectContaining({ leadId: 'lead-1', createdBy: 'user-9' }),
      ])
    })

    it('writes no activity when the request came from no lead', async () => {
      mockDbQuery.findFirst.mockResolvedValue(unclaimed)
      const { leadSet, activityValues } = mockClaimTransaction([
        { ...unclaimed, userId: 'user-9' },
      ])

      await projectRequestService.claimProjectRequest('token-abc', 'user-9', [
        'client@example.com',
      ])

      expect(leadSet).toHaveBeenCalled()
      expect(activityValues).not.toHaveBeenCalled()
    })

    it('rejects a signed-in user whose emails do not match', async () => {
      mockDbQuery.findFirst.mockResolvedValue(unclaimed)

      await expect(
        projectRequestService.claimProjectRequest('token-abc', 'user-9', [
          'someone@else.com',
        ])
      ).rejects.toMatchObject({ extensions: { code: 'EMAIL_MISMATCH' } })
      expect(mockDbUpdate).not.toHaveBeenCalled()
    })

    it('returns the request when the same user opens the link again', async () => {
      const owned = { ...unclaimed, userId: 'user-9' }
      mockDbQuery.findFirst.mockResolvedValue(owned)

      const result = await projectRequestService.claimProjectRequest(
        'token-abc',
        'user-9',
        []
      )

      expect(result).toEqual(owned)
      expect(mockDbUpdate).not.toHaveBeenCalled()
    })

    it('rejects a request claimed by someone else', async () => {
      mockDbQuery.findFirst.mockResolvedValue({ ...unclaimed, userId: 'user-1' })

      await expect(
        projectRequestService.claimProjectRequest('token-abc', 'user-9', [
          'client@example.com',
        ])
      ).rejects.toMatchObject({ extensions: { code: 'ALREADY_CLAIMED' } })
    })

    it('rejects an unknown token', async () => {
      mockDbQuery.findFirst.mockResolvedValue(undefined)

      await expect(
        projectRequestService.claimProjectRequest('nope', 'user-9', [])
      ).rejects.toMatchObject({
        extensions: { code: 'PROJECT_REQUEST_NOT_FOUND' },
      })
    })

    it('reports a lost race as already claimed', async () => {
      mockDbQuery.findFirst.mockResolvedValue(unclaimed)
      mockUpdateReturning([])

      await expect(
        projectRequestService.claimProjectRequest('token-abc', 'user-9', [
          'client@example.com',
        ])
      ).rejects.toMatchObject({ extensions: { code: 'ALREADY_CLAIMED' } })
    })
  })

  describe('claimPendingProjectRequestsForUser', () => {
    it('claims unowned requests for the verified emails', async () => {
      const { requestSet } = mockClaimTransaction([{ id: 'a' }, { id: 'b' }])

      const count =
        await projectRequestService.claimPendingProjectRequestsForUser(
          'user-9',
          ['Client@Example.com']
        )

      expect(count).toBe(2)
      expect(requestSet).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-9' })
      )
    })

    it('moves leads converted into the claimed requests to won', async () => {
      const { leadSet, activityValues } = mockClaimTransaction(
        [
          { id: 'a', createdBy: 'admin-1' },
          { id: 'b', createdBy: 'admin-2' },
        ],
        [{ id: 'lead-1', projectRequestId: 'b' }]
      )

      await projectRequestService.claimPendingProjectRequestsForUser('user-9', [
        'client@example.com',
      ])

      expect(leadSet).toHaveBeenCalledWith(
        expect.objectContaining({ status: LeadStatus.Won })
      )
      expect(activityValues).toHaveBeenCalledWith([
        expect.objectContaining({
          leadId: 'lead-1',
          status: LeadStatus.Won,
          note: 'Project request claimed',
          createdBy: 'admin-2',
        }),
      ])
    })

    it('leaves leads alone when nothing was claimed', async () => {
      const { leadSet } = mockClaimTransaction([])

      const count =
        await projectRequestService.claimPendingProjectRequestsForUser(
          'user-9',
          ['client@example.com']
        )

      expect(count).toBe(0)
      expect(leadSet).not.toHaveBeenCalled()
    })

    it('does nothing without verified emails', async () => {
      const count =
        await projectRequestService.claimPendingProjectRequestsForUser(
          'user-9',
          []
        )

      expect(count).toBe(0)
      expect(mockDbTransaction).not.toHaveBeenCalled()
    })
  })

  describe('sendClaimEmailToContact', () => {
    const unclaimedRequest = {
      ...mockProjectRequest,
      userId: null,
      contactEmail: 'old@shop.com',
      claimToken: 'token-abc',
    }

    const mockUnclaimedLookup = (rows: unknown[]): void => {
      const chain = {
        from: () => chain,
        where: async () => rows,
      }
      vi.mocked(db.select).mockReturnValue(chain as any)
    }

    const mockContactUpdate = (rows: unknown[]) => {
      const set = vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue(rows),
        }),
      })
      mockDbUpdate.mockReturnValue({ set } as any)
      return set
    }

    it('sends the claim link, then sets the contact email', async () => {
      mockIsAdminRole.mockReturnValue(true)
      mockUnclaimedLookup([unclaimedRequest])
      const set = mockContactUpdate([
        { ...unclaimedRequest, contactEmail: 'owner@shop.com' },
      ])

      await projectRequestService.sendClaimEmailToContact(
        'request-123',
        ' Owner@Shop.com ',
        'admin'
      )

      expect(mockSendClaimEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          contactEmail: 'owner@shop.com',
          claimUrl: expect.stringContaining('/dashboard/claim/token-abc'),
        })
      )
      expect(set).toHaveBeenCalledWith({ contactEmail: 'owner@shop.com' })
      expect(mockSendClaimEmail.mock.invocationCallOrder[0]).toBeLessThan(
        set.mock.invocationCallOrder[0]!
      )
    })

    it('keeps the old contact email when the send fails', async () => {
      mockIsAdminRole.mockReturnValue(true)
      mockUnclaimedLookup([unclaimedRequest])
      const set = mockContactUpdate([])
      mockSendClaimEmail.mockRejectedValueOnce(new Error('bounced'))

      await expect(
        projectRequestService.sendClaimEmailToContact(
          'request-123',
          'ownr@shop.com',
          'admin'
        )
      ).rejects.toMatchObject({ extensions: { code: 'CLAIM_EMAIL_ERROR' } })
      expect(set).not.toHaveBeenCalled()
    })

    it('refuses a claimed request without sending', async () => {
      mockIsAdminRole.mockReturnValue(true)
      mockUnclaimedLookup([])

      await expect(
        projectRequestService.sendClaimEmailToContact(
          'request-123',
          'owner@shop.com',
          'admin'
        )
      ).rejects.toMatchObject({ extensions: { code: 'ALREADY_CLAIMED' } })
      expect(mockSendClaimEmail).not.toHaveBeenCalled()
    })

    it('refuses non-admins', async () => {
      mockIsAdminRole.mockReturnValue(false)

      await expect(
        projectRequestService.sendClaimEmailToContact(
          'request-123',
          'owner@shop.com',
          'client'
        )
      ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
      expect(mockDbUpdate).not.toHaveBeenCalled()
    })
  })

  describe('approveProjectRequest on an unclaimed request', () => {
    it('refuses until the client claims it', async () => {
      mockIsAdminRole.mockReturnValue(true)
      mockDbQuery.findFirst.mockResolvedValue({
        ...mockProjectRequest,
        userId: null,
        status: ProjectStatus.InReview,
      })

      await expect(
        projectRequestService.approveProjectRequest('request-123', 'admin-1', 'admin')
      ).rejects.toMatchObject({
        extensions: { code: 'PROJECT_REQUEST_UNCLAIMED' },
      })
      expect(mockDbTransaction).not.toHaveBeenCalled()
    })
  })
})
