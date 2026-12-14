// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { leadService } from '@/services'

import { POST } from './route'

const TOKEN = 'ingest-token-123'
const RUN_ID = '0b9f0a52-6f3c-4a55-9d0e-2f1f8f6c7a11'

const mockEnv = vi.hoisted(() => ({
  DISCOVERY_INGEST_TOKEN: 'ingest-token-123' as string | undefined,
}))

vi.mock('@/libs/Env', () => ({ Env: mockEnv }))
// The real token check runs against mockEnv; lookups and storage are stubbed
vi.mock('@/services', async () => {
  const { LeadService } = await import('@/services/LeadService')
  const service = new LeadService()
  return {
    leadService: {
      verifyIngestToken: (header: string | null): boolean =>
        service.verifyIngestToken(header),
      findRun: vi.fn(),
      storeSiteContent: vi.fn(),
    },
  }
})

const siteContent = {
  capturedAt: '2026-12-10T12:00:00.000Z',
  siteName: 'Alpha Plumbing',
  headline: 'Fast, friendly plumbing',
  heroCandidates: [],
  images: [],
  fonts: [],
  nav: [],
  socials: [],
}

type PushOptions = {
  authorization?: string | null
  body?: unknown
  headers?: Record<string, string>
  runId?: string
}

const push = async ({
  authorization = `Bearer ${TOKEN}`,
  body = { leads: [{ placeId: 'place-1', siteContent }] },
  headers = {},
  runId = RUN_ID,
}: PushOptions = {}): Promise<Response> => {
  const request = new NextRequest(
    `http://localhost/api/discovery/runs/${runId}/site-content`,
    {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: {
        'content-type': 'application/json',
        ...(authorization ? { authorization } : {}),
        ...headers,
      },
    }
  )
  return POST(request, { params: Promise.resolve({ id: runId }) })
}

describe('POST /api/discovery/runs/[id]/site-content', () => {
  beforeEach(() => {
    mockEnv.DISCOVERY_INGEST_TOKEN = TOKEN
    vi.mocked(leadService.findRun).mockReset().mockResolvedValue({ id: RUN_ID } as never)
    vi.mocked(leadService.storeSiteContent)
      .mockReset()
      .mockResolvedValue({ updated: 1, missingPlaceIds: [] })
  })

  it('stores the part against the resolved run', async () => {
    const response = await push({ runId: 'vb-2026-12-10' })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      runId: RUN_ID,
      updated: 1,
      missingPlaceIds: [],
    })
    expect(leadService.findRun).toHaveBeenCalledWith('vb-2026-12-10')
    expect(leadService.storeSiteContent).toHaveBeenCalledWith(RUN_ID, {
      leads: [{ placeId: 'place-1', siteContent: expect.objectContaining({ siteName: 'Alpha Plumbing' }) }],
    })
  })

  it('rejects a missing or wrong token', async () => {
    expect((await push({ authorization: null })).status).toBe(401)
    expect((await push({ authorization: 'Bearer nope' })).status).toBe(401)
    expect(leadService.storeSiteContent).not.toHaveBeenCalled()
  })

  it('refuses a body declared over 4MB before reading it', async () => {
    const response = await push({ headers: { 'content-length': String(5 * 1024 * 1024) } })

    expect(response.status).toBe(413)
    expect(leadService.storeSiteContent).not.toHaveBeenCalled()
  })

  it('rejects invalid JSON and bad payloads', async () => {
    expect((await push({ body: '{not json' })).status).toBe(400)
    expect((await push({ body: { leads: [] } })).status).toBe(400)
    expect((await push({ body: { leads: [{ placeId: ' ', siteContent }] } })).status).toBe(400)

    const tooMany = Array.from({ length: 101 }, (_, index) => ({
      placeId: `place-${index}`,
      siteContent,
    }))

    expect((await push({ body: { leads: tooMany } })).status).toBe(400)
    expect(leadService.storeSiteContent).not.toHaveBeenCalled()
  })

  it('rejects missing, null or invalid site content instead of overwriting with null', async () => {
    const bad = [{ placeId: 'place-1' }, { placeId: 'place-1', siteContent: null }, { placeId: 'place-1', siteContent: { capturedAt: 42 } }]

    for (const entry of bad) {
      expect((await push({ body: { leads: [entry] } })).status).toBe(400)
    }

    // One bad entry rejects the whole part
    expect(
      (await push({ body: { leads: [{ placeId: 'place-1', siteContent }, { placeId: 'place-2' }] } })).status
    ).toBe(400)
    expect(leadService.storeSiteContent).not.toHaveBeenCalled()
  })

  it('returns 404 for an unknown run', async () => {
    vi.mocked(leadService.findRun).mockResolvedValue(null)

    expect((await push()).status).toBe(404)
    expect(leadService.storeSiteContent).not.toHaveBeenCalled()
  })

  it('returns 500 when storing fails', async () => {
    vi.mocked(leadService.storeSiteContent).mockRejectedValue(new Error('db down'))

    expect((await push()).status).toBe(500)
  })
})
