import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatSnapshotTime, treasuryView } from './proofsTreasury'

describe('proofs treasury', () => {
  it('says no provider capital when nothing is owed', () => {
    assert.deepEqual(
      treasuryView({ heldOnSolana: 1.30184, outFundingPayments: 0, owedToProviders: 0 }),
      { kind: 'empty' },
    )
  })

  it('is covered when held plus out funding is at least what is owed', () => {
    const view = treasuryView({ heldOnSolana: 17000, outFundingPayments: 3000, owedToProviders: 20000 })
    assert.equal(view.kind, 'covered')
  })

  it('is short when held plus out funding is less than what is owed', () => {
    const view = treasuryView({ heldOnSolana: 1000, outFundingPayments: 500, owedToProviders: 2000 })
    assert.equal(view.kind, 'short')
  })

  it('shows no label when a figure cannot be read', () => {
    assert.deepEqual(
      treasuryView({ heldOnSolana: null, outFundingPayments: 0, owedToProviders: 0 }),
      { kind: 'error' },
    )
  })

  it('formats the daily snapshot in Johannesburg time', () => {
    assert.equal(formatSnapshotTime(1798875606731), '2 January 2027, 09:40')
  })
})
