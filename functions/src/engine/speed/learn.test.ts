import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRouteEvidence } from '../belief/evidence'
import type { NewRouteEvidenceInput } from '../belief/types'
import {
  chooseWithinPromise,
  learnRouteSpeeds,
  qualifiesForSpeedLearning,
  speedSampleFromEvidence,
  WIDE_SPEED_PRIOR,
} from './learn'
import { classifySupplierInvoiceOnFile } from '../../belief/supplierInvoice'

function eft(partial: Partial<NewRouteEvidenceInput> & Pick<NewRouteEvidenceInput, 'kind' | 'eventAt'> ) {
  return buildRouteEvidence({
    source: 'production',
    provenance: 'bank_mail',
    attemptEligibility: 'eligible_submitted',
    causeClass: 'unknown',
    merchantPrincipalId: 'client-importer',
    invoiceIssuerEntityId: 'client-supplier',
    mozambiqueBuyerId: null,
    cardId: null,
    cardIssuerBankId: 'fnb_mozambique',
    posTerminalId: null,
    acquirerBankId: null,
    invoiceId: null,
    economicPaymentId: 'pay-1',
    testRunId: null,
    cycleNumber: null,
    requestedZar: 8000,
    settledZar: 8000,
    settledAt: '2026-12-30T16:00:00.000Z',
    notes: [],
    channel: 'eft',
    eftCorridorId: 'fnb_mozambique__sa_corridor',
    supplierInvoiceOnFile: 'yes',
    matchStatus: 'matched',
    clocks: {
      accepted: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
      floatCommitted: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
      bankInstructed: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
      customerPaid: { at: null, source: 'missing' },
      bankEvidenceReceived: { at: '2026-12-30T16:05:00.000Z', source: 'recorded_by_us' },
      floatFree: { at: '2026-12-30T16:00:00.000Z', source: 'bank_stated' },
    },
    clockStatus: 'complete',
    ...partial,
  })
}

describe('speed learning', () => {
  it('counts a system-generated invoice as no', () => {
    assert.equal(classifySupplierInvoiceOnFile({ invoiceId: 'settlement-1' }), 'no')
    assert.equal(classifySupplierInvoiceOnFile({ generatedBySystem: true }), 'no')
    assert.equal(classifySupplierInvoiceOnFile({}), 'unknown')
    assert.equal(classifySupplierInvoiceOnFile({ supplierInvoiceOnFile: 'yes' }), 'yes')
  })

  it('learns only from yes bank transfers with bank-confirmed times', () => {
    const yes = eft({ kind: 'zar_available', eventAt: '2026-12-30T16:00:00.000Z' })
    const card = eft({
      kind: 'zar_available',
      eventAt: '2026-12-30T16:00:00.000Z',
      channel: 'card',
      cardId: '1',
      posTerminalId: '1',
    })
    const generated = eft({
      kind: 'zar_available',
      eventAt: '2026-12-30T16:00:00.000Z',
      supplierInvoiceOnFile: 'no',
      invoiceId: 'ECM-EFT-1',
    })
    assert.equal(qualifiesForSpeedLearning(yes), true)
    assert.equal(qualifiesForSpeedLearning(card), false)
    assert.equal(qualifiesForSpeedLearning(generated), false)
    assert.equal(qualifiesForSpeedLearning({ ...yes, recordOrigin: 'hand_edit' }), false)
    assert.equal(qualifiesForSpeedLearning({ ...yes, matchStatus: 'unmatched' }), false)
    assert.equal(qualifiesForSpeedLearning({ ...yes, source: 'simulation', recordOrigin: 'simulation' }), false)
  })

  it('treats a waiting payment as at least this long and starts with wide uncertainty', () => {
    const waiting = eft({
      kind: 'authorised',
      eventAt: '2026-12-30T08:00:00.000Z',
      settledAt: null,
      settledZar: null,
      clockStatus: 'waiting',
      clocks: {
        accepted: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
        floatCommitted: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
        bankInstructed: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
        customerPaid: { at: null, source: 'missing' },
        bankEvidenceReceived: { at: null, source: 'missing' },
        floatFree: { at: null, source: 'missing' },
      },
    })
    const sample = speedSampleFromEvidence(waiting, '2026-12-30T14:00:00.000Z')
    assert.equal(sample?.censored, true)
    assert.equal(sample?.hours, 6)
    const empty = learnRouteSpeeds([], '2026-12-30T14:00:00.000Z')
    assert.equal(empty.length, 0)
    assert.equal(WIDE_SPEED_PRIOR.sdHours, 18)
  })

  it('keeps the delivery promise first and chooses speed only inside it', () => {
    const chosen = chooseWithinPromise({
      promiseHours: 18,
      amountZar: 8000,
      routes: [
        { pathId: 'slow', meanHours: 20, sdHours: 2, meanCapacityZar: 20000, sdCapacityZar: 1000, sampleCount: 4, waitingCount: 0 },
        { pathId: 'fast', meanHours: 6, sdHours: 2, meanCapacityZar: 20000, sdCapacityZar: 1000, sampleCount: 4, waitingCount: 0 },
        { pathId: 'ok', meanHours: 12, sdHours: 2, meanCapacityZar: 20000, sdCapacityZar: 1000, sampleCount: 4, waitingCount: 0 },
      ],
    })
    assert.equal(chosen?.pathId, 'fast')
  })
})
