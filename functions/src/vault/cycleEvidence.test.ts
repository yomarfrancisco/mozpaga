import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  marginFromEvidence,
  missingEvidenceRows,
  type CycleEvidence,
} from './cycleEvidence'

const complete: CycleEvidence = {
  commit: { atMs: 1, committedUsdc: 100, shortfallZar: 1800 },
  sale: {
    atMs: 2,
    usdcSold: 100,
    zarReceived: 1800,
    rate: 18,
    costZar: 4,
    confirmation: 'SALE-1',
  },
  payment: {
    atMs: 3,
    txId: 'tx-1',
    bankConfirmation: 'BANK-1',
    amountZar: 1800,
  },
  return: {
    atMs: 4,
    bankConfirmation: 'BANK-2',
    usdcReturned: 101.5,
    usdcSignature: '5'.repeat(64),
  },
  rates: {
    sellMznPerZar: 3.9,
    costMznPerZar: 3.8,
    usdMzn: 70.2,
    usdcZarRate: 18,
    usdcCostZar: 4,
  },
}

describe('cycle evidence rows', () => {
  it('keeps a filled cycle open when any required row is missing', () => {
    assert.deepEqual(missingEvidenceRows(null, 100), [
      'commit',
      'sale',
      'payment',
      'return',
      'rates',
    ])
    assert.deepEqual(missingEvidenceRows({ ...complete, payment: null }, 100), ['payment'])
    assert.deepEqual(missingEvidenceRows(complete, 100), [])
    assert.deepEqual(
      missingEvidenceRows(
        {
          ...complete,
          return: {
            atMs: 4,
            bankConfirmation: 'BANK-2',
            usdcReturned: 101.5,
            orderId: 'valr-buy-1',
          },
        },
        100
      ),
      []
    )
    assert.deepEqual(missingEvidenceRows(null, 0), [])
  })

  it('books margin from the USDC that left and came back', () => {
    const booked = marginFromEvidence(complete)
    assert.ok(booked)
    assert.equal(booked!.marginVaultUsdc, 1.5)
    assert.equal(booked!.realisedLoss, false)
  })

  it('keeps a realised loss instead of replacing it with zero', () => {
    const booked = marginFromEvidence({
      ...complete,
      return: { ...complete.return, usdcReturned: 98 },
    })
    assert.ok(booked)
    assert.equal(booked!.marginVaultUsdc, -2)
    assert.equal(booked!.realisedLoss, true)
  })
})
