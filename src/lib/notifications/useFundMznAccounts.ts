'use client'

import { useSyncExternalStore } from 'react'
import { subscribePaymentCatalog } from '@/lib/paymentCatalogState'
import { getFundMznAccounts } from '@/lib/notifications/fundMznAccounts'
import type { FundMznAccount } from '@/lib/paymentCatalogTypes'

export function useFundMznAccounts(): FundMznAccount[] {
  return useSyncExternalStore(subscribePaymentCatalog, getFundMznAccounts, () => [])
}
