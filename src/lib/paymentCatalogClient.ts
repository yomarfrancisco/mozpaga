'use client'

import { getFirebaseAuth } from '@/lib/firebase'
import {
  applyPaymentCatalog,
  clearPaymentCatalog,
  getPaymentCatalog,
  getPaymentCatalogUid,
  type PaymentCatalog,
} from '@/lib/paymentCatalogState'

export type { PaymentCatalog }
export {
  applyPaymentCatalog,
  clearPaymentCatalog,
  depositDetails,
  getPaymentCatalog,
  primaryFundAccount,
  subscribePaymentCatalog,
} from '@/lib/paymentCatalogState'

let inflight: Promise<PaymentCatalog> | null = null

export async function ensurePaymentCatalog(opts?: { refresh?: boolean }): Promise<PaymentCatalog> {
  const user = getFirebaseAuth().currentUser
  if (!user) {
    clearPaymentCatalog()
    return getPaymentCatalog()
  }
  if (!opts?.refresh && getPaymentCatalogUid() === user.uid && getPaymentCatalog().fundAccounts.length > 0) {
    return getPaymentCatalog()
  }
  if (inflight) return inflight
  inflight = (async () => {
    const token = await user.getIdToken()
    const res = await fetch('/api/me/payment-catalog', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      throw new Error('Could not load payment accounts')
    }
    const body = (await res.json()) as PaymentCatalog
    applyPaymentCatalog(body, user.uid)
    return getPaymentCatalog()
  })().finally(() => {
    inflight = null
  })
  return inflight
}
