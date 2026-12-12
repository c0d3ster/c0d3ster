import type { Metadata } from 'next'

import { ClaimProjectRequest } from '@/components/molecules'
import { CleanPageTemplate } from '@/components/templates'
import { BRAND_NAME } from '@/constants'

export const metadata: Metadata = {
  title: `Claim Project Request - ${BRAND_NAME}`,
}

type PageProps = {
  params: Promise<{ token: string }>
}

// /dashboard is behind auth.protect(), so signed-out visitors sign in or sign up first
// and come back here
const ClaimProjectRequestPage = async ({
  params,
}: PageProps): Promise<React.ReactElement> => {
  const { token } = await params

  return (
    <CleanPageTemplate>
      <div className='container mx-auto px-4'>
        <div className='mx-auto max-w-xl'>
          <ClaimProjectRequest token={token} />
        </div>
      </div>
    </CleanPageTemplate>
  )
}

export default ClaimProjectRequestPage
