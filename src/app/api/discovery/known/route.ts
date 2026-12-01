import 'reflect-metadata'

import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { knownLeadsRequestSchema } from '@/libs/discovery'
import { logger } from '@/libs/Logger'
import { leadService } from '@/services'

/**
 * Tell the-modernizer which Google place ids are already leads, so `--skip-seen` can skip
 * re-scoring them. Body `{ placeIds: string[] }`, at most 500 ids.
 * Auth: `Authorization: Bearer <DISCOVERY_INGEST_TOKEN>`.
 */
export const POST = async (request: NextRequest): Promise<NextResponse> => {
  if (!leadService.verifyIngestToken(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = knownLeadsRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payload', issues: parsed.error.issues },
      { status: 400 }
    )
  }

  try {
    const known = await leadService.findKnownByPlaceIds(parsed.data.placeIds)
    return NextResponse.json({ known })
  } catch (error) {
    logger.error('Known lead lookup failed', {
      count: parsed.data.placeIds.length,
      error,
    })
    return NextResponse.json({ error: 'Lookup failed' }, { status: 500 })
  }
}
