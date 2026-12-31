import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { and, desc, eq, like } from 'drizzle-orm'
import { Buffer } from 'node:buffer'
import { createHash, randomUUID } from 'node:crypto'

import type { FileUploadInput } from '@/graphql/schema'
import type { FileRecord } from '@/models'

import { Environment, FilePlacement } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { Env } from '@/libs/Env'
import { logger } from '@/libs/Logger'
import { detectImageType, fetchRemoteImage } from '@/libs/RemoteImage'
import { schemas } from '@/models'

// Objects under this prefix live in the public media bucket. Everything else is private.
const SITE_MEDIA_PREFIX = 'sites/'

export const isSiteMedia = (key: string): boolean =>
  key.startsWith(SITE_MEDIA_PREFIX)

const SAFE_FILE_NAME = /^[\w-][\w.-]*$/

type SiteImage = { fileName: string; buffer: Buffer; caption?: string }

export class FileService {
  private s3Client: S3Client
  private bucketName: string

  constructor() {
    // Validate R2 environment variables at runtime
    if (
      !Env.R2_ACCOUNT_ID ||
      !Env.R2_ACCESS_KEY_ID ||
      !Env.R2_SECRET_ACCESS_KEY ||
      !Env.R2_BUCKET_NAME
    ) {
      throw new Error(
        'R2 environment variables are required: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME'
      )
    }

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${Env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: Env.R2_ACCESS_KEY_ID,
        secretAccessKey: Env.R2_SECRET_ACCESS_KEY,
      },
    })
    this.bucketName = Env.R2_BUCKET_NAME
  }

  // The R2 bucket itself is environment-scoped (R2_BUCKET_NAME), so this
  // reflects which bucket we're actually talking to rather than APP_ENV.
  // Contract: the production bucket must be named "prod" (case-insensitive)
  // for uploads to resolve to Environment.PROD; any other bucket name is DEV.
  // Public so callers (e.g. FileResolver mapping DB rows to the File type)
  // can derive environment consistently without re-deriving it from a key.
  resolveEnvironment(): Environment {
    return this.bucketName.toLowerCase() === 'prod'
      ? Environment.PROD
      : Environment.DEV
  }

  /**
   * Shared by the project logo and generic project file 2-step upload flows: presigned PUT,
   * no Metadata on the PUT (SigV4 would require matching x-amz-meta-* on the browser request;
   * client only sends Content-Type). Metadata is recorded in DB on finalize.
   */
  private async presignProjectUpload(options: {
    projectId: string
    fileName: string
    originalFileName: string
    fileSize: number
    contentType: string
  }): Promise<{
    uploadUrl: string
    key: string
    metadata: {
      key: string
      fileName: string
      originalFileName: string
      fileSize: number
      contentType: string
      environment: Environment
      uploadedAt: Date
    }
  }> {
    const { projectId, fileName, originalFileName, fileSize, contentType } =
      options
    const timestamp = Date.now()
    const sanitizedFileName = fileName.replace(/[^a-z0-9.-]/gi, '_')
    const key = `projects/${projectId}/${timestamp}_${sanitizedFileName}`

    const metadata = {
      key,
      fileName,
      originalFileName,
      fileSize,
      contentType,
      environment: this.resolveEnvironment(),
      uploadedAt: new Date(),
    }

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ContentType: contentType,
      ContentLength: fileSize,
    })

    const uploadUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: 900,
    })

    return { uploadUrl, key, metadata }
  }

  /**
   * Presigned PUT for project logos. File bytes go directly to R2 from the browser
   * (avoids Vercel’s ~4.5MB request body limit on GraphQL).
   */
  async generateProjectLogoPresignedUpload(options: {
    projectId: string
    userId: string
    fileName: string
    originalFileName: string
    fileSize: number
    contentType: string
  }) {
    return this.presignProjectUpload(options)
  }

  /**
   * Presigned PUT for arbitrary project files (gallery images, documents). Same 2-step
   * flow as the logo upload, but for any allowed content type rather than images only.
   */
  async generateProjectFilePresignedUpload(options: {
    projectId: string
    userId: string
    fileName: string
    originalFileName: string
    fileSize: number
    contentType: string
  }) {
    return this.presignProjectUpload(options)
  }

  async getObjectHeadInfo(
    key: string
  ): Promise<{ contentLength: number; contentType: string } | null> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })
      const response = await this.s3Client.send(command)
      return {
        contentLength: response.ContentLength ?? 0,
        contentType: response.ContentType ?? '',
      }
    } catch (error) {
      logger.error('Error in head object:', { error, key })
      return null
    }
  }

  async getObjectBufferRange(
    key: string,
    maxBytes: number
  ): Promise<Buffer | null> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Range: `bytes=0-${maxBytes - 1}`,
      })
      const response = await this.s3Client.send(command)
      if (!response.Body) return null
      const chunks: Buffer[] = []
      const stream = response.Body as import('node:stream').Readable
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      }
      return Buffer.concat(chunks)
    } catch (error) {
      logger.error('Error reading object range:', { error, key })
      return null
    }
  }

  private generateKey(options: FileUploadInput & { userId: string }): string {
    const timestamp = Date.now()
    const sanitizedFileName = options.fileName.replace(/[^a-z0-9.-]/gi, '_')

    if (options.projectId) {
      return `projects/${options.projectId}/${timestamp}_${sanitizedFileName}`
    }

    return `users/${options.userId}/${timestamp}_${sanitizedFileName}`
  }

  async generatePresignedUploadUrl(
    options: FileUploadInput & { userId: string }
  ): Promise<{
    uploadUrl: string
    key: string
    metadata: {
      key: string
      fileName: string
      originalFileName: string
      fileSize: number
      contentType: string
      uploadedBy: string
      projectId?: string
      environment: Environment
      uploadedAt: Date
    }
  }> {
    const key = this.generateKey(options)
    // Derive from the bucket rather than trusting the caller-supplied
    // options.environment, so stored metadata can't disagree with the bucket
    // it's actually stored in.
    const environment = this.resolveEnvironment()
    const metadata = {
      key,
      fileName: options.fileName,
      originalFileName: options.originalFileName,
      fileSize: options.fileSize,
      contentType: options.contentType,
      uploadedBy: options.userId,
      projectId: options.projectId || undefined,
      environment,
      uploadedAt: new Date(),
    }

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ContentType: options.contentType,
      Metadata: {
        // Use lowercase keys to match how S3/R2 returns metadata
        filename: options.fileName,
        originalfilename: options.originalFileName,
        filesize: options.fileSize.toString(),
        uploadedby: options.userId,
        projectid: options.projectId || '',
        environment,
        uploadedat: new Date().toISOString(),
      },
    })

    const uploadUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: 900, // 15 minutes
    })

    return {
      uploadUrl,
      key,
      metadata,
    }
  }

  // Enhanced method for project file uploads that creates database record
  async generateProjectFileUploadUrl(
    options: FileUploadInput & {
      userId: string
      isClientVisible?: boolean
      description?: string
    }
  ) {
    const result = await this.generatePresignedUploadUrl(options)

    // If this is a project file, create the database record
    if (options.projectId) {
      await this.createProjectFileRecord({
        projectId: options.projectId,
        fileName: options.fileName,
        originalFileName: options.originalFileName,
        contentType: options.contentType,
        fileSize: options.fileSize,
        filePath: result.key, // Use the S3 key as the file path
        uploadedBy: options.userId,
        isClientVisible: options.isClientVisible ?? true,
        description: options.description,
      })
    }

    return result
  }

  // The public bucket is checked per use, since most of the app works without it
  private bucketFor(key: string): string {
    if (!isSiteMedia(key)) return this.bucketName
    if (!Env.R2_MEDIA_BUCKET_NAME) {
      throw new Error('R2_MEDIA_BUCKET_NAME is required for site photos')
    }
    return Env.R2_MEDIA_BUCKET_NAME
  }

  private publicUrl(key: string): string {
    if (!Env.R2_MEDIA_URL) {
      throw new Error('R2_MEDIA_URL is required for site photos')
    }
    return `${Env.R2_MEDIA_URL.replace(/\/+$/, '')}/${key}`
  }

  // Site photos have permanent public links. Everything else gets a link that expires.
  async generatePresignedDownloadUrl(key: string): Promise<string> {
    if (isSiteMedia(key)) return this.publicUrl(key)
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    })

    return getSignedUrl(this.s3Client, command, { expiresIn: 3600 }) // 1 hour
  }

  async deleteFile(key: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: this.bucketFor(key),
      Key: key,
    })

    await this.s3Client.send(command)
  }

  async uploadFile(
    key: string,
    fileBuffer: Buffer,
    contentType: string,
    metadata?: Record<string, string>
  ): Promise<void> {
    const command = new PutObjectCommand({
      Bucket: this.bucketFor(key),
      Key: key,
      Body: fileBuffer,
      ContentType: contentType,
      Metadata: metadata,
      // A day, so a deleted or replaced photo doesn't linger for visitors
      ...(isSiteMedia(key) && { CacheControl: 'public, max-age=86400' }),
    })

    await this.s3Client.send(command)
  }

  async listFiles(prefix: string): Promise<string[]> {
    const command = new ListObjectsV2Command({
      Bucket: this.bucketName,
      Prefix: prefix,
    })

    const response = await this.s3Client.send(command)
    return response.Contents?.map((obj) => obj.Key || '') || []
  }

  async getFileMetadata(key: string): Promise<{
    key: string
    fileName: string
    originalFileName: string
    fileSize: number
    contentType: string
    uploadedBy: string
    projectId?: string
    environment: Environment
    uploadedAt: Date
  } | null> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })

      const response = await this.s3Client.send(command)
      const meta = Object.fromEntries(
        Object.entries(response.Metadata ?? {}).map(([k, v]) => [
          k.toLowerCase(),
          v,
        ])
      ) as Record<string, string>
      const inferredFileName =
        key.split('/').pop()?.split('_').slice(1).join('_') ?? ''

      return {
        key,
        fileName: meta.filename || inferredFileName,
        originalFileName: meta.originalfilename || inferredFileName,
        fileSize: Number.parseInt(meta.filesize || '0', 10),
        contentType: response.ContentType || '',
        uploadedBy: meta.uploadedby || '',
        projectId: meta.projectid || undefined,
        // Logo PUTs never write S3 Metadata (see generateProjectLogoPresignedUpload),
        // so fall back to the bucket's environment rather than hardcoding DEV.
        environment: (meta.environment as Environment) || this.resolveEnvironment(),
        uploadedAt: new Date(meta.uploadedat || Date.now()),
      }
    } catch (error) {
      logger.error('Error getting file metadata:', { error })
      return null
    }
  }

  // Database operations for project files
  async createProjectFileRecord(options: {
    projectId: string
    fileName: string
    originalFileName: string
    contentType: string
    fileSize?: number
    filePath: string
    uploadedBy: string
    isClientVisible?: boolean
    description?: string
    caption?: string
    placement?: FilePlacement
  }) {
    const [projectFile] = await db
      .insert(schemas.files)
      .values({
        projectId: options.projectId,
        fileName: options.fileName,
        originalFileName: options.originalFileName,
        contentType: options.contentType,
        fileSize: options.fileSize,
        filePath: options.filePath,
        uploadedBy: options.uploadedBy,
        isClientVisible: options.isClientVisible ?? true,
        description: options.description,
        caption: options.caption,
        placement: options.placement,
      })
      .returning()

    return projectFile
  }

  /**
   * Download an image from a third-party URL (with fetchRemoteImage's guardrails) into
   * project-requests/<requestId>/ and record it as one of the request's files.
   */
  async storeProjectRequestImage(options: {
    projectRequestId: string
    url: string
    placement: FilePlacement
    uploadedBy: string
  }): Promise<FileRecord> {
    const { projectRequestId, url, placement, uploadedBy } = options
    const image = await fetchRemoteImage(url)
    const key = `project-requests/${projectRequestId}/${Date.now()}_${randomUUID()}_${placement}_${image.fileName}`
    await this.uploadFile(key, image.buffer, image.contentType)

    try {
      const [file] = await db
        .insert(schemas.files)
        .values({
          projectRequestId,
          fileName: image.fileName,
          originalFileName: image.fileName,
          contentType: image.contentType,
          fileSize: image.buffer.length,
          filePath: key,
          uploadedBy,
          isClientVisible: true,
          description: `Copied from ${url}`,
          placement,
        })
        .returning()
      if (!file) throw new Error('Failed to save the image file record')
      return file
    } catch (error) {
      // No row points at the object, so remove it rather than leave an orphan
      await this.deleteFile(key).catch((deleteError: unknown) =>
        logger.error('Failed to delete an orphaned request image', {
          error: deleteError,
          key,
        }))
      throw error
    }
  }

  /**
   * Put one photo of a client's site in the public media bucket, as one of the project's files.
   * The address is always <media url>/sites/<project id>/<file name>, so a site can be pointed at
   * its photos before they are uploaded. Importing the same photo again changes nothing.
   */
  async storeSiteImage(
    projectId: string,
    { fileName, buffer, caption }: SiteImage
  ): Promise<{ added: boolean; publicUrl: string }> {
    if (!SAFE_FILE_NAME.test(fileName)) {
      throw new Error('Use only letters, numbers, dots, dashes and underscores')
    }
    const { contentType } = await detectImageType(buffer)
    const contentHash = `sha256:${createHash('sha256').update(buffer).digest('hex')}`

    return await db.transaction(async (tx) => {
      // One import at a time per project, so a photo is never saved twice
      const [project] = await tx
        .select({ id: schemas.projects.id })
        .from(schemas.projects)
        .where(eq(schemas.projects.id, projectId))
        .for('update')
      if (!project) throw new Error('Project not found')
      const key = `${SITE_MEDIA_PREFIX}${project.id}/${fileName}`
      const publicUrl = this.publicUrl(key)

      const saved = await tx.query.files.findFirst({
        where: eq(schemas.files.filePath, key),
      })
      if (saved) {
        if (saved.description !== contentHash) {
          throw new Error('A different photo already has this name. Rename it.')
        }
        if (caption && caption !== saved.caption) {
          await tx
            .update(schemas.files)
            .set({ caption })
            .where(eq(schemas.files.id, saved.id))
        }
        return { added: false, publicUrl }
      }

      // The row goes first: if the upload fails it rolls back, so no public photo is left
      // without a record
      await tx.insert(schemas.files).values({
        projectId: project.id,
        fileName,
        originalFileName: fileName,
        contentType,
        fileSize: buffer.length,
        filePath: key,
        isClientVisible: true,
        description: contentHash,
        caption,
        placement: FilePlacement.Gallery,
      })
      await this.uploadFile(key, buffer, contentType)
      return { added: true, publicUrl }
    })
  }

  async getProjectRequestFiles(projectRequestId: string): Promise<FileRecord[]> {
    return db.query.files.findMany({
      where: eq(schemas.files.projectRequestId, projectRequestId),
    })
  }

  async getProjectFileRecordByPath(projectId: string, filePath: string) {
    return await db.query.files.findFirst({
      where: and(
        eq(schemas.files.projectId, projectId),
        eq(schemas.files.filePath, filePath)
      ),
    })
  }

  async getProjectFileRecordById(projectFileId: string) {
    return await db.query.files.findFirst({
      where: eq(schemas.files.id, projectFileId),
    })
  }

  async deleteProjectFileRecordsByDescription(
    projectId: string,
    description: string
  ) {
    const result = await db
      .delete(schemas.files)
      .where(
        and(
          eq(schemas.files.projectId, projectId),
          eq(schemas.files.description, description)
        )
      )
      .returning()

    logger.info(
      `Deleted project file records for project ${projectId} with description "${description}"`,
      { deletedCount: result.length }
    )
    return result
  }

  async getProjectFiles(projectId: string) {
    return await db.query.files.findMany({
      where: eq(schemas.files.projectId, projectId),
      orderBy: [desc(schemas.files.createdAt)],
    })
  }

  // A project's logo is a public asset path, an R2 key or an outside URL
  async getLogoUrl(logo: string | null): Promise<string | undefined> {
    if (!logo) return undefined
    const isR2Key =
      !logo.startsWith('/assets/') &&
      (logo.includes('projects/') || logo.includes('users/'))
    if (!isR2Key) return logo

    try {
      return await this.generatePresignedDownloadUrl(logo)
    } catch (error) {
      logger.error('Error generating presigned URL for logo', { error, logo })
      return undefined
    }
  }

  // The newest screenshot of the client's site. Pages and invoices work without it, so a
  // storage problem only hides it.
  async getSitePreviewUrl(projectId: string): Promise<string | undefined> {
    try {
      const preview = await db.query.files.findFirst({
        where: and(
          eq(schemas.files.projectId, projectId),
          eq(schemas.files.placement, FilePlacement.SitePreview),
          eq(schemas.files.isClientVisible, true),
          like(schemas.files.contentType, 'image/%')
        ),
        orderBy: [desc(schemas.files.createdAt)],
      })
      if (!preview) return undefined
      return await this.generatePresignedDownloadUrl(preview.filePath)
    } catch (error) {
      logger.error('Could not load the site preview', { projectId, error })
      return undefined
    }
  }

  async deleteProjectFileRecord(projectFileId: string) {
    await db
      .delete(schemas.files)
      .where(eq(schemas.files.id, projectFileId))
  }
}
