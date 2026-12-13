import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { DiscoveryRunExport } from '@/libs/discovery'

import { LeadKind, ProjectFeature } from '@/graphql/schema'
import { leadService } from '@/services'

import { POST } from './route'

const TOKEN = 'ingest-token-123'

const mockEnv = vi.hoisted(() => ({
  DISCOVERY_INGEST_TOKEN: 'ingest-token-123' as string | undefined,
}))

vi.mock('@/libs/Env', () => ({ Env: mockEnv }))
// The real token check runs against mockEnv; only the database write is stubbed
vi.mock('@/services', async () => {
  const { LeadService } = await import('@/services/LeadService')
  const service = new LeadService()
  return {
    leadService: {
      verifyIngestToken: (header: string | null): boolean =>
        service.verifyIngestToken(header),
      ingestRun: vi.fn(),
    },
  }
})

const validPayload: DiscoveryRunExport = {
  version: 1,
  runId: 'run-1',
  city: 'Virginia Beach',
  state: 'VA',
  area: { kind: 'city', city: 'Virginia Beach', state: 'VA' },
  ranAt: '2026-11-21T14:00:00.000Z',
  pitchThreshold: 81,
  maybeThreshold: 86,
  coverage: {
    foundCount: 1,
    dedupedCount: 1,
    filteredCount: 0,
    skippedKnownCount: 0,
    scoredCount: 1,
    unreachableCount: 0,
    pitchCount: 1,
    maybeCount: 0,
    truncatedQueries: [],
    failedQueries: [],
  },
  leads: [
    {
      placeId: 'place-1',
      name: 'Good Plumbing',
      kind: LeadKind.Scored,
      vertical: 'plumber',
      phone: '(757) 555-0101',
      address: '1 Good St, Virginia Beach, VA',
      latitude: 36.85,
      longitude: -75.98,
      url: 'https://good.example.com',
      reviewCount: 42,
      rating: 4.6,
      score: 48.5,
      pitch: true,
      signals: {
        visual: 40,
        staticV2: 60,
        code: null,
        seo: 80,
        accessibility: 70,
        bestPractices: 90,
        performance: 35,
      },
      notes: '',
      platform: ['WordPress'],
      detectedFeatures: [
        { feature: ProjectFeature.Reviews, label: 'Reviews', detail: 'Google' },
      ],
      screenshotUrl: null,
    },
  ],
}

const buildRequest = (
  body: string,
  authorization: string | null = `Bearer ${TOKEN}`
): NextRequest =>
  new NextRequest('http://localhost/api/discovery/runs', {
    method: 'POST',
    body,
    headers: authorization ? { authorization } : {},
  })

describe('POST /api/discovery/runs', () => {
  beforeEach(() => {
    mockEnv.DISCOVERY_INGEST_TOKEN = TOKEN
    vi.mocked(leadService.ingestRun).mockReset()
    vi.mocked(leadService.ingestRun).mockResolvedValue({
      runId: 'db-run-1',
      created: 1,
      updated: 0,
      skipped: 0,
    })
  })

  it('ingests a valid payload and returns the summary', async () => {
    const response = await POST(buildRequest(JSON.stringify(validPayload)))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      runId: 'db-run-1',
      created: 1,
      updated: 0,
      skipped: 0,
    })
    expect(leadService.ingestRun).toHaveBeenCalledWith(validPayload, null)
  })

  it('passes site content and hasLogo through to the ingest', async () => {
    const [first] = validPayload.leads
    const siteContent = {
      capturedAt: '2026-12-10T12:00:00.000Z',
      siteName: 'Good Plumbing',
      heroCandidates: [],
      images: [],
      fonts: [],
      nav: [],
      socials: [{ platform: 'facebook', url: 'https://facebook.com/good' }],
    }
    const payload = {
      ...validPayload,
      leads: [{ ...first, siteContent, hasLogo: false }],
    }

    const response = await POST(buildRequest(JSON.stringify(payload)))

    expect(response.status).toBe(200)
    expect(leadService.ingestRun).toHaveBeenCalledWith(
      expect.objectContaining({
        leads: [expect.objectContaining({ siteContent, hasLogo: false })],
      }),
      null
    )
  })

  it.each([
    ['a missing header', null],
    ['a wrong token', 'Bearer not-the-token'],
    ['a wrong token of the same length', `Bearer ${'x'.repeat(TOKEN.length)}`],
    ['a non-Bearer scheme', `Basic ${TOKEN}`],
    ['an empty Bearer token', 'Bearer '],
  ])('returns 401 for %s', async (_, authorization) => {
    const response = await POST(
      buildRequest(JSON.stringify(validPayload), authorization)
    )

    expect(response.status).toBe(401)
    expect(leadService.ingestRun).not.toHaveBeenCalled()
  })

  it('returns 401 for every request when the token is unset', async () => {
    mockEnv.DISCOVERY_INGEST_TOKEN = undefined

    const response = await POST(buildRequest(JSON.stringify(validPayload)))

    expect(response.status).toBe(401)
    expect(leadService.ingestRun).not.toHaveBeenCalled()
  })

  it('returns 400 for a body that is not JSON', async () => {
    const response = await POST(buildRequest('{not json'))

    expect(response.status).toBe(400)
    expect(leadService.ingestRun).not.toHaveBeenCalled()
  })

  it('returns 400 for a payload that fails the schema', async () => {
    const response = await POST(
      buildRequest(JSON.stringify({ ...validPayload, version: 2 }))
    )

    expect(response.status).toBe(400)

    const body: unknown = await response.json()

    expect(body).toMatchObject({ error: 'Invalid payload' })
    expect(leadService.ingestRun).not.toHaveBeenCalled()
  })

  it('returns 500 when the ingest fails', async () => {
    vi.mocked(leadService.ingestRun).mockRejectedValue(new Error('db down'))

    const response = await POST(buildRequest(JSON.stringify(validPayload)))

    expect(response.status).toBe(500)
  })
})
