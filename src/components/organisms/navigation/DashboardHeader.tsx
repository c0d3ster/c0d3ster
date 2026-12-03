'use client'

import { useGetMyInvoices } from '@/apiClients/invoiceApiClient'
import { useGetMe } from '@/apiClients/userApiClient'
import { isAdminRole } from '@/utils/RoleConstants'

import type { NavItem } from './SiteHeader'

import { SiteHeader } from './SiteHeader'

const INVOICES_ITEM: NavItem = {
  label: 'INVOICES',
  href: '/dashboard/invoices',
  shortLabel: 'INV',
}

const LEADS_ITEM: NavItem = {
  label: 'LEADS',
  href: '/dashboard/leads',
  shortLabel: 'LEADS',
}

type DashboardHeaderProps = {
  menuItems: NavItem[]
}

// Admins always get the invoices and leads tabs; clients get invoices only
// once they have been sent one, and never leads
export const DashboardHeader = ({
  menuItems,
}: DashboardHeaderProps): React.ReactElement => {
  const { data: meData, loading: meLoading } = useGetMe()
  const { data: invoiceData, loading: invoicesLoading } = useGetMyInvoices()

  // The nav is centered, so a late INVOICES item shifts every other item
  const isNavLoading =
    (meLoading && !meData) || (invoicesLoading && !invoiceData)

  const isAdmin = isAdminRole(meData?.me?.role)
  const showInvoices =
    isAdmin || (invoiceData?.getMyInvoices.length ?? 0) > 0

  const extraItems = [
    ...(showInvoices ? [INVOICES_ITEM] : []),
    ...(isAdmin ? [LEADS_ITEM] : []),
  ]

  const items = [menuItems[0], ...extraItems, ...menuItems.slice(1)].filter(
    (item): item is NavItem => item !== undefined
  )

  return (
    <SiteHeader menuItems={items} isDashboard isNavPending={isNavLoading} />
  )
}
