/**
 * Automatic VALR cycle:
 * treasury USDC -> VALR, sell for rand, buy USDC back, return USDC to the treasury.
 * Each leg uses a stable customer order id so a retry never trades twice.
 */
import { walkBook, worstRateHolds } from './valrBook'
import { approveValrTrade, quoteValrTrade, type ValrStore } from './valrTrade'
import {
  customerOrderIdFor,
  roundRate,
  roundUsdc,
  type ValrExchange,
  type ValrFillEvidence,
  type ValrLeg,
} from './valrTypes'

const AUTO_SLIPPAGE = 0.002

export function autoWorstRate(side: 'BUY' | 'SELL', expectedRate: number): number {
  const raw = side === 'SELL' ? expectedRate * (1 - AUTO_SLIPPAGE) : expectedRate * (1 + AUTO_SLIPPAGE)
  return roundRate(raw)
}

export async function executeAutoLeg(params: {
  exchange: ValrExchange
  store: ValrStore
  cycleDay: string
  leg: ValrLeg
  amountUsdc: number
}): Promise<ValrFillEvidence> {
  const existing = await params.store.getOrder(customerOrderIdFor(params.cycleDay, params.leg))
  if (existing) return existing
  const book = await params.exchange.getOrderBook()
  const side = params.leg === 'sell' ? 'SELL' : 'BUY'
  const walked = walkBook({ book, side, amountUsdc: params.amountUsdc })
  const worstRate = autoWorstRate(side, walked.expectedRate)
  if (!worstRateHolds(side, walked.expectedRate, worstRate)) {
    throw new Error('automatic worst rate is outside the book')
  }
  const quote = await quoteValrTrade({
    exchange: params.exchange,
    store: params.store,
    cycleDay: params.cycleDay,
    leg: params.leg,
    amountUsdc: params.amountUsdc,
    worstRate,
  })
  return approveValrTrade({
    exchange: params.exchange,
    store: params.store,
    quoteId: quote.quoteId,
    ok: true,
  })
}

export function buyAmountFromZar(zarAvailable: number, askRate: number): number {
  if (!(zarAvailable > 10) || !(askRate > 0)) return 0
  // Leave room for the taker fee and the limit-price reservation.
  return roundUsdc(Math.floor((zarAvailable / (askRate * 1.006)) * 10_000) / 10_000)
}
