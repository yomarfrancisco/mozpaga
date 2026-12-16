/**
 * PLACEHOLDER ROUTE — delete this file once routes are recorded for every part.
 *
 * The path a part takes (the banks before the payout bank) is not recorded yet, nor is
 * the route expected for a part still to be paid. Until they are, rows show a made-up
 * but STABLE route: a pure function of the slot id (the expected route and the paid
 * route are seeded differently, so they can differ), so it never changes between renders, refreshes or devices.
 *
 * To remove: delete this file, then drop the `placeholderRouteFor` call in
 * `partRoute.ts` (a part with no recorded source bank then shows only the payout bank).
 */
import { ROUTE_BANK_KEYS, type RouteBankKey } from './routeBanks'

/** FNV-1a, 32-bit. Deterministic everywhere (no Math.random, no Date). */
function fnv1a(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export type PlaceholderRoute = {
  /** The bank the rand came from. */
  sourceBank: RouteBankKey
  /** Banks the rand passed through before the payout bank (the source included): 1 to 9. */
  banks: number
}

export function placeholderRouteFor(seed: string): PlaceholderRoute {
  const sourceBank = ROUTE_BANK_KEYS[fnv1a(`src:${seed}`) % ROUTE_BANK_KEYS.length]!
  const banks = (fnv1a(`banks:${seed}`) % 9) + 1
  return { sourceBank, banks }
}
