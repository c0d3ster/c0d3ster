import type { ReactNode } from 'react'

import { CleanPageTemplate } from '@/components/templates'

const LeadsLayout = ({
  children,
}: {
  children: ReactNode
}): React.ReactElement => (
  <CleanPageTemplate>
    <div className='container mx-auto px-3 sm:px-4'>
      <div className='mx-auto max-w-6xl'>
        <h1 className='mb-4 font-mono text-2xl font-bold text-green-400 sm:text-3xl'>
          LEADS
        </h1>
        {children}
      </div>
    </div>
  </CleanPageTemplate>
)

export default LeadsLayout
