import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Environment, FilePlacement } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import { detectImageType, fetchRemoteImage } from '@/libs/RemoteImage'

import { FileService } from './FileService'

vi.mock('@/libs/RemoteImage', () => ({
  detectImageType: vi.fn(),
  fetchRemoteImage: vi.fn(),
}))

// Mock AWS SDK
let mockS3Send: any
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: vi.fn().mockImplementation(() => ({
    send: mockS3Send,
  })),
  PutObjectCommand: vi.fn(),
  GetObjectCommand: vi.fn(),
  DeleteObjectCommand: vi.fn(),
  HeadObjectCommand: vi.fn(),
  ListObjectsV2Command: vi.fn(),
}))

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(),
}))

vi.mock('@/libs/Env', () => ({
  Env: {
    R2_ACCOUNT_ID: 'test-account-id',
    R2_ACCESS_KEY_ID: 'test-access-key',
    R2_SECRET_ACCESS_KEY: 'test-secret-key',
    R2_BUCKET_NAME: 'test-bucket',
  },
}))

describe('FileService', () => {
  let fileService: FileService
  const mockDbInsert = vi.mocked(db.insert)
  const mockDbDelete = vi.mocked(db.delete)
  const mockDbQuery = vi.mocked(db.query.files)
  const mockLogger = vi.mocked(logger)
  const mockGetSignedUrl = vi.mocked(getSignedUrl)

  const mockFileInput = {
    fileName: 'test-file.jpg',
    originalFileName: 'original-test-file.jpg',
    fileSize: 1024,
    contentType: 'image/jpeg',
    projectId: 'project-123',
    uploadedBy: 'user-123',
    environment: Environment.DEV,
    userId: 'user-123',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    // Ensure all required env vars are set before creating FileService
    Object.assign(Env, {
      R2_ACCOUNT_ID: 'test-account-id',
      R2_ACCESS_KEY_ID: 'test-access-key',
      R2_SECRET_ACCESS_KEY: 'test-secret-key',
      R2_BUCKET_NAME: 'test-bucket',
    })
    // Initialize mockS3Send before creating FileService
    mockS3Send = vi.fn()
    fileService = new FileService()
  })

  describe('constructor', () => {
    it('should initialize with environment variables', () => {
      expect(fileService).toBeInstanceOf(FileService)
    })

    it('should throw error if environment variables are missing', () => {
      const originalEnv = { ...Env }

      // Clear required env vars
      delete (Env as any).R2_ACCOUNT_ID

      expect(() => new FileService()).toThrow(
        'R2 environment variables are required'
      )

      // Restore original env
      Object.assign(Env, originalEnv)
    })
  })

  describe('generatePresignedUploadUrl', () => {
    it('should generate presigned URL for project file', async () => {
      mockGetSignedUrl.mockResolvedValue('https://signed-url.com')

      const result = await fileService.generatePresignedUploadUrl(mockFileInput)

      expect(result.uploadUrl).toBe('https://signed-url.com')
      expect(result.key).toMatch(/^projects\/project-123\/\d+_test-file\.jpg$/)
      expect(result.metadata).toEqual({
        fileName: mockFileInput.fileName,
        originalFileName: mockFileInput.originalFileName,
        fileSize: mockFileInput.fileSize,
        contentType: mockFileInput.contentType,
        projectId: mockFileInput.projectId,
        uploadedBy: mockFileInput.uploadedBy,
        environment: mockFileInput.environment,
        uploadedAt: expect.any(Date),
        key: expect.stringMatching(
          /^projects\/project-123\/\d+_test-file\.jpg$/
        ),
      })
    })

    it('should generate presigned URL for user file', async () => {
      const { projectId, ...userFileInput } = mockFileInput
      mockGetSignedUrl.mockResolvedValue('https://signed-url.com')

      const result = await fileService.generatePresignedUploadUrl(userFileInput)

      expect(result.uploadUrl).toBe('https://signed-url.com')
      expect(result.key).toMatch(/^users\/user-123\/\d+_test-file\.jpg$/)
      expect(result.metadata.projectId).toBeUndefined()
    })

    it('derives environment from the bucket, not the caller-supplied input', async () => {
      Object.assign(Env, { R2_BUCKET_NAME: 'prod' })
      fileService = new FileService()
      mockGetSignedUrl.mockResolvedValue('https://signed-url.com')

      const result = await fileService.generatePresignedUploadUrl({
        ...mockFileInput,
        environment: Environment.DEV,
      })

      expect(result.metadata.environment).toBe(Environment.PROD)

      Object.assign(Env, { R2_BUCKET_NAME: 'test-bucket' })
      fileService = new FileService()
    })

    it('should sanitize file names', async () => {
      const fileWithSpaces = {
        ...mockFileInput,
        fileName: 'test file with spaces & special chars!.jpg',
      }
      mockGetSignedUrl.mockResolvedValue('https://signed-url.com')

      const result =
        await fileService.generatePresignedUploadUrl(fileWithSpaces)

      expect(result.key).toMatch(/test_file_with_spaces___special_chars_\.jpg/)
    })
  })

  describe('generateProjectLogoPresignedUpload', () => {
    it('should return presigned URL, key, and metadata without S3 Metadata on command', async () => {
      mockGetSignedUrl.mockResolvedValue('https://presigned-put.example')

      const result = await fileService.generateProjectLogoPresignedUpload({
        projectId: 'project-1',
        userId: 'user-1',
        fileName: 'logo..png',
        originalFileName: 'logo..png',
        fileSize: 2048,
        contentType: 'image/png',
      })

      expect(result.uploadUrl).toBe('https://presigned-put.example')
      expect(result.key).toMatch(/^projects\/project-1\/\d+_logo\.\.png$/)
      expect(result.metadata.fileName).toBe('logo..png')
      expect(result.metadata.contentType).toBe('image/png')
      expect(result.metadata.fileSize).toBe(2048)
      expect(result.metadata.environment).toBe(Environment.DEV)

      const firstPut = vi.mocked(PutObjectCommand).mock.calls[0]

      expect(firstPut).toBeDefined()

      const putInput = firstPut![0] as {
        Bucket?: string
        ContentType?: string
        ContentLength?: number
        Metadata?: unknown
      }

      expect(putInput).toMatchObject({
        Bucket: 'test-bucket',
        ContentType: 'image/png',
        ContentLength: 2048,
      })
      expect(putInput.Metadata).toBeUndefined()
    })

    it('should use PROD environment in metadata when R2_BUCKET_NAME is prod', async () => {
      Object.assign(Env, { R2_BUCKET_NAME: 'prod' })
      mockGetSignedUrl.mockResolvedValue('https://put')
      fileService = new FileService()

      const result = await fileService.generateProjectLogoPresignedUpload({
        projectId: 'p1',
        userId: 'u1',
        fileName: 'a.png',
        originalFileName: 'a.png',
        fileSize: 100,
        contentType: 'image/png',
      })

      expect(result.metadata.environment).toBe(Environment.PROD)
      expect(result.key).toMatch(/^projects\/p1\//)

      Object.assign(Env, { R2_BUCKET_NAME: 'test-bucket' })
      fileService = new FileService()
    })
  })

  describe('generateProjectFilePresignedUpload', () => {
    it('should return presigned URL, key, and metadata without S3 Metadata on command', async () => {
      mockGetSignedUrl.mockResolvedValue('https://presigned-put.example')

      const result = await fileService.generateProjectFilePresignedUpload({
        projectId: 'project-1',
        userId: 'user-1',
        fileName: 'brief..pdf',
        originalFileName: 'brief..pdf',
        fileSize: 4096,
        contentType: 'application/pdf',
      })

      expect(result.uploadUrl).toBe('https://presigned-put.example')
      expect(result.key).toMatch(/^projects\/project-1\/\d+_brief\.\.pdf$/)
      expect(result.metadata.fileName).toBe('brief..pdf')
      expect(result.metadata.contentType).toBe('application/pdf')
      expect(result.metadata.fileSize).toBe(4096)
      expect(result.metadata.environment).toBe(Environment.DEV)

      const firstPut = vi.mocked(PutObjectCommand).mock.calls[0]

      expect(firstPut).toBeDefined()

      const putInput = firstPut![0] as {
        Bucket?: string
        ContentType?: string
        ContentLength?: number
        Metadata?: unknown
      }

      expect(putInput).toMatchObject({
        Bucket: 'test-bucket',
        ContentType: 'application/pdf',
        ContentLength: 4096,
      })
      expect(putInput.Metadata).toBeUndefined()
    })
  })

  describe('getObjectHeadInfo', () => {
    it('should return content length and type from HeadObject', async () => {
      mockS3Send.mockResolvedValue({
        ContentLength: 4096,
        ContentType: 'image/webp',
      })

      const result = await fileService.getObjectHeadInfo('dev/projects/p/k')

      expect(result).toEqual({
        contentLength: 4096,
        contentType: 'image/webp',
      })
    })

    it('should return null and log on S3 error', async () => {
      mockS3Send.mockRejectedValue(new Error('not found'))

      const result = await fileService.getObjectHeadInfo('missing')

      expect(result).toBeNull()
      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error in head object:',
        expect.objectContaining({ key: 'missing' })
      )
    })
  })

  describe('getObjectBufferRange', () => {
    it('should concatenate streamed chunks into a buffer', async () => {
      const body = Readable.from([
        Buffer.from([0xff, 0xd8]),
        Buffer.from([0xff, 0xe0]),
      ])
      mockS3Send.mockResolvedValue({ Body: body })

      const result = await fileService.getObjectBufferRange('k', 8192)

      expect(result).toEqual(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))
      expect(mockS3Send).toHaveBeenCalled()
    })

    it('should return null when Body is missing', async () => {
      mockS3Send.mockResolvedValue({ Body: undefined })

      const result = await fileService.getObjectBufferRange('k', 100)

      expect(result).toBeNull()
    })

    it('should return null and log on read error', async () => {
      mockS3Send.mockRejectedValue(new Error('read failed'))

      const result = await fileService.getObjectBufferRange('k', 100)

      expect(result).toBeNull()
      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error reading object range:',
        expect.objectContaining({ key: 'k' })
      )
    })
  })

  describe('generateProjectFileUploadUrl', () => {
    it('should create database record and return upload URL', async () => {
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{ id: 'file-123' }]),
        }),
      } as any)

      const result = await fileService.generateProjectFileUploadUrl({
        ...mockFileInput,
        isClientVisible: true,
        description: 'Test file',
      })

      expect(mockDbInsert).toHaveBeenCalled()
      expect(result).toHaveProperty('uploadUrl')
      expect(result).toHaveProperty('key')
    })

    it('should not create database record for non-project files', async () => {
      const { projectId, ...userFileInput } = mockFileInput

      await fileService.generateProjectFileUploadUrl(userFileInput)

      expect(mockDbInsert).not.toHaveBeenCalled()
    })
  })

  describe('generatePresignedDownloadUrl', () => {
    it('should generate presigned download URL', async () => {
      const expectedUrl = 'https://download-url.com'
      mockGetSignedUrl.mockResolvedValue(expectedUrl)

      const result = await fileService.generatePresignedDownloadUrl('test-key')

      expect(mockGetSignedUrl).toHaveBeenCalled()
      expect(result).toBe(expectedUrl)
    })
  })

  describe('deleteFile', () => {
    it('should delete file from storage', async () => {
      mockS3Send.mockResolvedValue({})

      await fileService.deleteFile('test-key')

      expect(mockS3Send).toHaveBeenCalled()
    })
  })

  describe('uploadFile', () => {
    it('should upload file to storage', async () => {
      const fileBuffer = Buffer.from('test file content')
      mockS3Send.mockResolvedValue({})

      await fileService.uploadFile('test-key', fileBuffer, 'image/jpeg', {
        author: 'test-user',
      })

      expect(mockS3Send).toHaveBeenCalled()
    })
  })

  describe('listFiles', () => {
    it('should list files from storage', async () => {
      const mockFiles = [
        { Key: 'prefix/file1.jpg' },
        { Key: 'prefix/file2.png' },
      ]
      mockS3Send.mockResolvedValue({
        Contents: mockFiles,
      })

      const result = await fileService.listFiles('prefix/')

      expect(mockS3Send).toHaveBeenCalled()
      expect(result).toEqual(['prefix/file1.jpg', 'prefix/file2.png'])
    })

    it('should return empty array when no files found', async () => {
      mockS3Send.mockResolvedValue({
        Contents: [],
      })

      const result = await fileService.listFiles('prefix/')

      expect(mockS3Send).toHaveBeenCalled()
      expect(result).toEqual([])
    })

    it('should handle undefined Contents', async () => {
      mockS3Send.mockResolvedValue({})

      const result = await fileService.listFiles('prefix/')

      expect(result).toEqual([])
    })
  })

  describe('getFileMetadata', () => {
    it('should parse metadata from S3 object', async () => {
      const mockMetadata = {
        fileName: 'test.jpg',
        originalFileName: 'original.jpg',
        fileSize: '1024',
        contentType: 'image/jpeg',
        projectId: 'project-123',
        uploadedBy: 'user-123',
        environment: 'DEV',
        uploadedAt: '2023-01-01T00:00:00.000Z',
      }
      mockS3Send.mockResolvedValue({
        Metadata: mockMetadata,
        ContentType: 'image/jpeg',
      })

      const result = await fileService.getFileMetadata('test-key')

      expect(mockS3Send).toHaveBeenCalled()
      expect(result).toEqual({
        fileName: 'test.jpg',
        originalFileName: 'original.jpg',
        fileSize: 1024,
        contentType: 'image/jpeg',
        projectId: 'project-123',
        uploadedBy: 'user-123',
        environment: 'DEV',
        uploadedAt: new Date('2023-01-01T00:00:00.000Z'),
        key: 'test-key',
      })
    })

    it('should handle missing metadata gracefully', async () => {
      mockS3Send.mockResolvedValue({
        Metadata: {
          fileName: 'test.jpg',
          fileSize: '1024',
          contentType: 'image/jpeg',
          uploadedBy: 'user-123',
          environment: 'DEV',
        },
        ContentType: 'image/jpeg',
      })

      const result = await fileService.getFileMetadata('test-key')

      expect(result).toEqual({
        fileName: 'test.jpg',
        originalFileName: '',
        fileSize: 1024,
        contentType: 'image/jpeg',
        projectId: undefined,
        uploadedBy: 'user-123',
        environment: 'DEV',
        uploadedAt: expect.any(Date),
        key: 'test-key',
      })
    })

    it('defaults environment to the bucket, not DEV, when metadata omits it', async () => {
      // Logo PUTs never write S3 Metadata, so this is the real-world case
      // that fed this fallback for uploads to the prod bucket.
      Object.assign(Env, { R2_BUCKET_NAME: 'prod' })
      fileService = new FileService()
      mockS3Send.mockResolvedValue({
        Metadata: {
          fileName: 'test.jpg',
          fileSize: '1024',
          contentType: 'image/jpeg',
          uploadedBy: 'user-123',
        },
        ContentType: 'image/jpeg',
      })

      const result = await fileService.getFileMetadata('test-key')

      expect(result?.environment).toBe(Environment.PROD)

      Object.assign(Env, { R2_BUCKET_NAME: 'test-bucket' })
      fileService = new FileService()
    })

    it('should return null on error', async () => {
      mockS3Send.mockRejectedValue(new Error('S3 error'))

      const result = await fileService.getFileMetadata('test-key')

      expect(mockLogger.error).toHaveBeenCalledWith(
        'Error getting file metadata:',
        { error: expect.any(Error) }
      )
      expect(result).toBeNull()
    })
  })

  describe('createProjectFileRecord', () => {
    it('should create project file record', async () => {
      const mockRecord = { id: 'file-123', fileName: 'test.jpg' }
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([mockRecord]),
        }),
      } as any)

      const result = await fileService.createProjectFileRecord({
        fileName: 'test.jpg',
        originalFileName: 'original.jpg',
        filePath: 'path/to/file.jpg',
        fileSize: 1024,
        contentType: 'image/jpeg',
        projectId: 'project-123',
        uploadedBy: 'user-123',
        isClientVisible: true,
        description: 'Test file',
      })

      expect(mockDbInsert).toHaveBeenCalled()
      expect(result).toEqual(mockRecord)
    })

    it('should persist caption and placement when provided', async () => {
      const mockRecord = { id: 'file-123', fileName: 'test.jpg' }
      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([mockRecord]),
      })
      mockDbInsert.mockReturnValue({ values: mockValues } as any)

      await fileService.createProjectFileRecord({
        fileName: 'test.jpg',
        originalFileName: 'original.jpg',
        filePath: 'path/to/file.jpg',
        fileSize: 1024,
        contentType: 'image/jpeg',
        projectId: 'project-123',
        uploadedBy: 'user-123',
        caption: 'Homepage screenshot',
        placement: FilePlacement.Gallery,
      })

      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          caption: 'Homepage screenshot',
          placement: FilePlacement.Gallery,
        })
      )
    })
  })

  describe('storeSiteImage', () => {
    const image = {
      fileName: 'kitchen-1a2b3c4d.jpg',
      buffer: Buffer.from('jpg-bytes'),
      caption: 'Kitchen',
    }
    const values = vi.fn()
    const set = vi.fn()
    const sameHash = `sha256:${createHash('sha256').update(image.buffer).digest('hex')}`

    const mockTransaction = ({
      project = true,
      saved,
    }: {
      project?: boolean
      saved?: { description: string; caption?: string }
    } = {}): void => {
      set.mockReturnValue({ where: async () => undefined })
      vi.mocked(db.transaction).mockImplementation(async (callback) =>
        callback({
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => (project ? [{ id: 'project-1' }] : []),
              }),
            }),
          }),
          query: {
            files: {
              findFirst: async () => saved,
            },
          },
          insert: () => ({ values }),
          update: () => ({ set }),
        } as any)
      )
    }

    beforeEach(() => {
      Object.assign(Env, {
        R2_MEDIA_BUCKET_NAME: 'media',
        R2_MEDIA_URL: 'https://media.example.com/',
      })
      vi.mocked(detectImageType).mockResolvedValue({
        contentType: 'image/jpeg',
        extension: 'jpg',
      })
      mockS3Send.mockResolvedValue({})
    })

    it('stores the photo publicly at an address known up front', async () => {
      mockTransaction()

      const result = await fileService.storeSiteImage('project-1', image)

      const key = 'sites/project-1/kitchen-1a2b3c4d.jpg'

      expect(result).toEqual({
        added: true,
        publicUrl: `https://media.example.com/${key}`,
      })
      expect(vi.mocked(PutObjectCommand).mock.calls[0]?.[0]).toMatchObject({
        Bucket: 'media',
        Key: key,
      })
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({ projectId: 'project-1', caption: 'Kitchen' })
      )
    })

    it('only updates the caption when the photo is already there', async () => {
      mockTransaction({ saved: { description: sameHash, caption: 'Old' } })

      const { added } = await fileService.storeSiteImage('project-1', image)

      expect(added).toBe(false)
      expect(set).toHaveBeenCalledWith({ caption: 'Kitchen' })
      expect(mockS3Send).not.toHaveBeenCalled()
      expect(values).not.toHaveBeenCalled()
    })

    it('refuses a different photo with the same name, and unsafe names', async () => {
      mockTransaction({ saved: { description: 'sha256:other' } })

      await expect(
        fileService.storeSiteImage('project-1', image)
      ).rejects.toThrow('Rename it')
      await expect(
        fileService.storeSiteImage('project-1', {
          ...image,
          fileName: '../other/a.jpg',
        })
      ).rejects.toThrow('Use only letters')
      expect(mockS3Send).not.toHaveBeenCalled()
    })

    it('needs a real project', async () => {
      mockTransaction({ project: false })

      await expect(
        fileService.storeSiteImage('nope', image)
      ).rejects.toThrow('Project not found')
    })
  })

  describe('storeProjectRequestImage', () => {
    const options = {
      projectRequestId: 'request-1',
      url: 'https://alpha.example.com/img/logo.png',
      placement: FilePlacement.Logo,
      uploadedBy: 'admin-1',
    }

    beforeEach(() => {
      vi.mocked(fetchRemoteImage).mockResolvedValue({
        buffer: Buffer.from('png-bytes'),
        contentType: 'image/png',
        fileName: 'logo.png',
      })
    })

    it("uploads under the request's prefix and records it with its placement", async () => {
      const mockValues = vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 'file-1' }]),
      })
      mockDbInsert.mockReturnValue({ values: mockValues } as any)
      mockS3Send.mockResolvedValue({})

      const result = await fileService.storeProjectRequestImage(options)

      expect(fetchRemoteImage).toHaveBeenCalledWith(options.url)

      const put = vi.mocked(PutObjectCommand).mock.calls[0]?.[0]

      expect(put?.Key).toMatch(/^project-requests\/request-1\/\d+_[0-9a-f-]{36}_logo_logo\.png$/)
      expect(put?.ContentType).toBe('image/png')
      expect(mockValues).toHaveBeenCalledWith(
        expect.objectContaining({
          projectRequestId: 'request-1',
          placement: FilePlacement.Logo,
          contentType: 'image/png',
          fileSize: 9,
          filePath: put?.Key,
          uploadedBy: 'admin-1',
        })
      )
      expect(result).toEqual({ id: 'file-1' })
    })

    it('uploads nothing when the download is refused', async () => {
      vi.mocked(fetchRemoteImage).mockRejectedValue(
        new Error('That address is not allowed')
      )

      await expect(fileService.storeProjectRequestImage(options)).rejects.toThrow(
        'not allowed'
      )
      expect(mockS3Send).not.toHaveBeenCalled()
      expect(mockDbInsert).not.toHaveBeenCalled()
    })

    it('removes the object when the row cannot be saved', async () => {
      mockDbInsert.mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockRejectedValue(new Error('db down')),
        }),
      } as any)
      mockS3Send.mockResolvedValue({})

      await expect(fileService.storeProjectRequestImage(options)).rejects.toThrow(
        'db down'
      )
      // One put, one delete
      expect(mockS3Send).toHaveBeenCalledTimes(2)
    })
  })

  describe('getProjectFileRecordByPath', () => {
    it('should return the matching record when one exists', async () => {
      const mockRecord = {
        id: 'file-1',
        fileName: 'a.pdf',
        createdAt: new Date(),
        description: null,
        caption: null,
        placement: null,
        isClientVisible: true,
        projectId: 'project-1',
        projectRequestId: null,
        originalFileName: 'a.pdf',
        contentType: 'application/pdf',
        fileSize: 1024,
        filePath: 'projects/project-1/1_a.pdf',
        uploadedBy: 'user-123',
      }
      mockDbQuery.findFirst.mockResolvedValue(mockRecord)

      const result = await fileService.getProjectFileRecordByPath(
        'project-1',
        'projects/project-1/1_a.pdf'
      )

      expect(mockDbQuery.findFirst).toHaveBeenCalled()
      expect(result).toEqual(mockRecord)
    })

    it('should return undefined when no record matches', async () => {
      mockDbQuery.findFirst.mockResolvedValue(undefined)

      const result = await fileService.getProjectFileRecordByPath(
        'project-1',
        'projects/project-1/missing.pdf'
      )

      expect(result).toBeUndefined()
    })
  })

  describe('getProjectFileRecordById', () => {
    it('should return the matching record when one exists', async () => {
      const mockRecord = {
        id: 'file-1',
        fileName: 'a.pdf',
        createdAt: new Date(),
        description: null,
        caption: null,
        placement: null,
        isClientVisible: true,
        projectId: 'project-1',
        projectRequestId: null,
        originalFileName: 'a.pdf',
        contentType: 'application/pdf',
        fileSize: 1024,
        filePath: 'projects/project-1/1_a.pdf',
        uploadedBy: 'user-123',
      }
      mockDbQuery.findFirst.mockResolvedValue(mockRecord)

      const result = await fileService.getProjectFileRecordById('file-1')

      expect(mockDbQuery.findFirst).toHaveBeenCalled()
      expect(result).toEqual(mockRecord)
    })

    it('should return undefined when no record matches', async () => {
      mockDbQuery.findFirst.mockResolvedValue(undefined)

      const result = await fileService.getProjectFileRecordById('missing')

      expect(result).toBeUndefined()
    })
  })

  describe('deleteProjectFileRecordsByDescription', () => {
    it('should delete project file records matching project and description', async () => {
      const mockDeletedRecords = [{ id: 'file-123', fileName: 'logo.jpg' }]
      mockDbDelete.mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue(mockDeletedRecords),
        }),
      } as any)

      const result = await fileService.deleteProjectFileRecordsByDescription(
        'project-1',
        'Project logo'
      )

      expect(result).toEqual(mockDeletedRecords)
    })
  })

  describe('getProjectFiles', () => {
    it('should return project files', async () => {
      const mockFiles = [
        {
          id: 'file-1',
          fileName: 'file1.jpg',
          createdAt: new Date(),
          description: null,
          caption: null,
          placement: null,
          isClientVisible: true,
          projectId: 'project-123',
          projectRequestId: null,
          originalFileName: 'file1.jpg',
          contentType: 'image/jpeg',
          fileSize: 1024,
          filePath: 'path/to/file1.jpg',
          uploadedBy: 'user-123',
        },
        {
          id: 'file-2',
          fileName: 'file2.png',
          createdAt: new Date(),
          description: null,
          caption: null,
          placement: null,
          isClientVisible: true,
          projectId: 'project-123',
          projectRequestId: null,
          originalFileName: 'file2.png',
          contentType: 'image/png',
          fileSize: 2048,
          filePath: 'path/to/file2.png',
          uploadedBy: 'user-123',
        },
      ]
      mockDbQuery.findMany.mockResolvedValue(mockFiles)

      const result = await fileService.getProjectFiles('project-123')

      expect(mockDbQuery.findMany).toHaveBeenCalled()
      expect(result).toEqual(mockFiles)
    })
  })

  describe('deleteProjectFileRecord', () => {
    it('should delete project file record by ID', async () => {
      mockDbDelete.mockReturnValue({
        where: vi.fn(),
      } as any)

      await fileService.deleteProjectFileRecord('file-123')

      expect(mockDbDelete).toHaveBeenCalled()
    })
  })
})
