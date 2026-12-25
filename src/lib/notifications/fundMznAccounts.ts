/**
 * Day-1 funding accounts for the desk fund tile.
 * Labels and account numbers come from the signed-in payment catalog.
 */

import {
  getPaymentCatalog,
  subscribePaymentCatalog,
} from '@/lib/paymentCatalogClient'
import type { FundMznAccount } from '@/lib/paymentCatalogTypes'
import { useSyncExternalStore } from 'react'

export type { FundMznAccount }

export function fundAccountBrandTileSrc(account: Pick<FundMznAccount, 'tileKey'>): string {
  const key = account.tileKey || 'generic'
  return `/assets/banks/bank-${key}.png`
}

export function getFundMznAccounts(): FundMznAccount[] {
  return getPaymentCatalog().fundAccounts
}

export function useFundMznAccounts(): FundMznAccount[] {
  return useSyncExternalStore(subscribePaymentCatalog, getFundMznAccounts, () => [])
}

export function buildFundPaymentReference(refCode: string, now = new Date()): string {
  const accounts = getFundMznAccounts()
  const match = accounts.find((account) => account.refCode === refCode)
  const prefix =
    match?.referencePrefix ||
    `PAY${String(refCode || 'IN')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8)}`
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const seq = String((Date.now() % 900) + 100)
  return `${prefix}${y}${m}${d}${seq}`
}

export function indexForFundAccountNumber(accountNumber?: string | null): number {
  const digits = String(accountNumber || '').replace(/\s/g, '')
  if (!digits) return 0
  const accounts = getFundMznAccounts()
  const idx = accounts.findIndex((a) => {
    const nib = a.nib.replace(/\s/g, '')
    return nib === digits || nib.endsWith(digits) || digits.endsWith(nib.slice(-13))
  })
  return idx >= 0 ? idx : 0
}
