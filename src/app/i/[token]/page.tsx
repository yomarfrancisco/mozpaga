'use client'

import Home from '@/app/page'
import { InvoiceSmsSheet } from '@/components/invoice/InvoiceSmsSheet'

export default function InvoiceLinkPage({ params }: { params: { token: string } }) {
  return (
    <>
      <Home />
      <InvoiceSmsSheet token={params.token} />
    </>
  )
}
