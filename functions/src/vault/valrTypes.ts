/** Shared VALR types for the live client, the fake exchange, and cycle evidence. */

export const VALR_PAIR = 'USDCZAR'
export const VALR_USDC_DEPOSIT_ADDRESS = '3aYX1JfgWRX7U5Q8Wy7Sw6FfM3k9fDHq4QPuZJXY6zZM'
export const VALR_MAX_TRADE_ZAR = 500_000
export const VALR_MAX_DAY_ZAR = 1_000_000
export const VALR_QUOTE_TTL_MS = 120_000
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export type ValrSide = 'BUY' | 'SELL'
export type ValrLeg = 'sell' | 'buy'

export type ValrBalance = {
  currency: string
  available: string
  reserved: string
  total: string
}

export type ValrBookLevel = {
  price: string
  quantity: string
}

export type ValrOrderBook = {
  Asks: ValrBookLevel[]
  Bids: ValrBookLevel[]
}

export type ValrFeeRates = {
  currencyPair: string
  makerPercentage?: string
  takerPercentage?: string
}

export type ValrKeyInfo = {
  label?: string
  permissions?: string[]
  isSubAccount?: boolean
}

export type ValrPlaceLimit = {
  side: ValrSide
  quantity: string
  price: string
  pair: string
  timeInForce: 'FOK'
  customerOrderId: string
}

export type ValrOrderSummary = {
  orderId: string
  customerOrderId?: string
  orderStatusType: string
  averagePrice?: string
  total?: string
  totalExecutedQuantity?: string
  totalFee?: string
  feeCurrency?: string
  orderSide?: string
}

export type ValrCryptoDeposit = {
  currencyCode: string
  receiveAddress: string
  transactionHash: string
  amount: string
  createdAt: string
  confirmed: boolean
  networkType?: string
}

export type ValrCryptoWithdrawal = {
  currency?: string
  address: string
  amount: string
  transactionHash?: string
  status?: string
  uniqueId?: string
}

export type ValrLedgerTx = {
  id: string
  transactionType?: { type?: string; description?: string }
  debitCurrency?: string
  debitValue?: string
  creditCurrency?: string
  creditValue?: string
  feeCurrency?: string
  feeValue?: string
  eventAt?: string
  additionalInfo?: Record<string, unknown>
}

export type ValrDepositAddress = {
  currency: string
  address: string
  networkType?: string
}

export type ValrExchange = {
  getBalances(): Promise<ValrBalance[]>
  getKeyInfo(): Promise<ValrKeyInfo>
  getOrderBook(): Promise<ValrOrderBook>
  getTradeFees(): Promise<ValrFeeRates[]>
  getUsdcDepositAddress(): Promise<ValrDepositAddress>
  listUsdcDeposits(): Promise<ValrCryptoDeposit[]>
  listUsdcWithdrawals(): Promise<ValrCryptoWithdrawal[]>
  listZarTransfers(): Promise<ValrLedgerTx[]>
  findOrder(customerOrderId: string): Promise<ValrOrderSummary | null>
  placeLimit(order: ValrPlaceLimit): Promise<{ id: string }>
  withdrawUsdc(params: { amount: string; address: string }): Promise<{ id: string }>
}

export type ValrQuote = {
  quoteId: string
  cycleDay: string
  leg: ValrLeg
  side: ValrSide
  amountUsdc: number
  expectedRate: number
  expectedFeeZar: number
  worstRate: number
  notionalZar: number
  expiresAtMs: number
  createdAtMs: number
}

export type ValrFillEvidence = {
  orderId: string
  customerOrderId: string
  filledUsdc: number
  zarTotal: number
  rate: number
  fee: number
  feeCurrency: string
  filledAtMs: number
}

export function customerOrderIdFor(cycleDay: string, leg: ValrLeg): string {
  return `paga-${cycleDay}-${leg}`
}

export function roundZar(n: number): number {
  return Math.round(n * 100) / 100
}

export function roundUsdc(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

export function roundRate(n: number): number {
  return Math.round(n * 10_000) / 10_000
}
