/**
 * Phase D — corridor margin for vault cycles (MZN spread → USDC).
 * Spread on a reserve_instant conversion: amountZar × (sell − cost) in MZN.
 */

export type ReserveInstantLike = {
  amountZar?: number
  sellRateMZNperZAR?: number
  costRateMZNperZAR?: number
  buyRateMZNperZAR?: number
  floatSource?: string | null
  deskFundedZar?: number | null
  vaultFundedZar?: number | null
  vaultCycleDay?: string | null
}

export function spreadMznFromReserveTx(tx: ReserveInstantLike): number {
  const zar = Math.max(0, Number(tx.amountZar) || 0)
  const sell = Number(tx.sellRateMZNperZAR) || 0
  const cost =
    Number(tx.costRateMZNperZAR) || Number(tx.buyRateMZNperZAR) || 0
  if (!(zar > 0) || !(sell > 0) || !(cost > 0) || sell < cost) return 0
  return Math.round(zar * (sell - cost) * 100) / 100
}

/** Signed MZN spread. A sell below cost is a realised loss, not zero. */
export function signedSpreadMznFromReserveTx(tx: ReserveInstantLike): number {
  const zar = Math.max(0, Number(tx.amountZar) || 0)
  const sell = Number(tx.sellRateMZNperZAR) || 0
  const cost =
    Number(tx.costRateMZNperZAR) || Number(tx.buyRateMZNperZAR) || 0
  if (!(zar > 0) || !(sell > 0) || !(cost > 0)) return 0
  return Math.round(zar * (sell - cost) * 100) / 100
}

export function marginUsdcFromSpreadMzn(spreadMzn: number, usdMzn: number): number {
  const mzn = Math.max(0, Number(spreadMzn) || 0)
  const fx = Number(usdMzn) || 0
  if (!(mzn > 0) || !(fx > 0)) return 0
  return Math.round((mzn / fx) * 1e6) / 1e6
}

export function signedMarginUsdcFromSpreadMzn(spreadMzn: number, usdMzn: number): number {
  const mzn = Number(spreadMzn)
  const fx = Number(usdMzn) || 0
  if (!Number.isFinite(mzn) || !(fx > 0) || mzn === 0) return 0
  return Math.round((mzn / fx) * 1e6) / 1e6
}

export function sumCorridorMarginUsdc(params: {
  txs: ReserveInstantLike[]
  usdMzn: number
}): { spreadMzn: number; marginUsdc: number; txCount: number } {
  let spreadMzn = 0
  let txCount = 0
  for (const tx of params.txs) {
    const s = spreadMznFromReserveTx(tx)
    if (s > 0) {
      spreadMzn += s
      txCount += 1
    }
  }
  spreadMzn = Math.round(spreadMzn * 100) / 100
  return {
    spreadMzn,
    marginUsdc: marginUsdcFromSpreadMzn(spreadMzn, params.usdMzn),
    txCount,
  }
}

/**
 * Realised corridor margin only. Zero is a valid booked result.
 * Missing evidence is not replaced with filled × return %.
 */
export function pickSettleMarginUsdc(params: {
  corridorMarginUsdc: number | null | undefined
  evidenceComplete: boolean
}): { marginUsdc: number; source: 'corridor_spread' | 'pending' } {
  if (!params.evidenceComplete) {
    return { marginUsdc: 0, source: 'pending' }
  }
  const corridor = Number(params.corridorMarginUsdc)
  if (Number.isFinite(corridor) && corridor >= 0) {
    return { marginUsdc: Math.round(corridor * 1e6) / 1e6, source: 'corridor_spread' }
  }
  return { marginUsdc: 0, source: 'pending' }
}
