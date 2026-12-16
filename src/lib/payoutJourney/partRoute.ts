/**
 * The route tiles on a routing-card row.
 *  - Paid part:   source bank → (dark "+N" if banks in between) → the user's payout bank.
 *  - Unpaid part: only the user's payout bank.
 * Moza (the pay-in bank) is never shown on a row.
 */
import { placeholderRouteFor } from './placeholderRoute'
import { routeBankSrc } from './routeBanks'

export type PartRoute = {
  /** Logo sources in order: [source, payout bank] or [payout bank]. */
  bankLogos: string[]
  /** Banks in between (1–9) → a dark "+N" tile after the first logo; 0 or absent: none. */
  routePlus: number
}

const NONE: PartRoute = { bankLogos: [], routePlus: 0 }

export function partRoute(args: {
  paid: boolean
  /** Stable id of the part (the slot id; the paid post's id for older payments). */
  seed: string
  /** Source bank key recorded by ops, if any. */
  sourceBank?: string | null
  /** Logo of the user's payout bank; without it there is no route to show. */
  destSrc: string | undefined
}): PartRoute {
  const { paid, seed, sourceBank, destSrc } = args
  if (!destSrc) return NONE
  if (!paid) return { bankLogos: [destSrc], routePlus: 0 }
  // Recorded: the real source bank, and nothing invented about banks in between.
  const recorded = routeBankSrc(sourceBank)
  if (recorded) return { bankLogos: [recorded, destSrc], routePlus: 0 }
  const ph = placeholderRouteFor(seed)
  const src = routeBankSrc(ph.sourceBank)
  if (!src) return { bankLogos: [destSrc], routePlus: 0 }
  return { bankLogos: [src, destSrc], routePlus: Math.max(0, Math.min(9, ph.between)) }
}
