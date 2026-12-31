import { expect, it, vi } from 'vitest'

import { getStripe } from '@/libs/Stripe'

import { expireOpenCheckouts } from './openCheckouts'

vi.mock('@/libs/Stripe', () => ({ getStripe: vi.fn() }))

it('expires only the matching open sessions', async () => {
  const expire = vi.fn()
  vi.mocked(getStripe).mockReturnValue({
    checkout: {
      sessions: {
        async *list () {
          yield { id: 'cs_1', metadata: { invoiceId: 'a' } }
          yield { id: 'cs_2', metadata: { invoiceId: 'b' } }
        },
        expire,
      },
    },
  } as never)

  await expireOpenCheckouts(({ metadata }) => metadata?.invoiceId === 'b')

  expect(expire).toHaveBeenCalledExactlyOnceWith('cs_2')
})
