'use client'

import { Button } from '@/components/atoms'

type PrintInvoiceButtonProps = {
  size?: 'sm' | 'md'
}

// The browser's print dialog also saves PDFs
export const PrintInvoiceButton = ({
  size = 'md',
}: PrintInvoiceButtonProps): React.ReactElement => (
  <Button size={size} onClick={() => window.print()}>
    PRINT OR SAVE PDF
  </Button>
)
