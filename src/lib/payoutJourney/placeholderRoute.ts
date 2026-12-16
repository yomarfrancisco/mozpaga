/**
 * PLACEHOLDER ROUTE — delete this file once routes are recorded for every part.
 *
 * The path a paid part really took (the banks between pay-in bank and payout bank) is not recorded
 * yet. Until it is, the row shows a made-up but STABLE route: a pure function of the
 * slot id, so it never changes between renders, refreshes or devices.
 *
 * To remove: delete this file, then drop the `placeholderRouteFor` call in
 * `partRoute.ts` (a part with no recorded source bank then shows no route).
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
  /** The bank in between when there is just one. */
  middleBank: RouteBankKey
  /** Banks involved between pay-in bank and payout bank: 1 to 9 (1 = just `middleBank`). */
  between: number
}

export function placeholderRouteFor(seed: string): PlaceholderRoute {
  const middleBank = ROUTE_BANK_KEYS[fnv1a(`src:${seed}`) % ROUTE_BANK_KEYS.length]!
  const between = 1 + (fnv1a(`between:${seed}`) % 9)
  return { middleBank, between }
}
