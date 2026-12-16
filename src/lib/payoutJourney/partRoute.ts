/**
 * The route tiles on a routing-card row (boards 95.3 version D, 95.19): EXACTLY TWO tiles.
 * The pay-in bank (Moza) is never shown.
 *  - First tile:  the single bank before the payout bank; or, when more than one bank was
 *                 involved, a dark "+N" tile (N = number of banks, never more than 9).
 *  - Second tile: the user's payout bank.
 *  - Paid part:   both tiles in full colour: the route it really took.
 *  - Unpaid part: its EXPECTED route, both tiles faint: provisional until the part is paid.
 * When a part is paid its row switches to the real route, which may differ.
 * The banks are placeholder until real routes are recorded.
 */
import { placeholderRouteFor } from './placeholderRoute'
import { routeBankKeyForSrc, routeBankSrc } from './routeBanks'

export type PartRoute = {
  /**
   * Logo tiles, in order. [bank, payout bank], or just [payout bank] when `routePlus` is
   * set (the dark "+N" tile then takes the first place).
   */
  bankLogos: string[]
  /** More than one bank involved: N (2–9) shown as a dark "+N" first tile. 0: a single bank. */
  routePlus: number
  /**
   * Every bank between the pay-in bank and the payout bank, in order (1–9 logos).
   * Used when a row is opened to show the whole path (board 95.21).
   */
  routeBanks: string[]
  /** Expected route (not yet paid): every tile is faint. */
  routeFaint: boolean
}

const NONE: PartRoute = { bankLogos: [], routePlus: 0, routeBanks: [], routeFaint: false }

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
    // Recorded: the real source bank, a single bank (nothing invented about others).
    const recorded = routeBankSrc(sourceBank)
    if (recorded) return { bankLogos: [recorded, destSrc], routePlus: 0, routeBanks: [recorded], routeFaint: false }
  }
  // Placeholder. The expected route and the paid route are seeded differently, so they
  // may differ; each is fixed for a given slot id.
  const ph = placeholderRouteFor(paid ? seed : `expected:${seed}`, routeBankKeyForSrc(destSrc))
  const routeBanks = ph.bankKeys.map((k) => routeBankSrc(k)).filter((x): x is string => !!x)
  const src = routeBanks[0]
  if (!src) return { bankLogos: [destSrc], routePlus: 0, routeBanks: [], routeFaint: false }
  if (routeBanks.length >= 2) {
    return { bankLogos: [destSrc], routePlus: Math.min(9, routeBanks.length), routeBanks, routeFaint: !paid }
  }
  return { bankLogos: [src, destSrc], routePlus: 0, routeBanks, routeFaint: !paid }
}
