import { Buffer } from 'node:buffer'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { MAX_FILE_SIZE } from '@/constants/file'
import { FileResolver } from '@/graphql/resolvers/FileResolver'
import { Environment, UserRole } from '@/graphql/schema'
import { createMockUser } from '@/tests/mocks/auth'
import { createMockProject } from '@/tests/mocks/projects'
import {
  createMockFileService,
  createMockProjectRequestService,
  createMockProjectService,
  createMockUserService,
} from '@/tests/mocks/services'

// Mock file-type
vi.mock('file-type', () => ({
  fileTypeFromBuffer: vi.fn(),
}))

// Mock data factory for files
const createMockFile = (overrides = {}) => ({
  key: 'test-file.jpg',
  fileName: 'test-file.jpg',
  contentType: 'image/jpeg',
  fileSize: 1024,
  uploadedBy: 'user-1',
  projectId: 'project-1',
  environment: Environment.DEV,
  uploadedAt: new Date('2024-01-01'),
  ...overrides,
})

// Mock data factory for files DB rows
const createMockFileRecord = (overrides = {}) => ({
  id: 'file-1',
  projectId: 'project-1',
  projectRequestId: null,
  fileName: 'test-file.jpg',
  originalFileName: 'test-file.jpg',
  contentType: 'image/jpeg',
  fileSize: 1024,
  filePath: 'dev/projects/project-1/1_test-file.jpg',
  uploadedBy: 'user-1',
  isClientVisible: true,
  description: null,
  caption: null,
  placement: null,
  createdAt: new Date('2024-01-01'),
  ...overrides,
})

