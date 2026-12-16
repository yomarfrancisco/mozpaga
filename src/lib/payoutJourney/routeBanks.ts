/**
 * Banks a part can have been sent from. Keys match what ops records on the slot
 * (functions/src/treasury/routeBanks.ts). SA banks we have a logo for.
 */
const BANKS = [
  { key: 'ABSA', src: '/assets/banks/bank-absa.png' },
  { key: 'FNB', src: '/assets/banks/bank-fnb.png' },
  { key: 'NEDBANK', src: '/assets/banks/bank-nedbank.png' },
  { key: 'STANDARD', src: '/assets/banks/bank-standard.png' },
  { key: 'DISCOVERY', src: '/assets/banks/bank-discovery.png' },
  { key: 'INVESTEC', src: '/assets/banks/bank-investec.png' },
  { key: 'TYME', src: '/assets/banks/bank-tyme.png' },
] as const

export type RouteBankKey = (typeof BANKS)[number]['key']

export const ROUTE_BANK_KEYS: readonly RouteBankKey[] = BANKS.map((b) => b.key)

/** Logo for a recorded source bank key, or null if it is not one we know. */
export function routeBankSrc(key: string | null | undefined): string | null {
  const k = String(key || '').trim().toUpperCase()
  return BANKS.find((b) => b.key === k)?.src ?? null
}

/** Key of the bank whose logo is `src`, if it is one of ours. */
export function routeBankKeyForSrc(src: string | null | undefined): RouteBankKey | null {
  return BANKS.find((b) => b.src === src)?.key ?? null
}

/** Pay-in banks (route start). Today every pay-in lands at Moza. */
const PAY_IN_BANKS: Record<string, string> = {
  MOZA: '/assets/banks/bank-moza.png',
}

/** Logo for the bank the pay-in landed at; older records carry none and were all Moza. */
export function payInBankSrc(key: string | null | undefined): string {
  return PAY_IN_BANKS[String(key || 'MOZA').trim().toUpperCase()] ?? PAY_IN_BANKS.MOZA!
}
