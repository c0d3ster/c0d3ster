import 'reflect-metadata'

import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { SITE_CONTENT_PART_MAX_BYTES, siteContentPartSchema } from '@/libs/discovery'
import { logger } from '@/libs/Logger'
import { leadService } from '@/services'

type RouteContext = { params: Promise<{ id: string }> }

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ error }, { status })

/**
 * Store site content for leads already pushed in a run, in parts. A run too big for one request
 * (Vercel caps bodies at about 4.5MB) is pushed without siteContent, then its content follows in
 * batches here. JSON: `{ leads: [{ placeId, siteContent }] }`, 1-100 leads and up to 4MB per part.
 * `siteContent` is required and strictly validated: any missing or invalid entry fails the whole
 * part with a 400 and nothing is written, so a drifted re-send can't wipe stored content.
 * `:id` is our run id or the-modernizer's runId. Auth: `Authorization: Bearer <DISCOVERY_INGEST_TOKEN>`.
 * Only leads this run last saw are updated; the rest come back in `missingPlaceIds`. Safe to resend.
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
  if (declaredLength > SITE_CONTENT_PART_MAX_BYTES) {
    return errorResponse('Request too large', 413)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse('Invalid JSON', 400)
  }

  const parsed = siteContentPartSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payload', issues: parsed.error.issues },
      { status: 400 }
    )
  }

  const { id } = await params
  try {
    const run = await leadService.findRun(id)
    if (!run) return errorResponse('Run not found', 404)
    const result = await leadService.storeSiteContent(run.id, parsed.data)
    return NextResponse.json({ runId: run.id, ...result })
  } catch (error) {
    logger.error('Discovery site content ingest failed', { runRef: id, error })
    return errorResponse('Ingest failed', 500)
  }
}
