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
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

export function getPaymentCatalog(): PaymentCatalog {
  return catalog
}

export function getPaymentCatalogUid(): string | null {
  return loadedUid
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
  setRoutingInventory({ cards: [], machines: [], forbiddenPairs: [] })
  emit()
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
