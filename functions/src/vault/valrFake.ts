/** In-memory VALR used by tests. Never talks to the live exchange. */
import {
  VALR_PAIR,
  type ValrBalance,
  type ValrCryptoDeposit,
  type ValrCryptoWithdrawal,
  type ValrDepositAddress,
  type ValrExchange,
  type ValrFeeRates,
  type ValrKeyInfo,
  type ValrLedgerTx,
  type ValrOrderBook,
  type ValrOrderSummary,
  type ValrPlaceLimit,
} from './valrTypes'

export class FakeValrExchange implements ValrExchange {
  balances: ValrBalance[] = [
    { currency: 'USDC', available: '1000', reserved: '0', total: '1000' },
    { currency: 'ZAR', available: '0', reserved: '0', total: '0' },
  ]
  book: ValrOrderBook = {
    Bids: [{ price: '18.02', quantity: '50000' }],
    Asks: [{ price: '18.03', quantity: '50000' }],
  }
  fees: ValrFeeRates[] = [{ currencyPair: VALR_PAIR, makerPercentage: '0.08', takerPercentage: '0.10' }]
  keyInfo: ValrKeyInfo = { permissions: ['View access', 'Trade'], isSubAccount: false }
  depositAddress: ValrDepositAddress = {
    currency: 'USDC',
    address: 'ValrDeposit1111111111111111111111111111111',
    networkType: 'Solana',
  }
  deposits: ValrCryptoDeposit[] = []
  withdrawals: ValrCryptoWithdrawal[] = []
  zarTransfers: ValrLedgerTx[] = []
  orders = new Map<string, ValrOrderSummary>()
  placeCount = 0
  withdrawCount = 0
  failNextPlace = false

  getBalances = async () => this.balances
  getKeyInfo = async () => this.keyInfo
  getOrderBook = async () => this.book
  getTradeFees = async () => this.fees
  getUsdcDepositAddress = async () => this.depositAddress
  listUsdcDeposits = async () => this.deposits
  listUsdcWithdrawals = async () => this.withdrawals
  listZarTransfers = async () => this.zarTransfers
  findOrder = async (customerOrderId: string) => this.orders.get(customerOrderId) || null

  async placeLimit(order: ValrPlaceLimit): Promise<{ id: string }> {
    if (this.orders.has(order.customerOrderId)) {
      throw new Error('duplicate customerOrderId')
    }
    if (this.failNextPlace) {
      this.failNextPlace = false
      throw new Error('simulated VALR failure')
    }
    this.placeCount += 1
    const id = `order-${this.placeCount}`
    const qty = Number(order.quantity)
    const price = Number(order.price)
    const fee = Math.round(qty * price * 0.001 * 100) / 100
    this.orders.set(order.customerOrderId, {
      orderId: id,
      customerOrderId: order.customerOrderId,
      orderStatusType: 'Filled',
      averagePrice: order.price,
      total: String(Math.round(qty * price * 100) / 100),
      totalExecutedQuantity: order.quantity,
      totalFee: String(fee),
      feeCurrency: 'ZAR',
      orderSide: order.side.toLowerCase(),
    })
    return { id }
  }

  async withdrawUsdc(params: { amount: string; address: string }): Promise<{ id: string }> {
    this.withdrawCount += 1
    const id = `wd-${this.withdrawCount}`
    this.withdrawals.push({
      currency: 'USDC',
      address: params.address,
      amount: params.amount,
      status: 'Complete',
      uniqueId: id,
    })
    return { id }
  }
}
