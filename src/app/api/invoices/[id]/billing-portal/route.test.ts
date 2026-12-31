import { auth } from '@clerk/nextjs/server'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/libs/DB'
import { subscriptionService } from '@/services'

import { POST } from './route'

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }))
vi.mock('@/libs/Env', () => ({
  Env: { NEXT_PUBLIC_APP_URL: 'https://example.test' },
}))
vi.mock('@/services', () => ({
  subscriptionService: {
    getInvoiceSubscription: vi.fn(),
    createPortalUrl: vi.fn(),
  },
}))
vi.mock('@/models', () => ({ users: { clerkId: 'clerkId' } }))

const call = (): Promise<Response> =>
  POST(
    new NextRequest('http://localhost/api/invoices/invoice-1/billing-portal', {
      method: 'POST',
    }),
    { params: Promise.resolve({ id: 'invoice-1' }) }
  )

describe('POST /api/invoices/[id]/billing-portal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(auth).mockResolvedValue({ userId: 'clerk-1' } as never)
    vi.mocked(db.query.users.findFirst).mockResolvedValue({
      id: 'user-1',
    } as never)
    vi.mocked(subscriptionService.getInvoiceSubscription).mockResolvedValue({
      clientId: 'user-1',
    } as never)
    vi.mocked(subscriptionService.createPortalUrl).mockResolvedValue(
      'https://billing.stripe.test/p1'
    )
  })

  it('opens the portal for the owning client', async () => {
    const response = await call()

    expect(await response.json()).toEqual({
      url: 'https://billing.stripe.test/p1',
    })
  })

  it('hides plans owned by another client', async () => {
    vi.mocked(subscriptionService.getInvoiceSubscription).mockResolvedValue({
      clientId: 'someone-else',
    } as never)

    expect((await call()).status).toBe(404)
    expect(subscriptionService.createPortalUrl).not.toHaveBeenCalled()
  })

  it('requires authentication', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never)

    expect((await call()).status).toBe(401)
  })
})
