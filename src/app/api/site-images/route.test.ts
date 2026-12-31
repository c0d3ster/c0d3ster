import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/libs/DB'
import { fileService, leadService } from '@/services'

import { POST } from './route'

vi.mock('@/services', () => ({
  fileService: { storeSiteImage: vi.fn() },
  leadService: { verifyIngestToken: vi.fn() },
}))
vi.mock('@/models', () => ({ projectRequests: { id: 'id' } }))

const projectRequestId = 'b3bb189e-8bf9-4c4b-9c3d-1f2e3d4c5b6a'
const url = 'https://old-site.test/a.jpg'

const call = (body: unknown): Promise<Response> =>
  POST(
    new NextRequest('http://localhost/api/site-images', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  )

describe('POST /api/site-images', () => {
  beforeEach(() => {
    vi.mocked(leadService.verifyIngestToken).mockReturnValue(true)
    vi.mocked(db.query.projectRequests.findFirst).mockResolvedValue({
      id: projectRequestId,
    } as never)
    vi.mocked(fileService.storeSiteImage).mockResolvedValue({
      fileId: 'f1',
      publicUrl: 'https://media.test/sites/r/1.jpg',
    })
  })

  it('needs the ingest token', async () => {
    vi.mocked(leadService.verifyIngestToken).mockReturnValue(false)

    expect((await call({ projectRequestId, images: [{ url }] })).status).toBe(
      401
    )
    expect(fileService.storeSiteImage).not.toHaveBeenCalled()
  })

  it('rejects a bad body and more than 10 images', async () => {
    const images = Array.from({ length: 11 }, () => ({ url }))

    expect((await call({ projectRequestId, images })).status).toBe(400)
    expect((await call({ images: [{ url }] })).status).toBe(400)
  })

  it('returns 404 for an unknown request', async () => {
    vi.mocked(db.query.projectRequests.findFirst).mockResolvedValue(undefined)

    expect((await call({ projectRequestId, images: [{ url }] })).status).toBe(
      404
    )
  })

  it('stores a repeated photo once', async () => {
    await call({ projectRequestId, images: [{ url }, { url }] })

    expect(fileService.storeSiteImage).toHaveBeenCalledOnce()
  })

  it('reports a bad image without failing the others', async () => {
    vi.mocked(fileService.storeSiteImage).mockRejectedValueOnce(new Error('x'))

    const response = await call({
      projectRequestId,
      images: [{ url: 'https://old-site.test/bad.jpg' }, { url }],
    })

    expect(response.status).toBe(200)
    expect((await response.json()).results).toEqual([
      expect.objectContaining({ error: 'Could not store the image' }),
      expect.objectContaining({ url, fileId: 'f1' }),
    ])
  })
})
