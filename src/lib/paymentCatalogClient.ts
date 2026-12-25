'use client'

import { getFirebaseAuth } from '@/lib/firebase'
import type {
  BankAccountDetails,
  CountryCode,
  FundMznAccount,
  MozambiqueBank,
  NamedResource,
  SelectedBank,
  SouthAfricaBank,
} from '@/lib/paymentCatalogTypes'
import { setRoutingInventory } from '@/lib/routing/inventoryRuntime'

export type PaymentCatalog = {
  fundAccounts: FundMznAccount[]
  cards: NamedResource[]
  machines: NamedResource[]
  forbiddenPairs: Array<{ cardId: number; machineId: number }>
  merchantTokens: string[]
  mozambiqueBanks: Partial<Record<MozambiqueBank, BankAccountDetails>>
  southAfricaBanks: Partial<Record<SouthAfricaBank, BankAccountDetails>>
  depositBanks: Partial<Record<CountryCode, BankAccountDetails>>
}

const EMPTY: PaymentCatalog = {
  fundAccounts: [],
  cards: [],
  machines: [],
  forbiddenPairs: [],
  merchantTokens: [],
  mozambiqueBanks: {},
  southAfricaBanks: {},
  depositBanks: {},
}

let catalog: PaymentCatalog = EMPTY
let loadedUid: string | null = null
let inflight: Promise<PaymentCatalog> | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function getPaymentCatalog(): PaymentCatalog {
  return catalog
}

export function subscribePaymentCatalog(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function applyPaymentCatalog(next: PaymentCatalog, uid?: string | null) {
  catalog = {
    fundAccounts: next.fundAccounts || [],
    cards: next.cards || [],
    machines: next.machines || [],
    forbiddenPairs: next.forbiddenPairs || [],
    merchantTokens: next.merchantTokens || [],
    mozambiqueBanks: next.mozambiqueBanks || {},
    southAfricaBanks: next.southAfricaBanks || {},
    depositBanks: next.depositBanks || {},
  }
  loadedUid = uid ?? loadedUid
  setRoutingInventory({
    cards: catalog.cards,
    machines: catalog.machines,
    forbiddenPairs: catalog.forbiddenPairs,
  })
  emit()
}

export function clearPaymentCatalog() {
  catalog = EMPTY
  loadedUid = null
  inflight = null
  setRoutingInventory({ cards: [], machines: [], forbiddenPairs: [] })
  emit()
}

export async function ensurePaymentCatalog(opts?: { refresh?: boolean }): Promise<PaymentCatalog> {
  const user = getFirebaseAuth().currentUser
  if (!user) {
    clearPaymentCatalog()
    return catalog
  }
  if (!opts?.refresh && loadedUid === user.uid && catalog.fundAccounts.length > 0) {
    return catalog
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
    return catalog
  })().finally(() => {
    inflight = null
  })
  return inflight
}

export function primaryFundAccount(): FundMznAccount | null {
  return catalog.fundAccounts[0] || null
}

export function depositDetails(
  countryCode: CountryCode,
  bank?: SelectedBank
): BankAccountDetails | null {
  if (countryCode === 'MZ' && bank && catalog.mozambiqueBanks[bank as MozambiqueBank]) {
    return catalog.mozambiqueBanks[bank as MozambiqueBank] || null
  }
  if (countryCode === 'ZA' && bank === 'FNB' && catalog.southAfricaBanks.FNB) {
    return catalog.southAfricaBanks.FNB
  }
  return catalog.depositBanks[countryCode] || null
}
