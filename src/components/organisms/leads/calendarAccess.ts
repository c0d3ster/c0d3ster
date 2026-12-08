import type { useUser } from '@clerk/nextjs'

import { GOOGLE_CALENDAR_EVENTS_SCOPE } from '@/constants'

type ClerkUser = NonNullable<ReturnType<typeof useUser>['user']>

// Ask Google, through Clerk, to add calendar access to the user's Google sign in.
// Resolves to the Google consent page to send the user to, or null when Clerk
// gave none back.
export const requestCalendarAccess = async (
  user: ClerkUser,
  returnUrl: string
): Promise<string | null> => {
  const params = {
    additionalScopes: [GOOGLE_CALENDAR_EVENTS_SCOPE],
    redirectUrl: returnUrl,
  }
  const google = user.externalAccounts.find(
    ({ provider }) => provider === 'google'
  )
  const account = google
    ? await google.reauthorize(params)
    : await user.createExternalAccount({ strategy: 'oauth_google', ...params })
  return account.verification?.externalVerificationRedirectURL?.href ?? null
}
