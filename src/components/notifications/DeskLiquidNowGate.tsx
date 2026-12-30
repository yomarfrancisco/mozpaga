'use client'

import type { ActivityItem } from '@/store/activity'
import { DeskPayoutStepsMessage } from '@/components/notifications/DeskPayoutStepsMessage'
import { DeskInvoiceRequest, useInvoiceDeskState } from '@/components/notifications/DeskInvoiceRequest'

function formPrefill(state: ReturnType<typeof useInvoiceDeskState>['state']) {
  const reads = state.request?.reads || []
  const withAccount = reads.filter((row) => String(row.accountNumber || '').replace(/\D/g, '').length >= 8)
  if (!withAccount.length) return null
  const first = String(withAccount[0].accountNumber || '').replace(/\D/g, '')
  if (withAccount.some((row) => String(row.accountNumber || '').replace(/\D/g, '') !== first)) return null
  return {
    bankName: withAccount[0].bankName || '',
    accountNumber: first,
    accountHolderName: withAccount[0].accountHolderName || withAccount[0].supplierName || '',
  }
}

export function DeskLiquidNowGate({
  item,
  onReady,
  liveArrival,
  interactive,
}: {
  item: ActivityItem
  onReady?: () => void
  liveArrival?: boolean
  interactive: boolean
}) {
  const { state, refresh } = useInvoiceDeskState()
  const invoices = state.request?.invoices || []
  const arrived = invoices.length > 0
  const hourPassed = Boolean(state.request?.createdAtMs && Date.now() - state.request.createdAtMs >= 60 * 60 * 1000)
  const showInvoice = state.enabled && state.request
  const showForm = !state.enabled || arrived || hourPassed
  const prefill = arrived ? formPrefill(state) : null

  return (
    <>
      {showInvoice ? <DeskInvoiceRequest state={state} onChanged={() => void refresh()} /> : null}
      {showForm ? (
        <DeskPayoutStepsMessage
          item={item}
          onReady={onReady}
          liveArrival={liveArrival}
          interactive={interactive}
          invoicePrefill={prefill}
          invoiceCopy={state.enabled}
        />
      ) : null}
    </>
  )
}
