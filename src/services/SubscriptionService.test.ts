import { beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/libs/DB'
import { logger } from '@/libs/Logger'
import { getStripe } from '@/libs/Stripe'

import { SubscriptionService } from './SubscriptionService'

vi.mock('@/libs/Stripe', () => ({ getStripe: vi.fn() }))
vi.mock('@/libs/Logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const metadata = {
  invoiceId: 'a3bb189e-8bf9-4c4b-9c3d-1f2e3d4c5b6a',
  projectId: 'b3bb189e-8bf9-4c4b-9c3d-1f2e3d4c5b6a',
  clientId: 'c3bb189e-8bf9-4c4b-9c3d-1f2e3d4c5b6a',
  plan: 'hosted',
}

const subscription = {
  id: 'sub_1',
  status: 'active',
  customer: 'cus_1',
  metadata,
  cancel_at: null,
  cancel_at_period_end: false,
  items: {
    data: [{ price: { unit_amount: 2000 }, current_period_end: 1800000000 }],
  },
}

describe('SubscriptionService.syncFromStripe', () => {
  const service = new SubscriptionService()
  const retrieve = vi.fn()
  const values = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getStripe).mockReturnValue({
      subscriptions: { retrieve },
    } as never)
    retrieve.mockResolvedValue(subscription)
    values.mockReturnValue({ onConflictDoUpdate: vi.fn() })
    vi.mocked(db.insert).mockReturnValue({ values } as never)
    vi.mocked(db.query.projectSubscriptions.findFirst).mockResolvedValue(
      undefined
    )
  })

  it('stores the plan against its project', async () => {
    await service.syncFromStripe('sub_1')

    expect(values).toHaveBeenCalledWith({
      ...metadata,
      stripeSubscriptionId: 'sub_1',
      monthlyPrice: 20,
      stripeCustomerId: 'cus_1',
      status: 'active',
      currentPeriodEnd: new Date(1800000000 * 1000),
      cancelAtPeriodEnd: false,
    })
  })

  it('reads a cancellation scheduled by date as cancelling', async () => {
    retrieve.mockResolvedValue({ ...subscription, cancel_at: 1800000000 })

    await service.syncFromStripe('sub_1')

    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ cancelAtPeriodEnd: true })
    )
  })

  it('ignores subscriptions that are not site plans', async () => {
    retrieve.mockResolvedValue({ ...subscription, metadata: {} })

    await service.syncFromStripe('sub_1')

    expect(values).not.toHaveBeenCalled()
  })

  it('reports a project that is being billed twice', async () => {
    vi.mocked(db.query.projectSubscriptions.findFirst).mockResolvedValue({
      stripeSubscriptionId: 'sub_other',
    } as never)

    await service.syncFromStripe('sub_1')

    expect(logger.error).toHaveBeenCalled()
  })
})
