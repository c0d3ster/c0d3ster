import 'reflect-metadata'

import type { NextRequest } from 'next/server'

import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'

import { FilePlacement } from '@/graphql/schema'
import { db } from '@/libs/DB'
import { logger } from '@/libs/Logger'
import { RemoteImageError } from '@/libs/RemoteImage'
import { projectRequests } from '@/models'
import { fileService, leadService } from '@/services'

// Each image can take up to 10 seconds to download
export const maxDuration = 60

const bodySchema = z.object({
  projectRequestId: z.uuid(),
  images: z
    .array(
      z.object({
        url: z.url(),
        placement: z.enum(FilePlacement).default(FilePlacement.Gallery),
        caption: z.string().max(500).optional(),
      })
    )
    .min(1)
    .max(10),
})

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ error }, { status })

/**
 * Copy a client's photos off their old site, pushed by the-modernizer's `push-images`. One bad
 * image doesn't fail the batch: each result has either a `publicUrl` or an `error`.
 * Auth: `Authorization: Bearer <DISCOVERY_INGEST_TOKEN>`.
 */
export const POST = async (request: NextRequest): Promise<NextResponse> => {
  if (!leadService.verifyIngestToken(request.headers.get('authorization'))) {
    return errorResponse('Unauthorized', 401)
  }

  const body = bodySchema.safeParse(await request.json().catch(() => null))
  if (!body.success) return errorResponse(z.prettifyError(body.error), 400)
  const { projectRequestId } = body.data
  const images = [
    ...new Map(body.data.images.map((image) => [image.url, image])).values(),
  ]

  try {
    const projectRequest = await db.query.projectRequests.findFirst({
      where: eq(projectRequests.id, projectRequestId),
    })
    if (!projectRequest) return errorResponse('Project request not found', 404)

    const results = await Promise.all(
      images.map(async (image) => {
        try {
          const stored = await fileService.storeSiteImage(
            projectRequestId,
            image
          )
          return { url: image.url, ...stored }
        } catch (error) {
          logger.error('Site image import failed', { url: image.url, error })
          return {
            url: image.url,
            error:
              error instanceof RemoteImageError
                ? error.message
                : 'Could not store the image',
          }
        }
      })
    )
    return NextResponse.json({ results })
  } catch (error) {
    logger.error('Site image import failed', { projectRequestId, error })
    return errorResponse('Import failed', 500)
  }
}
