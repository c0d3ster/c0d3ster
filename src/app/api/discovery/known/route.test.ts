import type { NextResponse } from 'next/server'

import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { KnownLead } from '@/services/LeadService'

import { LeadStatus } from '@/graphql/schema'
import { KNOWN_LEADS_MAX_PLACE_IDS } from '@/libs/discovery'
import { leadService } from '@/services'

import { POST } from './route'

const TOKEN = 'ingest-token-123'

const mockEnv = vi.hoisted(() => ({
  DISCOVERY_INGEST_TOKEN: 'ingest-token-123' as string | undefined,
}))

vi.mock('@/libs/Env', () => ({ Env: mockEnv }))
// The real token check runs against mockEnv; only the database read is stubbed
vi.mock('@/services', async () => {
  const { LeadService } = await import('@/services/LeadService')
  const service = new LeadService()
  return {
    leadService: {
      verifyIngestToken: (header: string | null): boolean =>
        service.verifyIngestToken(header),
      findKnownByPlaceIds: vi.fn(),
    },
  }
})

const knownLead: KnownLead = {
  placeId: 'place-1',
  lastScoredAt: '2026-11-21T14:00:00.000Z',
  score: 48.5,
  status: LeadStatus.Visited,
}

const buildRequest = (
  body: string,
  authorization: string | null = `Bearer ${TOKEN}`
): NextRequest =>
  new NextRequest('http://localhost/api/discovery/known', {
    method: 'POST',
    body,
    headers: authorization ? { authorization } : {},
  })

const lookup = (
  placeIds: unknown,
  authorization?: string | null
): Promise<NextResponse> =>
  POST(buildRequest(JSON.stringify({ placeIds }), authorization))

describe('POST /api/discovery/known', () => {
  beforeEach(() => {
    mockEnv.DISCOVERY_INGEST_TOKEN = TOKEN
    vi.mocked(leadService.findKnownByPlaceIds).mockReset()
    vi.mocked(leadService.findKnownByPlaceIds).mockResolvedValue([])
  })

  it('returns only the known leads from a mixed batch', async () => {
    vi.mocked(leadService.findKnownByPlaceIds).mockResolvedValue([knownLead])

    const response = await lookup(['place-1', 'place-unknown'])

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ known: [knownLead] })
    expect(leadService.findKnownByPlaceIds).toHaveBeenCalledWith([
      'place-1',
      'place-unknown',
    ])
  })

  it('returns an empty list when no id is known', async () => {
    const response = await lookup(['place-unknown-1', 'place-unknown-2'])

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ known: [] })
  })

  it('returns an empty list for an empty batch', async () => {
    const response = await lookup([])

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ known: [] })
  })

  it.each([
    ['a missing header', null],
    ['a wrong token', 'Bearer not-the-token'],
    ['a non-Bearer scheme', `Basic ${TOKEN}`],
  ])('returns 401 for %s', async (_, authorization) => {
    const response = await lookup(['place-1'], authorization)

    expect(response.status).toBe(401)
    expect(leadService.findKnownByPlaceIds).not.toHaveBeenCalled()
  })

  it('accepts exactly the maximum batch', async () => {
    const placeIds = Array.from(
      { length: KNOWN_LEADS_MAX_PLACE_IDS },
      (_, index) => `place-${index}`
    )

    const response = await lookup(placeIds)

    expect(response.status).toBe(200)
  })

  it.each([
    [
      'more than 500 ids',
      Array.from({ length: KNOWN_LEADS_MAX_PLACE_IDS + 1 }, (_, index) => `place-${index}`),
    ],
    ['non-string ids', ['place-1', 42]],
    ['a missing list', undefined],
  ])('returns 400 for %s', async (_, placeIds) => {
    const response = await lookup(placeIds)

    expect(response.status).toBe(400)
    expect(leadService.findKnownByPlaceIds).not.toHaveBeenCalled()
  })

  it('returns 400 for a body that is not JSON', async () => {
    const response = await POST(buildRequest('{not json'))

    expect(response.status).toBe(400)
  })

  it('returns 500 when the lookup fails', async () => {
    vi.mocked(leadService.findKnownByPlaceIds).mockRejectedValue(
      new Error('db down')
    )

    const response = await lookup(['place-1'])

    expect(response.status).toBe(500)
  })
})
