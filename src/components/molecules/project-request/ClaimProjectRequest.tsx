'use client'

import { useClerk } from '@clerk/nextjs'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { useClaimProjectRequest } from '@/apiClients'
import { Button } from '@/components/atoms'
import { SUPPORT_EMAIL } from '@/constants'

type ClaimProjectRequestProps = {
  token: string
}

const ERROR_MESSAGES: Record<string, string> = {
  EMAIL_MISMATCH:
    'You are signed in with a different email than the one this invite was sent to. Sign in with that address, or ask us to resend it.',
  ALREADY_CLAIMED: 'This project request has already been added to another account.',
  PROJECT_REQUEST_NOT_FOUND: 'This link is not valid.',
}

const FALLBACK_MESSAGE = 'Something went wrong. Try the link again in a moment.'

export const ClaimProjectRequest = ({
  token,
}: ClaimProjectRequestProps): React.ReactElement => {
  const router = useRouter()
  const { signOut } = useClerk()
  const [claimProjectRequest] = useClaimProjectRequest()
  const [errorCode, setErrorCode] = useState<string | null>(null)
  // Strict mode runs effects twice in dev; the claim only needs to fire once
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    const claim = async (): Promise<void> => {
      try {
        const { data } = await claimProjectRequest({ variables: { token } })
        const result = data?.claimProjectRequest
        if (result?.projectRequestId) {
          router.replace(`/dashboard/project-requests/${result.projectRequestId}`)
          return
        }
        setErrorCode(result?.errorCode ?? 'UNKNOWN')
      } catch {
        setErrorCode('UNKNOWN')
      }
    }
    void claim()
  }, [claimProjectRequest, router, token])

  if (!errorCode) {
    return (
      <div className='py-20 text-center font-mono text-green-400/60'>
        Adding the project request to your account...
      </div>
    )
  }

  const isEmailMismatch = errorCode === 'EMAIL_MISMATCH'

  return (
    <div className='rounded-lg border border-red-400/30 bg-black/60 p-6 text-center'>
      <h1 className='mb-3 font-mono text-lg font-bold text-red-400'>
        COULD NOT CLAIM THIS REQUEST
      </h1>
      <p className='mb-6 font-mono text-sm text-green-300/80'>
        {ERROR_MESSAGES[errorCode] ?? FALLBACK_MESSAGE}
      </p>
      <div className='flex flex-wrap justify-center gap-3'>
        {isEmailMismatch && (
          <Button
            type='button'
            onClick={() =>
              signOut({ redirectUrl: `/dashboard/claim/${token}` })
            }
          >
            SWITCH ACCOUNT
          </Button>
        )}
        <Link
          href='/dashboard'
          className='rounded border border-green-400/30 px-4 py-2 font-mono text-sm text-green-400 hover:bg-green-400 hover:text-black'
        >
          GO TO DASHBOARD
        </Link>
      </div>
      <p className='mt-6 font-mono text-xs text-green-300/50'>
        Need help? Email {SUPPORT_EMAIL}
      </p>
    </div>
  )
}
