/**
 * The route tiles on a routing-card row (board 95.3, version C). The pay-in bank
 * (Moza) is never shown.
 *  - Paid part:   source bank → (dark "+N" if more banks in between) → payout bank,
 *                 all in full colour: the route it really took.
 *  - Unpaid part: its EXPECTED route in the same layout, the expected banks faint and
 *                 the payout bank in full colour (that end is certain).
 * When a part is paid its row switches to the real route, which may differ.
 * The source bank and the banks in between are placeholder until real routes are recorded.
 */
import { placeholderRouteFor } from './placeholderRoute'
import { routeBankSrc } from './routeBanks'

export type PartRoute = {
  /** Logo sources in order: [source, payout bank]. */
  bankLogos: string[]
  /** Banks in between (1–9): a dark "+N" tile after the source. 0: none. */
  routePlus: number
  /** Expected route (not yet paid): every tile except the last is faint. */
  routeFaint: boolean
}

const NONE: PartRoute = { bankLogos: [], routePlus: 0, routeFaint: false }

export function partRoute(args: {
  paid: boolean
  /** Stable id of the part (the slot id; the paid post's id for older payments). */
  seed: string
  /** Bank key recorded by ops as the bank this part was sent from, if any. */
  sourceBank?: string | null
  /** Logo of the user's payout bank; without it there is no route to show. */
  destSrc: string | undefined
}): PartRoute {
  const { paid, seed, sourceBank, destSrc } = args
  if (!destSrc) return NONE
  if (paid) {
    // Recorded: the real source bank, and nothing invented about banks in between.
    const recorded = routeBankSrc(sourceBank)
    if (recorded) return { bankLogos: [recorded, destSrc], routePlus: 0, routeFaint: false }
  }
  // Placeholder. The expected route and the paid route are seeded differently, so they
  // may differ; each is fixed for a given slot id.
  const ph = placeholderRouteFor(paid ? seed : `expected:${seed}`)
  const src = routeBankSrc(ph.sourceBank)
  if (!src) return { bankLogos: [destSrc], routePlus: 0, routeFaint: false }
  return {
    bankLogos: [src, destSrc],
    routePlus: Math.max(0, Math.min(9, ph.between)),
    routeFaint: !paid,
  }
}
