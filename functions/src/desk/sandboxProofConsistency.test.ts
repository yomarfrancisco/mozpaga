import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assembleProofLookup } from './payoutProofRead'
import {
  SANDBOX_DONE_PROOF_ID,
  SANDBOX_DONE_REFERENCE,
  SANDBOX_PAYMENT_REFERENCE,
  SANDBOX_PROOF_ID,
  sandboxDoneJourney,
  sandboxPartialJourney,
  sandboxProofLookup,
  sandboxProofs,
} from '../../../src/lib/sandbox/fixtures'

describe('sandbox proof consistency with production lookup', () => {
  it('matches production proof statuses, part counts and public proof totals', () => {
    const production = assembleProofLookup({
      paymentReference: SANDBOX_PAYMENT_REFERENCE,
      journey: sandboxPartialJourney,
      proofs: [sandboxProofs[SANDBOX_PROOF_ID]],
    })
    const sandbox = sandboxProofLookup(SANDBOX_PAYMENT_REFERENCE, null)
    assert.equal(sandbox.status, production.status)
    assert.deepEqual(
      sandbox.parts.map((part) => part.proofStatus),
      production.parts.map((part) => part.proofStatus),
    )
    assert.equal(sandbox.parts[0]?.proof?.partTotal, production.parts[0]?.proof?.partTotal)
    assert.equal(sandbox.parts[0]?.partTotal, 3)

    const productionMoved = assembleProofLookup({
      paymentReference: SANDBOX_PAYMENT_REFERENCE,
      partNo: 2,
      journey: sandboxPartialJourney,
      proofs: [sandboxProofs[SANDBOX_PROOF_ID]],
    })
    assert.equal(sandboxProofLookup(SANDBOX_PAYMENT_REFERENCE, 2).status, productionMoved.status)
    assert.equal(productionMoved.status, 'delayed')

    const productionPlanned = assembleProofLookup({
      paymentReference: SANDBOX_PAYMENT_REFERENCE,
      partNo: 3,
      journey: sandboxPartialJourney,
      proofs: [sandboxProofs[SANDBOX_PROOF_ID]],
    })
    assert.equal(sandboxProofLookup(SANDBOX_PAYMENT_REFERENCE, 3).status, productionPlanned.status)
    assert.equal(productionPlanned.status, 'not_paid')

    const productionDone = assembleProofLookup({
      paymentReference: SANDBOX_DONE_REFERENCE,
      journey: sandboxDoneJourney,
      proofs: [sandboxProofs[SANDBOX_DONE_PROOF_ID]],
    })
    assert.equal(sandboxProofLookup(SANDBOX_DONE_REFERENCE, null).status, productionDone.status)
  })
})
