import type { Metadata } from 'next'

import { ExpandingUnderline } from '@/components/atoms'
import { AnimatedHeading, ProjectRequestForm } from '@/components/molecules'
import { CleanPageTemplate } from '@/components/templates'
import { BRAND_NAME } from '@/constants'

export const metadata: Metadata = {
  title: `Request Project For Client - ${BRAND_NAME}`,
  description: 'Create a project request on behalf of a client',
}

// Admin-only: the mutation behind the form rejects anyone else
const RequestProjectForClientPage = (): React.ReactElement => (
  <CleanPageTemplate>
    <div className='container mx-auto px-4'>
      <div className='mx-auto max-w-4xl'>
        <div className='mb-8 text-center'>
          <AnimatedHeading
            text='REQUEST FOR CLIENT'
            level='h1'
            variant='section'
            className='mb-4'
          />
          <ExpandingUnderline />

          <p className='mt-6 font-mono text-base text-green-300/80'>
            Create a request for a client. They get an email with a link to add
            it to their account.
          </p>
        </div>

        <div className='rounded-lg border border-green-400/20 bg-black/80 p-8 shadow-2xl backdrop-blur-sm'>
          <ProjectRequestForm onBehalf />
        </div>
      </div>
    </div>
  </CleanPageTemplate>
)

export default RequestProjectForClientPage
