'use client'

import { Button } from '@/components/atoms'

// The browser's print dialog also saves PDFs
export const PrintInvoiceButton = (): React.ReactElement => (
  <Button onClick={() => window.print()}>PRINT OR SAVE PDF</Button>
)
