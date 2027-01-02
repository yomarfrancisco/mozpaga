/**
 * Quote a USDCZAR trade, wait for an explicit OK, then place it once.
 * A retry looks up the customer order id and never places a second order.
 */
import * as crypto from 'crypto'
import { estimateFeeZar, notionalZar, takerFeePct, walkBook, worstRateHolds } from './valrBook'
import {
  VALR_MAX_DAY_ZAR,
  VALR_MAX_TRADE_ZAR,
  VALR_PAIR,
  VALR_QUOTE_TTL_MS,
  customerOrderIdFor,
  roundRate,
  roundUsdc,
  roundZar,
  type ValrExchange,
  type ValrFillEvidence,
  type ValrLeg,
  type ValrQuote,
  type ValrSide,
} from './valrTypes'

export type ValrConfig = {
  tradingEnabled: boolean
  autoEnabled: boolean
  maxTradeZar: number
  maxDayZar: number
}

export type ValrStore = {
  getConfig(): Promise<ValrConfig>
  saveQuote(quote: ValrQuote): Promise<void>
  getQuote(quoteId: string): Promise<ValrQuote | null>
  getOrder(customerOrderId: string): Promise<ValrFillEvidence | null>
  saveOrder(fill: ValrFillEvidence & { cycleDay: string; leg: ValrLeg; notionalZar: number }): Promise<void>
  dayNotionalZar(sastDay: string): Promise<number>
  addDayNotional(sastDay: string, amountZar: number): Promise<void>
}

export class MemoryValrStore implements ValrStore {
  config: ValrConfig = {
    tradingEnabled: true,
    autoEnabled: true,
    maxTradeZar: VALR_MAX_TRADE_ZAR,
    maxDayZar: VALR_MAX_DAY_ZAR,
  }
  quotes = new Map<string, ValrQuote>()
  orders = new Map<string, ValrFillEvidence & { cycleDay: string; leg: ValrLeg; notionalZar: number }>()
  days = new Map<string, number>()

  getConfig = async () => this.config
  saveQuote = async (quote: ValrQuote) => {
    this.quotes.set(quote.quoteId, quote)
  }
  getQuote = async (quoteId: string) => this.quotes.get(quoteId) || null
  getOrder = async (customerOrderId: string) => this.orders.get(customerOrderId) || null
  saveOrder = async (fill: ValrFillEvidence & { cycleDay: string; leg: ValrLeg; notionalZar: number }) => {
    this.orders.set(fill.customerOrderId, fill)
  }
  dayNotionalZar = async (sastDay: string) => this.days.get(sastDay) || 0
  addDayNotional = async (sastDay: string, amountZar: number) => {
    this.days.set(sastDay, roundZar((this.days.get(sastDay) || 0) + amountZar))
  }
}

function sideFor(leg: ValrLeg): ValrSide {
  return leg === 'sell' ? 'SELL' : 'BUY'
}

export async function quoteValrTrade(params: {
  exchange: ValrExchange
  store: ValrStore
  cycleDay: string
  leg: ValrLeg
  amountUsdc: number
  worstRate: number
  nowMs?: number
}): Promise<ValrQuote> {
  const nowMs = params.nowMs ?? Date.now()
  const config = await params.store.getConfig()
  const amountUsdc = roundUsdc(params.amountUsdc)
  if (!(amountUsdc >= 0.5)) throw new Error('USDCZAR minimum is 0.5 USDC')
  const side = sideFor(params.leg)
  const book = await params.exchange.getOrderBook()
  const walked = walkBook({ book, side, amountUsdc })
  const fees = await params.exchange.getTradeFees()
  const expectedFeeZar = estimateFeeZar({
    amountUsdc,
    expectedRate: walked.expectedRate,
    takerPct: takerFeePct(fees),
  })
  const worstRate = roundRate(params.worstRate)
  if (!worstRateHolds(side, walked.expectedRate, worstRate)) {
    throw new Error('worst rate is outside the expected rate')
  }
  const capRate = side === 'SELL' ? walked.expectedRate : worstRate
  const notional = notionalZar(amountUsdc, capRate)
  if (notional > config.maxTradeZar + 0.001) {
    throw new Error('trade exceeds the per-trade cap')
  }
  const used = await params.store.dayNotionalZar(params.cycleDay)
  if (used + notional > config.maxDayZar + 0.001) {
    throw new Error('trade exceeds the per-day cap')
  }
  const quote: ValrQuote = {
    quoteId: crypto.randomUUID(),
    cycleDay: params.cycleDay,
    leg: params.leg,
    side,
    amountUsdc,
    expectedRate: walked.expectedRate,
    expectedFeeZar,
    worstRate,
    notionalZar: notional,
    expiresAtMs: nowMs + VALR_QUOTE_TTL_MS,
    createdAtMs: nowMs,
  }
  await params.store.saveQuote(quote)
  return quote
}

