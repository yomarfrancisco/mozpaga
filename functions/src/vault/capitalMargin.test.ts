import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  marginUsdcFromSpreadMzn,
  pickSettleMarginUsdc,
  signedMarginUsdcFromSpreadMzn,
  signedSpreadMznFromReserveTx,
  spreadMznFromReserveTx,
  sumCorridorMarginUsdc,
} from './capitalMargin'

describe('capitalMargin', () => {
  it('computes MZN spread from ZAR × (sell − cost)', () => {
    // 1000 ZAR × (4.4 − 4.0) = 400 MZN
    assert.equal(
      spreadMznFromReserveTx({
        amountZar: 1000,
        sellRateMZNperZAR: 4.4,
        costRateMZNperZAR: 4.0,
      }),
      400
    )
  })

  it('keeps a sell below cost as a signed realised loss', () => {
    assert.equal(
      signedSpreadMznFromReserveTx({
        amountZar: 1000,
        sellRateMZNperZAR: 3.6,
        costRateMZNperZAR: 4.0,
      }),
      -400
    )
    assert.equal(signedMarginUsdcFromSpreadMzn(-400, 64), -6.25)
    assert.equal(
      spreadMznFromReserveTx({
        amountZar: 1000,
        sellRateMZNperZAR: 3.6,
        costRateMZNperZAR: 4.0,
      }),
      0
    )
  })

  it('converts spread MZN to USDC via usdMzn', () => {
    // 640 MZN / 64 MZN per USD = 10 USDC
    assert.equal(marginUsdcFromSpreadMzn(640, 64), 10)
  })

  it('sums corridor margin across txs', () => {
    const r = sumCorridorMarginUsdc({
      usdMzn: 64,
      txs: [
        { amountZar: 1000, sellRateMZNperZAR: 4.4, costRateMZNperZAR: 4.0 },
        { amountZar: 500, sellRateMZNperZAR: 4.4, costRateMZNperZAR: 4.0 },
      ],
    })
    assert.equal(r.spreadMzn, 600)
    assert.equal(r.marginUsdc, 9.375)
    assert.equal(r.txCount, 2)
  })

  it('uses booked corridor margin, including zero, and never a filled×return floor', () => {
    assert.deepEqual(
      pickSettleMarginUsdc({
        corridorMarginUsdc: 12,
        evidenceComplete: true,
      }),
      { marginUsdc: 12, source: 'corridor_spread' }
    )
    assert.deepEqual(
      pickSettleMarginUsdc({
        corridorMarginUsdc: 0,
        evidenceComplete: true,
      }),
      { marginUsdc: 0, source: 'corridor_spread' }
    )
    assert.deepEqual(
      pickSettleMarginUsdc({
        corridorMarginUsdc: 0,
        evidenceComplete: false,
      }),
      { marginUsdc: 0, source: 'pending' }
    )
  })
})
