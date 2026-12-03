import type { Metadata } from 'next'

import { LeadsView } from '@/components/organisms'
import { BRAND_NAME } from '@/constants'

export const metadata: Metadata = {
  title: `Leads - ${BRAND_NAME}`,
}

const LeadsPage = (): React.ReactElement => <LeadsView />

export default LeadsPage
