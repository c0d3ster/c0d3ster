import 'reflect-metadata'

import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { discoveryRunExportSchema } from '@/libs/discovery'
import { logger } from '@/libs/Logger'
import { leadService } from '@/services'

/**
 * Ingest a `DiscoveryRunExport` pushed by the-modernizer's `pnpm push-run`.
 * Auth: `Authorization: Bearer <DISCOVERY_INGEST_TOKEN>`. Re-pushing a run is a no-op.
 * Vercel caps request bodies at about 4.5MB, so a big run is pushed without siteContent and its
 * content follows in parts to `POST /api/discovery/runs/:id/site-content`. Set `siteContentDeferred: true`
 * on such a run so ingest keeps the site content a re-seen lead already has; without it a re-push
 * replaces site content like any other column.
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

  const parsed = discoveryRunExportSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payload', issues: parsed.error.issues },
      { status: 400 }
    )
  }

  try {
    // No token-to-user mapping exists yet, so pushes are not attributed to an admin
    const summary = await leadService.ingestRun(parsed.data, null)
    return NextResponse.json(summary)
  } catch (error) {
    logger.error('Discovery run ingest failed', {
      externalRunId: parsed.data.runId,
      error,
    })
    return NextResponse.json({ error: 'Ingest failed' }, { status: 500 })
  }
}
