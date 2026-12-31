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
  const cancel = vi.fn()
  const values = vi.fn()
  const mockRows = (rows: Record<string, unknown>[]): void => {
    vi.mocked(db.select).mockReturnValue({
      from: () => ({ where: async () => rows }),
    } as never)
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getStripe).mockReturnValue({
      subscriptions: { retrieve, cancel },
    } as never)
    retrieve.mockResolvedValue(subscription)
    values.mockReturnValue({ onConflictDoUpdate: vi.fn() })
    vi.mocked(db.insert).mockReturnValue({ values } as never)
    vi.mocked(db.transaction).mockImplementation(async (cb) => cb(db as never))
    mockRows([])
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

  it('cancels a second plan on a project instead of billing it twice', async () => {
    mockRows([{ stripeSubscriptionId: 'sub_other', status: 'active' }])
    cancel.mockResolvedValue({ ...subscription, status: 'canceled' })

    await service.syncFromStripe('sub_1')

    expect(cancel).toHaveBeenCalledWith('sub_1')
    expect(logger.error).toHaveBeenCalled()
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'canceled' })
    )
  })

  it('keeps the original plan when a duplicate is also on record', async () => {
    mockRows([
      { stripeSubscriptionId: 'sub_1', status: 'active' },
      { stripeSubscriptionId: 'sub_other', status: 'active' },
    ])

    await service.syncFromStripe('sub_1')

    expect(cancel).not.toHaveBeenCalled()
  })

  it('stores the state read inside the lock, not the earlier one', async () => {
    retrieve
      .mockResolvedValueOnce(subscription)
      .mockResolvedValueOnce({ ...subscription, status: 'canceled' })

    await service.syncFromStripe('sub_1')

    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'canceled' })
    )
  })

  it('cancelNow leaves a plan that already ended alone', async () => {
    retrieve.mockResolvedValue({ ...subscription, status: 'canceled' })
    await service.cancelNow('sub_1')

    expect(cancel).not.toHaveBeenCalled()

    retrieve.mockResolvedValue(subscription)
    await service.cancelNow('sub_1')

    expect(cancel).toHaveBeenCalledWith('sub_1')
  })
})
