import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assetTotals,
  conservedAgainst,
  emptyBooks,
  freeFloat,
  freeFloatFor,
  type LedgerBooks,
} from './ledgers'

const due = Date.parse('2026-12-26T16:00:00+02:00')

function books(partial: Partial<LedgerBooks>): LedgerBooks {
  return {
    assets: partial.assets || [],
    obligations: partial.obligations || [],
    restrictions: partial.restrictions || [],
  }
}

describe('three ledgers', () => {
  it('does not treat operator prefund as free float', () => {
    const state = books({
      assets: [{ id: 'a1', accountId: 'mzn-1', currency: 'MZN', amount: 1000, stage: 'liquid' }],
      obligations: [{
        id: 'o1',
        accountId: 'mzn-1',
        currency: 'MZN',
        amount: 1000,
        dueAtMs: due,
        kind: 'operator_prefund',
      }],
    })
    assert.equal(freeFloatFor(state, 'mzn-1', 'MZN'), 0)
  })

  it('keeps in-flight, unconfirmed and promised vault money out of free float', () => {
    const state = books({
      assets: [
        { id: 'liquid', accountId: 'zar-1', currency: 'ZAR', amount: 50, stage: 'liquid' },
        { id: 'flight', accountId: 'zar-1', currency: 'ZAR', amount: 40, stage: 'in_flight' },
        { id: 'pending', accountId: 'zar-1', currency: 'ZAR', amount: 25, stage: 'unconfirmed' },
        { id: 'vault', accountId: 'usdc-1', currency: 'USDC', amount: 80, stage: 'liquid' },
      ],
      obligations: [{
        id: 'owed',
        accountId: 'zar-1',
        currency: 'ZAR',
        amount: 40,
        dueAtMs: due,
        kind: 'beneficiary',
        coveredByAssetId: 'flight',
      }],
      restrictions: [{
        id: 'promised',
        accountId: 'usdc-1',
        currency: 'USDC',
        amount: 80,
        kind: 'vault_promised',
      }],
    })
    assert.equal(freeFloatFor(state, 'zar-1', 'ZAR'), 50)
    assert.equal(freeFloatFor(state, 'usdc-1', 'USDC'), 0)
  })

  it('does not subtract an in-flight obligation from liquid cash a second time', () => {
    const state = books({
      assets: [
        { id: 'liquid', accountId: 'zar-1', currency: 'ZAR', amount: 70, stage: 'liquid' },
        { id: 'flight', accountId: 'zar-1', currency: 'ZAR', amount: 30, stage: 'in_flight' },
      ],
      obligations: [{
        id: 'owed',
        accountId: 'zar-1',
        currency: 'ZAR',
        amount: 30,
        dueAtMs: due,
        kind: 'beneficiary',
        coveredByAssetId: 'flight',
      }],
    })
    assert.equal(freeFloatFor(state, 'zar-1', 'ZAR'), 70)
  })

  it('keeps currencies apart and counts each asset once', () => {
    const state = books({
      assets: [
        { id: 'mzn', accountId: 'desk', currency: 'MZN', amount: 400, stage: 'liquid' },
        { id: 'zar', accountId: 'desk', currency: 'ZAR', amount: 90, stage: 'liquid' },
        { id: 'usd', accountId: 'desk', currency: 'USD', amount: 12, stage: 'liquid' },
        { id: 'usdc', accountId: 'vault', currency: 'USDC', amount: 15, stage: 'liquid' },
      ],
      restrictions: [{ id: 'hold', accountId: 'desk', currency: 'ZAR', amount: 20, kind: 'reserve' }],
    })
    const rows = freeFloat(state)
    assert.equal(rows.find((row) => row.currency === 'MZN')?.free, 400)
    assert.equal(rows.find((row) => row.currency === 'ZAR')?.free, 70)
    assert.equal(rows.find((row) => row.currency === 'USD')?.free, 12)
    assert.equal(rows.find((row) => row.currency === 'USDC')?.free, 15)
    assert.deepEqual(assetTotals(state), { MZN: 400, ZAR: 90, USD: 12, USDC: 15 })
  })

  it('rejects the same ledger id on two rows', () => {
    const state = books({
      assets: [{ id: 'same', accountId: 'desk', currency: 'ZAR', amount: 10, stage: 'liquid' }],
      restrictions: [{ id: 'same', accountId: 'desk', currency: 'ZAR', amount: 1, kind: 'hold' }],
    })
    assert.throws(() => freeFloat(state), /used twice/)
  })

  it('conserves each currency when liquid money moves in flight', () => {
    const before = books({
      assets: [{ id: 'cash', accountId: 'zar-1', currency: 'ZAR', amount: 100, stage: 'liquid' }],
      obligations: [{
        id: 'pay',
        accountId: 'zar-1',
        currency: 'ZAR',
        amount: 40,
        dueAtMs: due,
        kind: 'beneficiary',
      }],
    })
    const after = books({
      assets: [
        { id: 'cash', accountId: 'zar-1', currency: 'ZAR', amount: 60, stage: 'liquid' },
        { id: 'sent', accountId: 'zar-1', currency: 'ZAR', amount: 40, stage: 'in_flight' },
      ],
      obligations: [{
        id: 'pay',
        accountId: 'zar-1',
        currency: 'ZAR',
        amount: 40,
        dueAtMs: due,
        kind: 'beneficiary',
        coveredByAssetId: 'sent',
      }],
    })
    conservedAgainst(before, after, [])
    assert.equal(freeFloatFor(before, 'zar-1', 'ZAR'), 60)
    assert.equal(freeFloatFor(after, 'zar-1', 'ZAR'), 60)
  })

  it('records a shortfall when owed money exceeds liquid cash', () => {
    const state = books({
      assets: [{ id: 'cash', accountId: 'zar-1', currency: 'ZAR', amount: 10, stage: 'liquid' }],
      obligations: [{
        id: 'pay',
        accountId: 'zar-1',
        currency: 'ZAR',
        amount: 25,
        dueAtMs: due,
        kind: 'refund',
      }],
    })
    const row = freeFloat(state)[0]
    assert.equal(row.free, 0)
    assert.equal(row.shortfall, 15)
  })

  it('starts empty', () => {
    assert.deepEqual(freeFloat(emptyBooks()), [])
  })
})
