/**
 * Banks ops can name as "sent from" when confirming a release. Keys are what is stored
 * on the slot; the app maps each key to its logo (src/lib/payoutJourney/routeBanks.ts).
 * Only SA banks we have a logo for.
 */
export const ROUTE_SOURCE_BANK_KEYS = [
  'ABSA',
  'FNB',
  'NEDBANK',
  'STANDARD',
  'DISCOVERY',
  'INVESTEC',
  'TYME',
] as const

export type RouteSourceBankKey = (typeof ROUTE_SOURCE_BANK_KEYS)[number]

export function parseRouteSourceBank(v: unknown): RouteSourceBankKey | null {
  if (typeof v !== 'string') return null
  const key = v.trim().toUpperCase()
  return (ROUTE_SOURCE_BANK_KEYS as readonly string[]).includes(key) ? (key as RouteSourceBankKey) : null
}
