import type { ProjectFeature } from '@/graphql/generated/graphql'

import { getLineItemNotes } from '@/libs/featureLabels'
import { formatCurrency } from '@/utils/Invoice'

type InvoiceLineItemsTableProps = {
  lineItems: ReadonlyArray<{
    id: string
    feature?: ProjectFeature | null
    description: string
    quantity: number
    unitPrice: number
    total: number
    sortOrder: number
  }>
}

const cell = 'border border-green-400/40 px-3 py-2 print:border-black print:px-2 print:py-1'

export const InvoiceLineItemsTable = ({
  lineItems,
}: InvoiceLineItemsTableProps): React.ReactElement => {
  const sorted = [...lineItems].sort((a, b) => a.sortOrder - b.sortOrder)

  return (
    <div className='overflow-x-auto'>
      <table className='w-full border-2 border-green-400/60 font-mono text-sm text-green-300 print:border-black print:text-xs print:text-black'>
        <thead>
          <tr className='bg-green-400 text-left font-bold text-black print:bg-green-600 print:text-white'>
            <th className={cell}>Service</th>
            <th className={`${cell} text-right`}>Rate</th>
            <th className={`${cell} text-right`}>Total price</th>
            <th className={`${cell} hidden sm:table-cell print:table-cell`}>
              Notes
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((item) => {
            const notes = getLineItemNotes(item)
            return (
              <tr key={item.id} className='break-inside-avoid'>
                <td className={cell}>
                  <p>{item.description}</p>
                  {/* Phones have no room for a fourth column */}
                  {notes && (
                    <p className='mt-1 text-xs text-green-300/60 sm:hidden print:hidden'>
                      {notes}
                    </p>
                  )}
                </td>
                <td className={`${cell} text-right whitespace-nowrap`}>
                  {item.quantity !== 1 && `${item.quantity} × `}
                  {formatCurrency(item.unitPrice)}
                </td>
                <td className={`${cell} text-right`}>
                  {formatCurrency(item.total)}
                </td>
                <td
                  className={`${cell} hidden w-2/5 bg-green-400/10 text-xs sm:table-cell print:table-cell print:bg-green-50 print:text-[10px]`}
                >
                  {notes}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
