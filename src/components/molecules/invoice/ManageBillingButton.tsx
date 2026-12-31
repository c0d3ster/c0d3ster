'use client'

import { useState } from 'react'

import { Button } from '@/components/atoms'

type ManageBillingButtonProps = {
  invoiceId: string
}

type PortalResponse = {
  url?: string
  error?: string
}

export const ManageBillingButton = ({
  invoiceId,
}: ManageBillingButtonProps): React.ReactElement => {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleOpen = async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`/api/invoices/${invoiceId}/billing-portal`, {
        method: 'POST',
      })
      const body: PortalResponse = await response.json()
      if (response.ok && body.url) {
        window.location.assign(body.url)
        return
      }
      setError(body.error ?? 'Could not open billing. Please try again.')
    } catch {
      setError('Could not open billing. Please try again.')
    }
    setLoading(false)
  }

  return (
    <div>
      <Button onClick={handleOpen} disabled={loading}>
        {loading ? 'OPENING...' : 'MANAGE OR CANCEL PLAN'}
      </Button>
      {error && <p className='mt-2 font-mono text-xs text-red-400'>{error}</p>}
    </div>
  )
}