async function waitForOrder(exchange: ValrExchange, customerOrderId: string) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const found = await exchange.findOrder(customerOrderId)
    if (found && Number(found.totalExecutedQuantity || 0) > 0) return found
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  return exchange.findOrder(customerOrderId)
}

function fillFromSummary(
  customerOrderId: string,
  summary: {
    orderId: string
    averagePrice?: string
    total?: string
    totalExecutedQuantity?: string
    totalFee?: string
    feeCurrency?: string
  },
  nowMs: number
): ValrFillEvidence {
  const filledUsdc = Number(summary.totalExecutedQuantity || 0)
  const zarTotal = Number(summary.total || 0)
  const rate = Number(summary.averagePrice || 0)
  if (!(filledUsdc > 0) || !(zarTotal > 0) || !(rate > 0)) {
    throw new Error('VALR order is not filled')
  }
  return {
    orderId: summary.orderId,
    customerOrderId,
    filledUsdc: roundUsdc(filledUsdc),
    zarTotal: roundZar(zarTotal),
    rate: roundRate(rate),
    fee: Number(summary.totalFee || 0),
    feeCurrency: String(summary.feeCurrency || 'ZAR'),
    filledAtMs: nowMs,
  }
}

export async function approveValrTrade(params: {
  exchange: ValrExchange
  store: ValrStore
  quoteId: string
  ok: boolean
  nowMs?: number
}): Promise<ValrFillEvidence> {
  if (params.ok !== true) throw new Error('trade was not approved')
  const nowMs = params.nowMs ?? Date.now()
  const quote = await params.store.getQuote(params.quoteId)
  if (!quote) throw new Error('quote not found')
  const customerOrderId = customerOrderIdFor(quote.cycleDay, quote.leg)
  const existing = await params.store.getOrder(customerOrderId)
  if (existing) return existing
  const already = await params.exchange.findOrder(customerOrderId)
  if (already && Number(already.totalExecutedQuantity || 0) > 0) {
    const fill = fillFromSummary(customerOrderId, already, nowMs)
    await params.store.saveOrder({
      ...fill,
      cycleDay: quote.cycleDay,
      leg: quote.leg,
      notionalZar: quote.notionalZar,
    })
    return fill
  }
  if (already && String(already.orderStatusType || '').toLowerCase() === 'failed') {
    // A failed zero-fill can be retried. VALR uniqueness applies to open orders.
  } else if (already) {
    throw new Error('VALR order is not filled')
  }
  if (nowMs > quote.expiresAtMs) throw new Error('quote expired')
  const config = await params.store.getConfig()
  if (!config.tradingEnabled) throw new Error('VALR trading is switched off')
  await params.exchange.placeLimit({
    side: quote.side,
    quantity: quote.amountUsdc.toFixed(4),
    price: quote.worstRate.toFixed(4),
    pair: VALR_PAIR,
    timeInForce: 'FOK',
    customerOrderId,
  })
  const placed = await waitForOrder(params.exchange, customerOrderId)
  if (!placed) throw new Error('VALR order was not found after placement')
  const fill = fillFromSummary(customerOrderId, placed, nowMs)
  await params.store.saveOrder({
    ...fill,
    cycleDay: quote.cycleDay,
    leg: quote.leg,
    notionalZar: quote.notionalZar,
  })
  await params.store.addDayNotional(quote.cycleDay, quote.notionalZar)
  return fill
}

export function saleEvidenceFromFill(fill: ValrFillEvidence) {
  const feeZar = fill.feeCurrency === 'ZAR' ? fill.fee : 0
  return {
    atMs: fill.filledAtMs,
    usdcSold: fill.filledUsdc,
    zarReceived: roundZar(fill.zarTotal - feeZar),
    rate: fill.rate,
    costZar: feeZar,
    confirmation: fill.orderId,
    orderId: fill.orderId,
    fee: fill.fee,
    feeCurrency: fill.feeCurrency,
  }
}

export function returnEvidenceFromFill(fill: ValrFillEvidence, bankConfirmation: string) {
  const feeZar = fill.feeCurrency === 'ZAR' ? fill.fee : 0
  const feeUsdc = fill.feeCurrency === 'USDC' ? fill.fee : 0
  return {
    atMs: fill.filledAtMs,
    bankConfirmation,
    usdcReturned: roundUsdc(fill.filledUsdc - feeUsdc),
    usdcSignature: fill.orderId,
    orderId: fill.orderId,
    rate: fill.rate,
    fee: fill.fee,
    feeCurrency: fill.feeCurrency,
    costZar: feeZar,
  }
}
