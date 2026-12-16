/**
 * The tiles on a routing-card row, closed and open (boards 95.19 / 95.21).
 *
 * One list serves both states so an opening row can animate: every tile is always
 * there, and each says in which state it shows.
 *  - Closed: exactly two tiles: the single bank before the payout bank, or a dark "+N"
 *    when more than one bank was involved; then the payout bank.
 *  - Open: the whole path: pay-in bank (Moza), each bank in between, the payout bank.
 *    At most 5 tiles: with more than 3 banks in between: Moza, the first two banks, a
 *    "+N" for the rest, the payout bank.
 */
export type RouteTile =
  | { key: string; kind: 'bank'; src: string; closed: boolean; open: boolean }
  | { key: string; kind: 'more'; n: number; closed: boolean; open: boolean }

export const MAX_OPEN_TILES = 5

export function routeTiles(args: {
  /** Pay-in bank logo (Moza). */
  payInSrc: string
  /** Every bank between pay-in and payout bank, in order. */
  banks: string[]
  /** Payout bank logo. */
  destSrc: string
}): RouteTile[] {
  const { payInSrc, banks, destSrc } = args
  const n = banks.length
  const tiles: RouteTile[] = []
  // Closed-only "+N": the number of banks involved (never more than +9).
  if (n >= 2) tiles.push({ key: 'closed-more', kind: 'more', n: Math.min(9, n), closed: true, open: false })
  tiles.push({ key: 'payin', kind: 'bank', src: payInSrc, closed: false, open: true })
  const shown = n <= MAX_OPEN_TILES - 2 ? n : MAX_OPEN_TILES - 3
  banks.forEach((src, i) => {
    tiles.push({ key: `bank-${i}`, kind: 'bank', src, closed: n === 1, open: i < shown })
  })
  if (n > shown) {
    tiles.push({ key: 'open-more', kind: 'more', n: n - shown, closed: false, open: true })
  }
  tiles.push({ key: 'dest', kind: 'bank', src: destSrc, closed: true, open: true })
  return tiles
}
