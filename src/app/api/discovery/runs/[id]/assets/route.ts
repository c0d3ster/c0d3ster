import 'reflect-metadata'

import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'
import { Buffer } from 'node:buffer'

import { logger } from '@/libs/Logger'
import { detectImageType, RemoteImageError } from '@/libs/RemoteImage'
import { leadService } from '@/services'

type RouteContext = { params: Promise<{ id: string }> }

const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024
// Room for the multipart boundaries and the placeId field around the file
const MAX_REQUEST_BYTES = MAX_SCREENSHOT_BYTES + 64 * 1024

const SCREENSHOT_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg'])

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ error }, { status })

/**
 * Store a lead's homepage screenshot, pushed by the-modernizer's `push-run` after the run itself.
 * Multipart: `placeId` and `screenshot` (WebP, PNG or JPEG, up to 2MB). `:id` is our run id or
 * the-modernizer's runId. Auth: `Authorization: Bearer <DISCOVERY_INGEST_TOKEN>`.
 * A re-upload replaces the lead's screenshot and deletes the old object.
 */
export const POST = async (
  request: NextRequest,
  { params }: RouteContext
): Promise<NextResponse> => {
  if (!leadService.verifyIngestToken(request.headers.get('authorization'))) {
    return errorResponse('Unauthorized', 401)
  }

  // Refuse before buffering the body when the client says it's too big
  const declaredLength = Number(request.headers.get('content-length'))
  if (declaredLength > MAX_REQUEST_BYTES) {
    return errorResponse('Request too large', 413)
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return errorResponse('Expected multipart form data', 400)
  }

  const placeId = form.get('placeId')
  const screenshot = form.get('screenshot')
  if (typeof placeId !== 'string' || placeId.trim() === '') {
    return errorResponse('placeId is required', 400)
  }
  if (!(screenshot instanceof File)) {
    return errorResponse('screenshot file is required', 400)
  }
  if (screenshot.size > MAX_SCREENSHOT_BYTES) {
    return errorResponse('Screenshot is over 2MB', 413)
  }

  try {
    const { id } = await params
    const run = await leadService.findRun(id)
    if (!run) return errorResponse('Run not found', 404)
    const lead = await leadService.findLeadInRun(run.id, placeId.trim())
    if (!lead) return errorResponse('Lead not found in this run', 404)

    const buffer = Buffer.from(await screenshot.arrayBuffer())
    // The type from the bytes, not the part's header
    const type = await detectImageType(buffer).catch((error: unknown) => {
      if (error instanceof RemoteImageError) return null
      throw error
    })
    if (!type || !SCREENSHOT_TYPES.has(type.contentType)) {
      return errorResponse('Screenshot must be WebP, PNG or JPEG', 415)
    }

    const file = await leadService.storeLeadScreenshot({
      leadId: lead.id,
      buffer,
      contentType: type.contentType,
      extension: type.extension,
    })
    return NextResponse.json({ leadId: lead.id, fileId: file.id })
  } catch (error) {
    logger.error('Lead screenshot upload failed', { placeId, error })
    return errorResponse('Upload failed', 500)
  }
}