describe('FileResolver', () => {
  let fileResolver: FileResolver
  let mockFileService: ReturnType<typeof createMockFileService>
  let mockProjectService: ReturnType<typeof createMockProjectService>
  let mockUserService: ReturnType<typeof createMockUserService>
  let mockProjectRequestService: ReturnType<
    typeof createMockProjectRequestService
  >

  beforeEach(() => {
    mockFileService = createMockFileService()
    mockProjectService = createMockProjectService()
    mockUserService = createMockUserService()
    mockProjectRequestService = createMockProjectRequestService()
    fileResolver = new FileResolver(
      mockFileService as any,
      mockProjectService as any,
      mockUserService as any,
      mockProjectRequestService as any
    )
  })

  describe('files', () => {
    it('should return files for project filter', async () => {
      const mockFiles = [createMockFile()]
      const currentUser = createMockUser()
      const filter = { projectId: 'project-1', environment: Environment.DEV }

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.listFiles.mockResolvedValue(['test-file.jpg'])
      mockFileService.getFileMetadata.mockResolvedValue(createMockFile())

      const result = await fileResolver.files(filter)

      expect(result).toEqual(mockFiles)
      expect(mockFileService.listFiles).toHaveBeenCalledWith(
        'projects/project-1/'
      )
    })

    it('should return files for user filter when admin', async () => {
      const mockFiles = [createMockFile()]
      const currentUser = createMockUser({ role: UserRole.Admin })
      const filter = { userId: 'user-2', environment: Environment.DEV }

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockUserService.checkPermission.mockImplementation(() => {})
      mockFileService.listFiles.mockResolvedValue(['test-file.jpg'])
      mockFileService.getFileMetadata.mockResolvedValue(createMockFile())

      const result = await fileResolver.files(filter)

      expect(result).toEqual(mockFiles)
      expect(mockUserService.checkPermission).toHaveBeenCalledWith(
        currentUser,
        UserRole.Admin
      )
      expect(mockFileService.listFiles).toHaveBeenCalledWith(
        'users/user-2/'
      )
    })

    it('should return files for own user without admin check', async () => {
      const mockFiles = [createMockFile()]
      const currentUser = createMockUser({ id: 'user-1' })
      const filter = { userId: 'user-1', environment: Environment.DEV }

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.listFiles.mockResolvedValue(['test-file.jpg'])
      mockFileService.getFileMetadata.mockResolvedValue(createMockFile())

      const result = await fileResolver.files(filter)

      expect(result).toEqual(mockFiles)
      expect(mockUserService.checkPermission).not.toHaveBeenCalled()
      expect(mockFileService.listFiles).toHaveBeenCalledWith(
        'users/user-1/'
      )
    })

    it('should throw error when non-admin tries to access other user files', async () => {
      const currentUser = createMockUser({ role: UserRole.Client })
      const filter = { userId: 'user-2', environment: Environment.DEV }

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockUserService.checkPermission.mockImplementation(() => {
        throw new Error('Access denied')
      })

      await expect(fileResolver.files(filter)).rejects.toThrow('Access denied')
    })
  })

  describe('file', () => {
    it('should return file metadata when user has access', async () => {
      const mockFile = createMockFile()
      const currentUser = createMockUser()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getFileMetadata.mockResolvedValue(mockFile)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      const result = await fileResolver.file('test-file.jpg')

      expect(result).toEqual(mockFile)
      expect(mockFileService.getFileMetadata).toHaveBeenCalledWith(
        'test-file.jpg'
      )
    })

    it('should return null when file not found', async () => {
      const currentUser = createMockUser()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getFileMetadata.mockResolvedValue(null)

      const result = await fileResolver.file('nonexistent-file.jpg')

      expect(result).toBeNull()
    })

    it('should throw error when access denied', async () => {
      const mockFile = createMockFile({
        uploadedBy: 'other-user',
        projectId: null,
      })
      const currentUser = createMockUser({ id: 'user-1' })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getFileMetadata.mockResolvedValue(mockFile)
      mockProjectService.getProjectById.mockResolvedValue(null)
      // Mock checkPermission to throw (as it does in the actual implementation)
      mockUserService.checkPermission.mockImplementation(() => {
        throw new Error('Access denied')
      })

      await expect(fileResolver.file('test-file.jpg')).rejects.toThrow(
        'Access denied'
      )
    })
  })

  describe('projectRequestFiles', () => {
    it("lists a request's files for its claimed owner", async () => {
      const currentUser = createMockUser({ id: 'user-1' })
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectRequestService.getProjectRequestById.mockResolvedValue({
        id: 'request-1',
        userId: 'user-1',
      })
      mockFileService.getProjectRequestFiles.mockResolvedValue([
        createMockFileRecord({
          projectId: null,
          projectRequestId: 'request-1',
          placement: 'logo',
        }),
      ])

      const result = await fileResolver.projectRequestFiles('request-1')

      expect(
        mockProjectRequestService.getProjectRequestById
      ).toHaveBeenCalledWith('request-1', 'user-1', currentUser.role)
      expect(result).toEqual([
        expect.objectContaining({
          projectRequestId: 'request-1',
          projectId: undefined,
          placement: 'logo',
        }),
      ])
    })

    it('refuses someone who does not own the request', async () => {
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(
        createMockUser({ id: 'user-2' })
      )
      mockProjectRequestService.getProjectRequestById.mockRejectedValue(
        new Error('Access denied')
      )

      await expect(
        fileResolver.projectRequestFiles('request-1')
      ).rejects.toThrow('Access denied')
      expect(mockFileService.getProjectRequestFiles).not.toHaveBeenCalled()
    })
  })

  describe('projectFiles', () => {
    it('should return project files when user has access', async () => {
      const mockRecord = createMockFileRecord({
        caption: 'Homepage',
        placement: 'gallery',
      })
      const currentUser = createMockUser()
      const mockProject = createMockProject()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getProjectFiles.mockResolvedValue([mockRecord])

      const result = await fileResolver.projectFiles('project-1')

      expect(result).toEqual([
        expect.objectContaining({
          id: mockRecord.id,
          key: mockRecord.filePath,
          fileName: mockRecord.fileName,
          caption: 'Homepage',
          placement: 'gallery',
        }),
      ])
      expect(mockProjectService.getProjectById).toHaveBeenCalledWith(
        'project-1',
        currentUser.id,
        currentUser.role
      )
      expect(mockFileService.getProjectFiles).toHaveBeenCalledWith('project-1')
    })

    it('should throw error when project not found or access denied', async () => {
      const currentUser = createMockUser()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(null)

      await expect(fileResolver.projectFiles('project-1')).rejects.toThrow(
        'Project not found or access denied'
      )
    })

    it('should exclude logo file records from the results, including orphaned ones', async () => {
      const currentLogoRecord = createMockFileRecord({
        id: 'file-logo-current',
        filePath: 'dev/projects/project-1/logo.png',
        description: 'Project logo',
      })
      const orphanedLogoRecord = createMockFileRecord({
        id: 'file-logo-orphaned',
        filePath: 'dev/projects/project-1/old-logo.png',
        description: 'Project logo',
      })
      const galleryRecord = createMockFileRecord({
        id: 'file-2',
        filePath: 'dev/projects/project-1/gallery.png',
        placement: 'gallery',
      })
      const currentUser = createMockUser()
      const mockProject = createMockProject({
        logo: 'dev/projects/project-1/logo.png',
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getProjectFiles.mockResolvedValue([
        currentLogoRecord,
        orphanedLogoRecord,
        galleryRecord,
      ])

      const result = await fileResolver.projectFiles('project-1')

      expect(result).toEqual([
        expect.objectContaining({ id: galleryRecord.id }),
      ])
    })
  })

  describe('userFiles', () => {
    it('should return user files when admin', async () => {
      const mockFiles = [createMockFile()]
      const currentUser = createMockUser({ role: UserRole.Admin })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockUserService.checkPermission.mockImplementation(() => {})
      mockFileService.listFiles.mockResolvedValue(['test-file.jpg'])
      mockFileService.getFileMetadata.mockResolvedValue(createMockFile())

      const result = await fileResolver.userFiles('user-2')

      expect(result).toEqual(mockFiles)
      expect(mockUserService.checkPermission).toHaveBeenCalledWith(
        currentUser,
        UserRole.Admin
      )
    })

    it('should return own files without admin check', async () => {
      const mockFiles = [createMockFile()]
      const currentUser = createMockUser({ id: 'user-1' })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.listFiles.mockResolvedValue(['test-file.jpg'])
      mockFileService.getFileMetadata.mockResolvedValue(createMockFile())

      const result = await fileResolver.userFiles('user-1')

      expect(result).toEqual(mockFiles)
      expect(mockUserService.checkPermission).not.toHaveBeenCalled()
    })

    it('should throw error when non-admin tries to access other user files', async () => {
      const currentUser = createMockUser({ role: UserRole.Client })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockUserService.checkPermission.mockImplementation(() => {
        throw new Error('Access denied')
      })

      await expect(fileResolver.userFiles('user-2')).rejects.toThrow(
        'Access denied'
      )
    })
  })

  describe('requestProjectLogoUpload', () => {
    it('should return presigned upload payload', async () => {
      const currentUser = createMockUser()
      const mockProject = createMockProject()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.generateProjectLogoPresignedUpload.mockResolvedValue({
        uploadUrl: 'https://r2.example.com/put',
        key: 'projects/project-1/1_logo.jpg',
        metadata: {
          key: 'projects/project-1/1_logo.jpg',
          fileName: 'logo.jpg',
          originalFileName: 'logo.jpg',
          fileSize: 1024,
          contentType: 'image/jpeg',
          environment: Environment.DEV,
          uploadedAt: new Date('2024-01-01'),
        },
      })

      const result = await fileResolver.requestProjectLogoUpload(
        'project-1',
        'logo.jpg',
        'image/jpeg',
        1024
      )

      expect(result.uploadUrl).toBe('https://r2.example.com/put')
      expect(result.key).toBe('projects/project-1/1_logo.jpg')
      expect(result.projectId).toBe('project-1')
      expect(
        mockFileService.generateProjectLogoPresignedUpload
      ).toHaveBeenCalled()
    })

    it('should throw when project not found', async () => {
      const currentUser = createMockUser()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(null)

      await expect(
        fileResolver.requestProjectLogoUpload(
          'project-1',
          'logo.jpg',
          'image/jpeg',
          1024
        )
      ).rejects.toThrow('Project not found or access denied')
    })

    it('should throw when file name is empty after trim', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.requestProjectLogoUpload(
          'project-1',
          '   ',
          'image/jpeg',
          1024
        )
      ).rejects.toThrow('File name is required')
    })

    it('should throw when file size is invalid', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.requestProjectLogoUpload(
          'project-1',
          'logo.jpg',
          'image/jpeg',
          0
        )
      ).rejects.toThrow('Invalid file upload parameters')

      await expect(
        fileResolver.requestProjectLogoUpload(
          'project-1',
          'logo.jpg',
          'image/jpeg',
          MAX_FILE_SIZE + 1
        )
      ).rejects.toThrow('Invalid file upload parameters')
    })

    it('should throw when content type is not allowed', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.requestProjectLogoUpload(
          'project-1',
          'logo.jpg',
          'application/octet-stream',
          1024
        )
      ).rejects.toThrow('not allowed')
    })

    it('should normalize image/jpeg with MIME parameters before presign', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.generateProjectLogoPresignedUpload.mockResolvedValue({
        uploadUrl: 'https://put',
        key: 'k',
        metadata: {
          key: 'k',
          fileName: 'a.jpg',
          originalFileName: 'a.jpg',
          fileSize: 10,
          contentType: 'image/jpeg',
          environment: Environment.DEV,
          uploadedAt: new Date(),
        },
      })

      await fileResolver.requestProjectLogoUpload(
        'project-1',
        'a.jpg',
        'image/jpeg; charset=binary',
        10
      )

      expect(mockFileService.generateProjectLogoPresignedUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType: 'image/jpeg',
        })
      )
    })
  })

  describe('finalizeProjectLogoUpload', () => {
    it('should finalize logo and return download URL', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/1_logo.jpg'
      const oldLogoKey = 'projects/project-1/old.png'
      const mockProject = createMockProject({
        id: 'project-1',
        logo: oldLogoKey,
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 1024,
        contentType: 'image/jpeg',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0xff, 0xd8])
      )
      mockFileService.getFileMetadata.mockResolvedValue({
        key: logoKey,
        fileName: 'logo.jpg',
        originalFileName: 'logo.jpg',
        fileSize: 1024,
        contentType: 'image/jpeg',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.generatePresignedDownloadUrl.mockResolvedValue(
        'https://presigned-url.com'
      )
      mockFileService.createProjectFileRecord.mockResolvedValue(undefined)
      mockFileService.deleteFile.mockResolvedValue(undefined)
      mockFileService.deleteProjectFileRecordsByDescription.mockResolvedValue(
        []
      )

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'image/jpeg',
        ext: 'jpg',
      })

      const result = await fileResolver.finalizeProjectLogoUpload(
        'project-1',
        logoKey
      )

      expect(result).toBe('https://presigned-url.com')
      expect(mockProjectService.updateProject).toHaveBeenCalled()
      expect(
        mockFileService.deleteProjectFileRecordsByDescription
      ).toHaveBeenCalledWith('project-1', 'Project logo')
      expect(mockFileService.createProjectFileRecord).toHaveBeenCalled()
      expect(mockFileService.deleteFile).toHaveBeenCalledWith(oldLogoKey)
    })

    it('should propagate an error if clearing prior logo records fails', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/1_logo.jpg'
      const mockProject = createMockProject({
        id: 'project-1',
        logo: 'projects/project-1/old.png',
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 1024,
        contentType: 'image/jpeg',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0xff, 0xd8])
      )
      mockFileService.getFileMetadata.mockResolvedValue({
        key: logoKey,
        fileName: 'logo.jpg',
        originalFileName: 'logo.jpg',
        fileSize: 1024,
        contentType: 'image/jpeg',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.deleteProjectFileRecordsByDescription.mockRejectedValue(
        new Error('db unavailable')
      )

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'image/jpeg',
        ext: 'jpg',
      })

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', logoKey)
      ).rejects.toThrow('db unavailable')

      expect(mockFileService.createProjectFileRecord).not.toHaveBeenCalled()
    })

    it('should not fail the upload when deleting the old logo object fails', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/1_logo.jpg'
      const oldLogoKey = 'projects/project-1/old.png'
      const mockProject = createMockProject({
        id: 'project-1',
        logo: oldLogoKey,
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 1024,
        contentType: 'image/jpeg',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0xff, 0xd8])
      )
      mockFileService.getFileMetadata.mockResolvedValue({
        key: logoKey,
        fileName: 'logo.jpg',
        originalFileName: 'logo.jpg',
        fileSize: 1024,
        contentType: 'image/jpeg',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.generatePresignedDownloadUrl.mockResolvedValue(
        'https://presigned-url.com'
      )
      mockFileService.createProjectFileRecord.mockResolvedValue(undefined)
      mockFileService.deleteProjectFileRecordsByDescription.mockResolvedValue(
        []
      )
      mockFileService.deleteFile.mockRejectedValue(new Error('R2 down'))

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'image/jpeg',
        ext: 'jpg',
      })

      const result = await fileResolver.finalizeProjectLogoUpload(
        'project-1',
        logoKey
      )

      expect(result).toBe('https://presigned-url.com')
    })

    it('should reject key with wrong project prefix', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.finalizeProjectLogoUpload(
          'project-1',
          'projects/other-project/x.jpg'
        )
      ).rejects.toThrow('Invalid logo key')
    })

    it('should reject key with parent path segment', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      const badKey = 'projects/project-1/../evil/x.jpg'

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', badKey)
      ).rejects.toThrow('Invalid logo key')
    })

    it('should throw when object head is missing', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/k.jpg'
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue(null)

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', logoKey)
      ).rejects.toThrow('Uploaded file not found or empty')
    })

    it('should throw when object is larger than max', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/k.jpg'
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: MAX_FILE_SIZE + 1,
        contentType: 'image/jpeg',
      })

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', logoKey)
      ).rejects.toThrow('Invalid file upload parameters')
    })

    it('should throw when buffer range is empty', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/k.jpg'
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 100,
        contentType: 'image/jpeg',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(null)

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', logoKey)
      ).rejects.toThrow('Could not read uploaded file for validation')
    })

    it('should throw when detected type is not allowed', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/k.jpg'
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 100,
        contentType: 'application/octet-stream',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(Buffer.from([1]))

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'application/pdf',
        ext: 'pdf',
      })

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', logoKey)
      ).rejects.toThrow('Invalid file upload parameters')
    })

    it('should throw when the content type cannot be sniffed at all', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/k.jpg'
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 100,
        contentType: 'image/jpeg',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(Buffer.from([1]))

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue(undefined)

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', logoKey)
      ).rejects.toThrow('Could not verify uploaded file content type')
    })

    it('should throw when getFileMetadata returns null', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/k.jpg'
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 100,
        contentType: 'image/jpeg',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0xff, 0xd8])
      )
      mockFileService.getFileMetadata.mockResolvedValue(null)

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'image/jpeg',
        ext: 'jpg',
      })

      await expect(
        fileResolver.finalizeProjectLogoUpload('project-1', logoKey)
      ).rejects.toThrow('Could not read uploaded file metadata')
    })

    it('should not delete storage when old logo key equals new key', async () => {
      const currentUser = createMockUser()
      const logoKey = 'projects/project-1/1_logo.jpg'
      const mockProject = createMockProject({
        id: 'project-1',
        logo: logoKey,
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 1024,
        contentType: 'image/jpeg',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0xff, 0xd8])
      )
      mockFileService.getFileMetadata.mockResolvedValue({
        key: logoKey,
        fileName: 'logo.jpg',
        originalFileName: 'logo.jpg',
        fileSize: 1024,
        contentType: 'image/jpeg',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.generatePresignedDownloadUrl.mockResolvedValue(
        'https://presigned-url.com'
      )
      mockFileService.createProjectFileRecord.mockResolvedValue(undefined)
      mockFileService.deleteProjectFileRecordsByDescription.mockResolvedValue(
        []
      )

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'image/jpeg',
        ext: 'jpg',
      })

      await fileResolver.finalizeProjectLogoUpload('project-1', logoKey)

      expect(mockFileService.deleteFile).not.toHaveBeenCalled()
    })
  })

  describe('requestProjectFileUpload', () => {
    it('should return presigned upload payload', async () => {
      const currentUser = createMockUser()
      const mockProject = createMockProject()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.generateProjectFilePresignedUpload.mockResolvedValue({
        uploadUrl: 'https://r2.example.com/put',
        key: 'dev/projects/project-1/1_brief.pdf',
        metadata: {
          key: 'dev/projects/project-1/1_brief.pdf',
          fileName: 'brief.pdf',
          originalFileName: 'brief.pdf',
          fileSize: 4096,
          contentType: 'application/pdf',
          environment: Environment.DEV,
          uploadedAt: new Date('2024-01-01'),
        },
      })

      const result = await fileResolver.requestProjectFileUpload(
        'project-1',
        'brief.pdf',
        'application/pdf',
        4096
      )

      expect(result.uploadUrl).toBe('https://r2.example.com/put')
      expect(result.key).toBe('dev/projects/project-1/1_brief.pdf')
      expect(result.projectId).toBe('project-1')
      expect(
        mockFileService.generateProjectFilePresignedUpload
      ).toHaveBeenCalled()
    })

    it('should throw when project not found', async () => {
      const currentUser = createMockUser()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(null)

      await expect(
        fileResolver.requestProjectFileUpload(
          'project-1',
          'brief.pdf',
          'application/pdf',
          4096
        )
      ).rejects.toThrow('Project not found or access denied')
    })

    it('should throw when file name is empty after trim', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.requestProjectFileUpload(
          'project-1',
          '   ',
          'application/pdf',
          4096
        )
      ).rejects.toThrow('File name is required')
    })

    it('should throw when file size is invalid', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.requestProjectFileUpload(
          'project-1',
          'brief.pdf',
          'application/pdf',
          0
        )
      ).rejects.toThrow('Invalid file upload parameters')

      await expect(
        fileResolver.requestProjectFileUpload(
          'project-1',
          'brief.pdf',
          'application/pdf',
          MAX_FILE_SIZE + 1
        )
      ).rejects.toThrow('Invalid file upload parameters')
    })

    it('should throw when content type is not allowed', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.requestProjectFileUpload(
          'project-1',
          'malware.exe',
          'application/x-msdownload',
          1024
        )
      ).rejects.toThrow('not allowed')
    })
  })

  describe('finalizeProjectFileUpload', () => {
    it('should finalize file and return the persisted record', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/1_brief.pdf`
      const mockProject = createMockProject({ id: 'project-1' })
      const mockRecord = createMockFileRecord({
        filePath: fileKey,
        caption: 'Project brief',
        placement: 'document',
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 4096,
        contentType: 'application/pdf',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0x25, 0x50, 0x44, 0x46])
      )
      mockFileService.getFileMetadata.mockResolvedValue({
        key: fileKey,
        fileName: 'brief.pdf',
        originalFileName: 'brief.pdf',
        fileSize: 4096,
        contentType: 'application/pdf',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.createProjectFileRecord.mockResolvedValue(mockRecord)

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'application/pdf',
        ext: 'pdf',
      })

      const result = await fileResolver.finalizeProjectFileUpload(
        'project-1',
        fileKey,
        'Project brief',
        'document' as any
      )

      expect(result).toEqual(
        expect.objectContaining({
          id: mockRecord.id,
          key: fileKey,
          caption: 'Project brief',
          placement: 'document',
        })
      )
      expect(mockFileService.createProjectFileRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          caption: 'Project brief',
          placement: 'document',
        })
      )
    })

    it('should return the existing record instead of inserting a duplicate on a repeated finalize call', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/1_brief.pdf`
      const mockProject = createMockProject({ id: 'project-1' })
      const existingRecord = createMockFileRecord({
        filePath: fileKey,
        caption: 'Project brief',
        placement: 'document',
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(mockProject)
      mockFileService.getProjectFileRecordByPath.mockResolvedValue(
        existingRecord
      )

      const result = await fileResolver.finalizeProjectFileUpload(
        'project-1',
        fileKey,
        'Project brief',
        'document' as any
      )

      expect(result).toEqual(
        expect.objectContaining({ id: existingRecord.id, key: fileKey })
      )
      expect(mockFileService.getObjectHeadInfo).not.toHaveBeenCalled()
      expect(mockFileService.createProjectFileRecord).not.toHaveBeenCalled()
    })

    it('should reject key with wrong project prefix', async () => {
      const currentUser = createMockUser()
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(
        fileResolver.finalizeProjectFileUpload(
          'project-1',
          `projects/other-project/x.pdf`
        )
      ).rejects.toThrow('Invalid file key')
    })

    it('should throw when object head is missing', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/k.pdf`
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue(null)

      await expect(
        fileResolver.finalizeProjectFileUpload('project-1', fileKey)
      ).rejects.toThrow('Uploaded file not found or empty')
    })

    it('should throw when detected type is not allowed', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/k.pdf`
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 100,
        contentType: 'application/octet-stream',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(Buffer.from([1]))

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'application/x-msdownload',
        ext: 'exe',
      })

      await expect(
        fileResolver.finalizeProjectFileUpload('project-1', fileKey)
      ).rejects.toThrow('Invalid file upload parameters')
    })

    it('should normalize a legacy .doc (CFB) detection to application/msword', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/k.doc`
      const mockRecord = createMockFileRecord({
        filePath: fileKey,
        contentType: 'application/msword',
      })
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 4096,
        contentType: 'application/msword',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0])
      )
      mockFileService.getFileMetadata.mockResolvedValue({
        key: fileKey,
        fileName: 'k.doc',
        originalFileName: 'k.doc',
        fileSize: 4096,
        contentType: 'application/msword',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.createProjectFileRecord.mockResolvedValue(mockRecord)

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue({
        mime: 'application/x-cfb',
        ext: 'cfb',
      })

      await fileResolver.finalizeProjectFileUpload('project-1', fileKey)

      expect(mockFileService.createProjectFileRecord).toHaveBeenCalledWith(
        expect.objectContaining({ contentType: 'application/msword' })
      )
    })

    it('should re-scan the full object to resolve an OOXML type when the truncated scan reports generic zip', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/k.docx`
      const mockRecord = createMockFileRecord({
        filePath: fileKey,
        contentType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 50_000,
        contentType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
      mockFileService.getObjectBufferRange
        .mockResolvedValueOnce(Buffer.alloc(16_384))
        .mockResolvedValueOnce(Buffer.alloc(50_000))
      mockFileService.getFileMetadata.mockResolvedValue({
        key: fileKey,
        fileName: 'k.docx',
        originalFileName: 'k.docx',
        fileSize: 50_000,
        contentType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.createProjectFileRecord.mockResolvedValue(mockRecord)

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer)
        .mockResolvedValueOnce({ mime: 'application/zip', ext: 'zip' })
        .mockResolvedValueOnce({
          mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          ext: 'docx',
        })

      await fileResolver.finalizeProjectFileUpload('project-1', fileKey)

      expect(mockFileService.getObjectBufferRange).toHaveBeenCalledWith(
        fileKey,
        50_000
      )
      expect(mockFileService.createProjectFileRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        })
      )
    })

    it('should accept a plain text upload when sniffing finds no signature but the content looks like text', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/notes.txt`
      const mockRecord = createMockFileRecord({
        filePath: fileKey,
        contentType: 'text/plain',
      })
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 20,
        contentType: 'text/plain',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from('just some plain text')
      )
      mockFileService.getFileMetadata.mockResolvedValue({
        key: fileKey,
        fileName: 'notes.txt',
        originalFileName: 'notes.txt',
        fileSize: 20,
        contentType: 'text/plain',
        uploadedBy: currentUser.id,
        projectId: 'project-1',
        environment: Environment.DEV,
        uploadedAt: new Date('2024-01-01'),
      })
      mockFileService.createProjectFileRecord.mockResolvedValue(mockRecord)

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue(undefined)

      await fileResolver.finalizeProjectFileUpload('project-1', fileKey)

      expect(mockFileService.createProjectFileRecord).toHaveBeenCalledWith(
        expect.objectContaining({ contentType: 'text/plain' })
      )
    })

    it('should reject the upload when sniffing finds no signature and the client-declared type cannot be trusted', async () => {
      const currentUser = createMockUser()
      const fileKey = `projects/project-1/mystery.bin`
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.getObjectHeadInfo.mockResolvedValue({
        contentLength: 4,
        contentType: 'application/pdf',
      })
      mockFileService.getObjectBufferRange.mockResolvedValue(
        Buffer.from([0x00, 0x01, 0x02, 0x03])
      )

      const { fileTypeFromBuffer } = await import('file-type')
      vi.mocked(fileTypeFromBuffer).mockResolvedValue(undefined)

      await expect(
        fileResolver.finalizeProjectFileUpload('project-1', fileKey)
      ).rejects.toThrow('Could not verify uploaded file content type')
      expect(mockFileService.createProjectFileRecord).not.toHaveBeenCalled()
    })
  })

  describe('deleteFile', () => {
    it("keeps a client from deleting a photo their live site uses", async () => {
      mockUserService.getCurrentUserWithAuth.mockResolvedValue(
        createMockUser({ role: UserRole.Client })
      )
      mockFileService.getProjectFileRecordById.mockResolvedValue({
        id: 'file-1',
        projectId: 'project-1',
        filePath: 'sites/request-1/a-b.jpg',
      })
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())

      await expect(fileResolver.deleteFile('file-1')).rejects.toThrow(
        'used on the live site'
      )
      expect(mockFileService.deleteProjectFileRecord).not.toHaveBeenCalled()
    })

    it('should delete the DB record and the R2 object when user has access', async () => {
      const currentUser = createMockUser()
      const mockRecord = createMockFileRecord()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getProjectFileRecordById.mockResolvedValue(mockRecord)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.deleteProjectFileRecord.mockResolvedValue(undefined)
      mockFileService.deleteFile.mockResolvedValue(undefined)

      const result = await fileResolver.deleteFile('file-1')

      expect(result).toBe(true)
      expect(mockFileService.deleteProjectFileRecord).toHaveBeenCalledWith(
        'file-1'
      )
      expect(mockFileService.deleteFile).toHaveBeenCalledWith(
        mockRecord.filePath
      )
    })

    it('should throw error when file not found', async () => {
      const currentUser = createMockUser()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getProjectFileRecordById.mockResolvedValue(undefined)

      await expect(fileResolver.deleteFile('nonexistent-file')).rejects.toThrow(
        'Not found'
      )
      expect(mockFileService.deleteProjectFileRecord).not.toHaveBeenCalled()
    })

    it('should throw error when access denied', async () => {
      const currentUser = createMockUser({ id: 'user-1' })
      const mockRecord = createMockFileRecord({
        uploadedBy: 'other-user',
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getProjectFileRecordById.mockResolvedValue(mockRecord)
      mockProjectService.getProjectById.mockRejectedValue(
        new Error('Access denied')
      )

      await expect(fileResolver.deleteFile('file-1')).rejects.toThrow(
        'Access denied'
      )
      expect(mockFileService.deleteProjectFileRecord).not.toHaveBeenCalled()
    })

    it('should deny a non-admin deleting a file with no project', async () => {
      const currentUser = createMockUser({ id: 'user-1' })
      const mockRecord = createMockFileRecord({
        projectId: null,
        uploadedBy: 'user-1',
      })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getProjectFileRecordById.mockResolvedValue(mockRecord)

      await expect(fileResolver.deleteFile('file-1')).rejects.toThrow(
        'Access denied'
      )
      expect(mockProjectService.getProjectById).not.toHaveBeenCalled()
      expect(mockFileService.deleteProjectFileRecord).not.toHaveBeenCalled()
    })

    it('should let an admin delete a file with no project', async () => {
      const currentUser = createMockUser({ role: UserRole.Admin })
      const mockRecord = createMockFileRecord({ projectId: null })

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getProjectFileRecordById.mockResolvedValue(mockRecord)
      mockFileService.deleteProjectFileRecord.mockResolvedValue(undefined)
      mockFileService.deleteFile.mockResolvedValue(undefined)

      const result = await fileResolver.deleteFile('file-1')

      expect(result).toBe(true)
      expect(mockFileService.deleteProjectFileRecord).toHaveBeenCalledWith(
        'file-1'
      )
    })

    it('should still delete the DB record and return true when the R2 object delete fails', async () => {
      const currentUser = createMockUser()
      const mockRecord = createMockFileRecord()

      mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
      mockFileService.getProjectFileRecordById.mockResolvedValue(mockRecord)
      mockProjectService.getProjectById.mockResolvedValue(createMockProject())
      mockFileService.deleteProjectFileRecord.mockResolvedValue(undefined)
      mockFileService.deleteFile.mockRejectedValue(new Error('R2 error'))

      const result = await fileResolver.deleteFile('file-1')

      expect(result).toBe(true)
      expect(mockFileService.deleteProjectFileRecord).toHaveBeenCalledWith(
        'file-1'
      )
    })
  })

  describe('Field Resolvers', () => {
    describe('downloadUrl', () => {
      it('should return key for assets path', async () => {
        const file = createMockFile({ key: '/assets/logo.png' })

        const result = await fileResolver.downloadUrl(file as any)

        expect(result).toBe('/assets/logo.png')
      })

      it('should return presigned URL for R2 path', async () => {
        const file = createMockFile({ key: 'projects/project-1/logo.jpg' })
        const currentUser = createMockUser()

        mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
        mockProjectService.getProjectById.mockResolvedValue(createMockProject())
        mockFileService.generatePresignedDownloadUrl.mockResolvedValue(
          'https://presigned-url.com'
        )

        const result = await fileResolver.downloadUrl(file as any)

        expect(result).toBe('https://presigned-url.com')
        expect(
          mockFileService.generatePresignedDownloadUrl
        ).toHaveBeenCalledWith(file.key)
      })

      it('should throw error when access denied', async () => {
        const file = createMockFile({
          key: 'projects/project-1/logo.jpg',
          uploadedBy: 'other-user',
          projectId: null,
        })
        const currentUser = createMockUser({ id: 'user-1' })

        mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
        mockProjectService.getProjectById.mockResolvedValue(null)
        // Mock checkPermission to throw (as it does in the actual implementation)
        mockUserService.checkPermission.mockImplementation(() => {
          throw new Error('Access denied')
        })

        await expect(fileResolver.downloadUrl(file as any)).rejects.toThrow(
          'Access denied'
        )
      })

      it('should deny a non-admin resolving a file with no project, even its uploader', async () => {
        const file = createMockFile({
          key: 'leads/lead-1/logo.png',
          uploadedBy: 'user-1',
          projectId: undefined,
        })
        const currentUser = createMockUser({ id: 'user-1' })

        mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)

        await expect(fileResolver.downloadUrl(file as any)).rejects.toThrow(
          'Access denied'
        )
        expect(mockProjectService.getProjectById).not.toHaveBeenCalled()
        expect(
          mockFileService.generatePresignedDownloadUrl
        ).not.toHaveBeenCalled()
      })

      it("should let a request's claimed owner download its files", async () => {
        const file = createMockFile({
          key: 'project-requests/request-1/1_logo_logo.png',
          uploadedBy: 'admin-1',
          projectId: undefined,
          projectRequestId: 'request-1',
        })
        const currentUser = createMockUser({ id: 'user-1' })

        mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
        mockProjectRequestService.getProjectRequestById.mockResolvedValue({
          id: 'request-1',
          userId: 'user-1',
        })
        mockFileService.generatePresignedDownloadUrl.mockResolvedValue(
          'https://presigned-url.com'
        )

        await expect(fileResolver.downloadUrl(file as any)).resolves.toBe(
          'https://presigned-url.com'
        )
        expect(
          mockProjectRequestService.getProjectRequestById
        ).toHaveBeenCalledWith('request-1', 'user-1', currentUser.role)
      })

      it("should deny anyone else a request's files", async () => {
        const file = createMockFile({
          key: 'project-requests/request-1/1_logo_logo.png',
          projectId: undefined,
          projectRequestId: 'request-1',
        })

        mockUserService.getCurrentUserWithAuth.mockResolvedValue(
          createMockUser({ id: 'user-2' })
        )
        mockProjectRequestService.getProjectRequestById.mockRejectedValue(
          new Error('Access denied')
        )

        await expect(fileResolver.downloadUrl(file as any)).rejects.toThrow(
          'Access denied'
        )
        expect(
          mockFileService.generatePresignedDownloadUrl
        ).not.toHaveBeenCalled()
      })

      it('should let an admin resolve a file with no project', async () => {
        const file = createMockFile({
          key: 'leads/lead-1/logo.png',
          uploadedBy: undefined,
          projectId: undefined,
        })
        const currentUser = createMockUser({ role: UserRole.Admin })

        mockUserService.getCurrentUserWithAuth.mockResolvedValue(currentUser)
        mockFileService.generatePresignedDownloadUrl.mockResolvedValue(
          'https://presigned-url.com'
        )

        const result = await fileResolver.downloadUrl(file as any)

        expect(result).toBe('https://presigned-url.com')
      })
    })
  })
})
