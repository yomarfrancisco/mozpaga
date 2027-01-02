import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { FakeValrExchange } from './valrFake'
import { matchUsdcDeposit, matchZarTransfer } from './valrMatch'
import { approveValrTrade, MemoryValrStore, quoteValrTrade } from './valrTrade'
import { buyAmountFromZar, executeAutoLeg } from './valrAuto'
import { signValrRequest } from './valrSign'

describe('VALR signing', () => {
  it('signs timestamp, method, path and body without putting the secret on the request', () => {
    const signature = signValrRequest({
      apiSecret: 'secret',
      timestampMs: 1,
      method: 'GET',
      path: '/v1/account/balances',
    })
    assert.equal(signature.length, 128)
    assert.equal(signature.includes('secret'), false)
  })
})

describe('VALR trade approval', () => {
  it('shows amount, expected rate, fee and worst rate, then places once', async () => {
    const exchange = new FakeValrExchange()
    const store = new MemoryValrStore()
    const quote = await quoteValrTrade({
      exchange,
      store,
      cycleDay: '2027-01-02',
      leg: 'sell',
      amountUsdc: 10,
      worstRate: 18,
    })
    assert.equal(quote.amountUsdc, 10)
    assert.equal(quote.expectedRate, 18.02)
    assert.ok(quote.expectedFeeZar > 0)
    assert.equal(quote.worstRate, 18)
    const first = await approveValrTrade({ exchange, store, quoteId: quote.quoteId, ok: true })
    const second = await approveValrTrade({ exchange, store, quoteId: quote.quoteId, ok: true })
    assert.equal(exchange.placeCount, 1)
    assert.equal(first.orderId, second.orderId)
    assert.equal(first.filledUsdc, 10)
  })

  it('does not place when the quote is not approved', async () => {
    const exchange = new FakeValrExchange()
    const store = new MemoryValrStore()
    const quote = await quoteValrTrade({
      exchange,
      store,
      cycleDay: '2027-01-02',
      leg: 'sell',
      amountUsdc: 10,
      worstRate: 18,
    })
    await assert.rejects(() => approveValrTrade({ exchange, store, quoteId: quote.quoteId, ok: false }))
    assert.equal(exchange.placeCount, 0)
  })

  it('refuses a trade over the cap or when trading is switched off', async () => {
    const exchange = new FakeValrExchange()
    const store = new MemoryValrStore()
    await assert.rejects(() =>
      quoteValrTrade({
        exchange,
        store,
        cycleDay: '2027-01-02',
        leg: 'sell',
        amountUsdc: 40_000,
        worstRate: 18,
      })
    )
    store.config.tradingEnabled = false
    const quote = await quoteValrTrade({
      exchange,
      store,
      cycleDay: '2027-01-02',
      leg: 'sell',
      amountUsdc: 10,
      worstRate: 18,
    })
    await assert.rejects(() => approveValrTrade({ exchange, store, quoteId: quote.quoteId, ok: true }))
    assert.equal(exchange.placeCount, 0)
  })
})

describe('VALR transfer matching', () => {
  it('keeps the match open when the Solana transaction or VALR deposit is missing', () => {
    const missingChain = matchUsdcDeposit({
      deposits: [],
      chain: null,
      expectedAmountUsdc: 10,
      depositAddress: 'ValrDeposit',
    })
    assert.equal(missingChain.matched, false)
    const matched = matchUsdcDeposit({
      deposits: [
        {
          currencyCode: 'USDC',
          receiveAddress: 'ValrDeposit',
          transactionHash: 'sig-1',
          amount: '10',
          createdAt: '2027-01-02T00:00:00Z',
          confirmed: true,
        },
      ],
      chain: {
        signature: 'sig-1',
        sourceOwner: 'SenderWallet111111111111111111111111111111',
        destinationOwner: 'ValrDeposit',
        amountUsdc: 10,
        confirmed: true,
      },
      expectedAmountUsdc: 10,
      depositAddress: 'ValrDeposit',
    })
    assert.equal(matched.matched, true)
    const selfTransfer = matchUsdcDeposit({
      deposits: [
        {
          currencyCode: 'USDC',
          receiveAddress: '3aYX1JfgWRX7U5Q8Wy7Sw6FfM3k9fDHq4QPuZJXY6zZM',
          transactionHash: 'sig-2',
          amount: '10',
          createdAt: '2027-01-02T00:00:00Z',
          confirmed: true,
        },
      ],
      chain: {
        signature: 'sig-2',
        sourceOwner: '3aYX1JfgWRX7U5Q8Wy7Sw6FfM3k9fDHq4QPuZJXY6zZM',
        destinationOwner: '3aYX1JfgWRX7U5Q8Wy7Sw6FfM3k9fDHq4QPuZJXY6zZM',
        amountUsdc: 10,
        confirmed: true,
      },
      expectedAmountUsdc: 10,
      depositAddress: '3aYX1JfgWRX7U5Q8Wy7Sw6FfM3k9fDHq4QPuZJXY6zZM',
    })
    assert.equal(selfTransfer.matched, false)
  })

  it('keeps a rand transfer open without a bank confirmation', () => {
    const missing = matchZarTransfer({
      ledger: [],
      bankConfirmation: '',
      amountZar: 180,
      direction: 'withdrawal',
    })
    assert.equal(missing.matched, false)
    const matched = matchZarTransfer({
      ledger: [
        {
          id: 'zar-1',
          transactionType: { type: 'FIAT_WITHDRAWAL' },
          debitValue: '180',
        },
      ],
      bankConfirmation: 'BANK-1',
      amountZar: 180,
      direction: 'withdrawal',
    })
    assert.equal(matched.matched, true)
  })
})

describe('VALR automatic cycle', () => {
  it('sells once and can buy back without a second order', async () => {
    const exchange = new FakeValrExchange()
    const store = new MemoryValrStore()
    const sell = await executeAutoLeg({
      exchange,
      store,
      cycleDay: '2027-01-02',
      leg: 'sell',
      amountUsdc: 10,
    })
    const again = await executeAutoLeg({
      exchange,
      store,
      cycleDay: '2027-01-02',
      leg: 'sell',
      amountUsdc: 10,
    })
    assert.equal(exchange.placeCount, 1)
    assert.equal(sell.orderId, again.orderId)
    const buy = await executeAutoLeg({
      exchange,
      store,
      cycleDay: '2027-01-02',
      leg: 'buy',
      amountUsdc: buyAmountFromZar(180, 18.03),
    })
    assert.equal(exchange.placeCount, 2)
    assert.ok(buy.filledUsdc > 0)
  })
})

