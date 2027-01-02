/** Walk the VALR book for an expected fill. Quotes never become margin. */
import {
  VALR_PAIR,
  roundRate,
  roundUsdc,
  roundZar,
  type ValrFeeRates,
  type ValrOrderBook,
  type ValrSide,
} from './valrTypes'

export function walkBook(params: {
  book: ValrOrderBook
  side: ValrSide
  amountUsdc: number
}): { expectedRate: number; filledUsdc: number } {
  const levels = params.side === 'SELL' ? params.book.Bids || [] : params.book.Asks || []
  let remaining = params.amountUsdc
  let zar = 0
  let filled = 0
  for (const level of levels) {
    if (!(remaining > 0)) break
    const qty = Number(level.quantity)
    const price = Number(level.price)
    if (!(qty > 0) || !(price > 0)) continue
    const take = Math.min(remaining, qty)
    zar += take * price
    filled += take
    remaining -= take
  }
  if (!(filled > 0) || remaining > 1e-8) {
    throw new Error('USDCZAR book cannot fill this amount')
  }
  return { expectedRate: roundRate(zar / filled), filledUsdc: roundUsdc(filled) }
}

export function takerFeePct(fees: ValrFeeRates[]): number {
  const row = fees.find((item) => item.currencyPair === VALR_PAIR)
  const pct = Number(row?.takerPercentage)
  if (!Number.isFinite(pct) || pct < 0) {
    throw new Error('VALR taker fee for USDCZAR is missing')
  }
  return pct
}

export function estimateFeeZar(params: {
  amountUsdc: number
  expectedRate: number
  takerPct: number
}): number {
  return roundZar(params.amountUsdc * params.expectedRate * (params.takerPct / 100))
}

export function notionalZar(amountUsdc: number, rate: number): number {
  return roundZar(amountUsdc * rate)
}

export function worstRateHolds(side: ValrSide, expectedRate: number, worstRate: number): boolean {
  if (!(worstRate > 0) || !(expectedRate > 0)) return false
  return side === 'SELL' ? worstRate <= expectedRate : worstRate >= expectedRate
}
