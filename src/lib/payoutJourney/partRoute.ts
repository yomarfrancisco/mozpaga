/**
 * The route tiles on a routing-card row (board 95.3, version B). Every row shows where
 * the money started and where it ends: the pay-in bank first, the payout bank last.
 *  - Paid part:   pay-in bank → the one bank in between, or a dark "+N" (2–9) → payout bank.
 *  - Unpaid part: pay-in bank ··· payout bank (dotted: start and end known, not yet travelled).
 * Only the middle is placeholder until real routes are recorded.
 */
import { placeholderRouteFor } from './placeholderRoute'
import { payInBankSrc, routeBankSrc } from './routeBanks'

export type PartRoute = {
  /** Logo sources in order: [start, middle, end] | [start, end]. */
  bankLogos: string[]
  /** More than one bank in between (2–9): a dark "+N" tile between start and end. */
  routePlus: number
  /** Not yet travelled: a short dotted line between start and end. */
  routeDotted: boolean
}

const NONE: PartRoute = { bankLogos: [], routePlus: 0, routeDotted: false }

export function partRoute(args: {
  paid: boolean
  /** Stable id of the part (the slot id; the paid post's id for older payments). */
  seed: string
  /** Bank key recorded by ops as the bank this part was sent from, if any. */
  sourceBank?: string | null
  /** Pay-in bank key from the pay-in record (absent on older records: Moza). */
  payInBank?: string | null
  /** Logo of the user's payout bank; without it there is no route to show. */
  destSrc: string | undefined
}): PartRoute {
  const { paid, seed, sourceBank, destSrc } = args
  if (!destSrc) return NONE
  const start = payInBankSrc(args.payInBank)
  if (!paid) return { bankLogos: [start, destSrc], routePlus: 0, routeDotted: true }
  // Recorded: the bank ops sent it from is the bank in between; nothing else is invented.
  const recorded = routeBankSrc(sourceBank)
  if (recorded) return { bankLogos: [start, recorded, destSrc], routePlus: 0, routeDotted: false }
  const ph = placeholderRouteFor(seed)
  const between = Math.max(1, Math.min(9, ph.between))
  if (between >= 2) return { bankLogos: [start, destSrc], routePlus: between, routeDotted: false }
  const middle = routeBankSrc(ph.middleBank)
  return middle
    ? { bankLogos: [start, middle, destSrc], routePlus: 0, routeDotted: false }
    : { bankLogos: [start, destSrc], routePlus: 0, routeDotted: true }
}
