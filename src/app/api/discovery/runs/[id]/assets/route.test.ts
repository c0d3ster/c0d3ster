// @vitest-environment node
import { NextRequest } from 'next/server'
import { Buffer } from 'node:buffer'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { leadService } from '@/services'

import { POST } from './route'

const TOKEN = 'ingest-token-123'
const RUN_ID = '0b9f0a52-6f3c-4a55-9d0e-2f1f8f6c7a11'
const LEAD_ID = '5d1c2b1e-8a47-4c1d-b0a5-6e4b9f3a2c10'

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
      findLeadInRun: vi.fn(),
      storeLeadScreenshot: vi.fn(),
    },
  }
})

// A PNG signature and IHDR chunk is enough for the byte sniffing
const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489',
  'hex'
)
const GIF_BYTES = Buffer.from('GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000', 'binary')

type UploadOptions = {
  authorization?: string | null
  placeId?: string | null
  screenshot?: Buffer | null
  runId?: string
}

const upload = async ({
  authorization = `Bearer ${TOKEN}`,
  placeId = 'place-1',
  screenshot = PNG_BYTES,
  runId = RUN_ID,
}: UploadOptions = {}): Promise<Response> => {
  const form = new FormData()
  if (placeId !== null) form.set('placeId', placeId)
  if (screenshot) {
    form.set('screenshot', new File([new Uint8Array(screenshot)], 'shot.png', { type: 'image/png' }))
  }
  const request = new NextRequest(
    `http://localhost/api/discovery/runs/${runId}/assets`,
    {
      method: 'POST',
      body: form,
      headers: authorization ? { authorization } : {},
    }
  )
  return POST(request, { params: Promise.resolve({ id: runId }) })
}

describe('POST /api/discovery/runs/[id]/assets', () => {
  beforeEach(() => {
    mockEnv.DISCOVERY_INGEST_TOKEN = TOKEN
    vi.mocked(leadService.findRun).mockReset().mockResolvedValue({ id: RUN_ID } as never)
    vi.mocked(leadService.findLeadInRun).mockReset().mockResolvedValue({ id: LEAD_ID } as never)
    vi.mocked(leadService.storeLeadScreenshot).mockReset().mockResolvedValue({ id: 'file-1' } as never)
  })

  it('stores the screenshot for a lead seen in the run', async () => {
    const response = await upload()

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ leadId: LEAD_ID, fileId: 'file-1' })
    expect(leadService.findRun).toHaveBeenCalledWith(RUN_ID)
    expect(leadService.findLeadInRun).toHaveBeenCalledWith(RUN_ID, 'place-1')
    expect(leadService.storeLeadScreenshot).toHaveBeenCalledWith({
      leadId: LEAD_ID,
      buffer: PNG_BYTES,
      contentType: 'image/png',
      extension: 'png',
    })
  })

  it('stores a re-upload the same way, so the service replaces the old file', async () => {
    await upload()
    vi.mocked(leadService.storeLeadScreenshot).mockResolvedValue({ id: 'file-2' } as never)

    const response = await upload()

    await expect(response.json()).resolves.toEqual({ leadId: LEAD_ID, fileId: 'file-2' })
    expect(leadService.storeLeadScreenshot).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['a missing header', null],
    ['a wrong token', 'Bearer not-the-token'],
  ])('returns 401 for %s', async (_, authorization) => {
    const response = await upload({ authorization })

    expect(response.status).toBe(401)
    expect(leadService.storeLeadScreenshot).not.toHaveBeenCalled()
  })

  it('returns 404 for an unknown run', async () => {
    vi.mocked(leadService.findRun).mockResolvedValue(null)

    const response = await upload()

    expect(response.status).toBe(404)
    expect(leadService.storeLeadScreenshot).not.toHaveBeenCalled()
  })

  it('returns 404 for a lead not seen in that run', async () => {
    vi.mocked(leadService.findLeadInRun).mockResolvedValue(null)

    const response = await upload()

    expect(response.status).toBe(404)
    expect(leadService.storeLeadScreenshot).not.toHaveBeenCalled()
  })

  it('returns 413 for a screenshot over 2MB', async () => {
    const big = Buffer.concat([PNG_BYTES, Buffer.alloc(2 * 1024 * 1024)])

    const response = await upload({ screenshot: big })

    expect(response.status).toBe(413)
    expect(leadService.findRun).not.toHaveBeenCalled()
  })

  it('returns 413 when the declared request size is over the cap', async () => {
    const request = new NextRequest(
      `http://localhost/api/discovery/runs/${RUN_ID}/assets`,
      {
        method: 'POST',
        body: 'x',
        headers: {
          authorization: `Bearer ${TOKEN}`,
          'content-length': String(3 * 1024 * 1024),
        },
      }
    )

    const response = await POST(request, { params: Promise.resolve({ id: RUN_ID }) })

    expect(response.status).toBe(413)
  })

  it('returns 415 for an image that is not WebP, PNG or JPEG', async () => {
    const response = await upload({ screenshot: GIF_BYTES })

    expect(response.status).toBe(415)
    expect(leadService.storeLeadScreenshot).not.toHaveBeenCalled()
  })

  it.each([
    ['no placeId', { placeId: null }],
    ['no screenshot', { screenshot: null }],
  ])('returns 400 for %s', async (_, options) => {
    const response = await upload(options)

    expect(response.status).toBe(400)
  })

  it('returns 500 when storing fails', async () => {
    vi.mocked(leadService.storeLeadScreenshot).mockRejectedValue(new Error('R2 down'))

    const response = await upload()

    expect(response.status).toBe(500)
  })
})
