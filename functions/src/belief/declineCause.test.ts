import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  causeClassFromBankReason,
  causeClassFromEvidence,
  receiptDeclineReason,
} from './declineCause'
import { causeFromClass } from '../liquidity/capacityBelief'

describe('paper decline causes', () => {
  it('keeps a stated operational outage out of capacity inference', () => {
    assert.equal(causeClassFromBankReason('Payment systems inoperative'), 'acquirer_outage')
    assert.equal(causeFromClass('acquirer_outage'), 'non_liquidity')
  })

  it('reads a stated card limit as a capacity bound', () => {
    assert.equal(causeClassFromBankReason('Card limit exceeded - purchase amount'), 'card_limit')
    assert.equal(causeFromClass('card_limit'), 'liquidity')
  })

  it('reads insufficient funds as a liquidity decline', () => {
    assert.equal(causeClassFromBankReason('Insufficient funds'), 'issuer_control_or_liquidity')
    assert.equal(causeFromClass('issuer_control_or_liquidity'), 'liquidity')
  })

  it('leaves a bare decline unexplained', () => {
    assert.equal(causeClassFromBankReason('Declined'), 'unknown')
    assert.equal(causeClassFromBankReason(null), 'unknown')
    assert.equal(causeFromClass('unknown'), 'unexplained')
  })

  it('reads a stated reason from receipt text and evidence notes', () => {
    assert.equal(
      receiptDeclineReason('Declined\nPayment systems inoperative\n\nTransaction\n007992578611'),
      'Payment systems inoperative'
    )
    assert.equal(
      causeClassFromEvidence({
        causeClass: 'unknown',
        notes: ['POS decline receipt', 'Reason: Card limit exceeded - purchase amount'],
      }),
      'card_limit'
    )
  })
})
