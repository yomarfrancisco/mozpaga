import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRouteEvidence } from '../belief/evidence'
import type { NewRouteEvidenceInput } from '../belief/types'
import {
  chooseWithinPromise,
  joinPaymentRecords,
  learnRouteSpeeds,
  onTimeProbability,
  qualifiesJoinedPayment,
  speedSampleFromJoined,
  WIDE_SPEED_PRIOR,
  PROMISE_PROBABILITY,
} from './learn'
import { classifySupplierInvoiceOnFile, checkedSupplierInvoiceOnFile } from '../../belief/supplierInvoice'
import { markClientSupplierInvoice } from '../../belief/attachSupplierInvoice'
import { runMadeUpPaymentProof } from './madeUpPaymentProof'

const checkedInvoice = { 'pay-1': 'yes' as const }

function eft(partial: Partial<NewRouteEvidenceInput> & Pick<NewRouteEvidenceInput, 'kind' | 'eventAt'>) {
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
  it('counts a system-generated invoice as no, even if someone marks it yes', () => {
    assert.equal(classifySupplierInvoiceOnFile({ invoiceId: 'settlement-1' }), 'no')
    assert.equal(classifySupplierInvoiceOnFile({ generatedBySystem: true }), 'no')
    assert.equal(classifySupplierInvoiceOnFile({ invoiceId: 'ECM-EFT-1', supplierInvoiceOnFile: 'yes' }), 'no')
    assert.equal(classifySupplierInvoiceOnFile({ generatedBySystem: true, supplierInvoiceOnFile: 'yes' }), 'no')
    assert.equal(classifySupplierInvoiceOnFile({}), 'unknown')
    assert.equal(classifySupplierInvoiceOnFile({ supplierInvoiceOnFile: 'yes' }), 'yes')
    assert.equal(markClientSupplierInvoice({
      economicPaymentId: 'pay-1',
      invoiceRef: 'ECM-EFT-1',
      generatedBySystem: true,
      attachedBy: 'ops',
    }).onFile, 'no')
    assert.equal(markClientSupplierInvoice({
      economicPaymentId: 'pay-1',
      invoiceRef: 'anything typed here',
      attachedBy: 'ops',
    }).onFile, 'no')
    assert.equal(checkedSupplierInvoiceOnFile({ onFile: 'yes' }), 'unknown')
    assert.equal(checkedSupplierInvoiceOnFile({
      onFile: 'yes',
      checkedByPerson: true,
      documentPath: 'clientSupplierInvoices/ops/pay-1/v1/invoice.pdf',
      documentMd5: 'abc',
      documentGeneration: '1',
      reviewedBy: 'ops',
      reviewedAt: '2026-12-30T08:05:00.000Z',
    }), 'yes')
  })

  it('joins the start and finish of one payment before deciding whether it qualifies', () => {
    const start = eft({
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
    const finish = eft({ kind: 'zar_available', eventAt: '2026-12-30T16:00:00.000Z' })
    const finishOnly = joinPaymentRecords([finish], checkedInvoice)[0]!
    const joined = joinPaymentRecords([start, finish], checkedInvoice)[0]!
    assert.equal(qualifiesJoinedPayment(finishOnly), false)
    assert.equal(qualifiesJoinedPayment(joined), true)
    assert.equal(qualifiesJoinedPayment(joinPaymentRecords([start, finish])[0]!), false)
    assert.equal(
      qualifiesJoinedPayment(joinPaymentRecords([start, finish], { 'pay-1': 'yes' })[0]!),
      true
    )
    const generatedStart = eft({
      kind: 'authorised',
      eventAt: '2026-12-30T08:00:00.000Z',
      invoiceId: 'ECM-EFT-20261230-012000',
    })
    assert.equal(joinPaymentRecords([generatedStart, finish], checkedInvoice)[0]!.invoiceOnFile, 'no')
    const cardStart = eft({
      kind: 'authorised',
      eventAt: '2026-12-30T08:00:00.000Z',
      channel: 'card',
      cardId: '1',
      posTerminalId: '1',
    })
    assert.equal(qualifiesJoinedPayment(joinPaymentRecords([cardStart], checkedInvoice)[0]!), false)
    assert.equal(qualifiesJoinedPayment(joinPaymentRecords([{ ...start, recordOrigin: 'hand_edit' }], checkedInvoice)[0]!), false)
    assert.equal(qualifiesJoinedPayment(joinPaymentRecords([{ ...start, matchStatus: 'unmatched' }], checkedInvoice)[0]!), false)
    assert.equal(
      qualifiesJoinedPayment(joinPaymentRecords([{ ...start, source: 'simulation', recordOrigin: 'simulation' }], checkedInvoice)[0]!),
      false
    )
  })

  it('learns from a desk start whose bank times come from Mozambique and South African mail', () => {
    const start = eft({
      kind: 'authorised',
      eventAt: '2026-12-30T07:00:00.000Z',
      settledAt: null,
      settledZar: null,
      clockStatus: 'waiting',
      clocks: {
        accepted: { at: '2026-12-30T07:00:00.000Z', source: 'recorded_by_us' },
        floatCommitted: { at: '2026-12-30T07:00:00.000Z', source: 'inferred' },
        bankInstructed: { at: '2026-12-30T07:00:00.000Z', source: 'inferred' },
        customerPaid: { at: null, source: 'missing' },
        bankEvidenceReceived: { at: null, source: 'missing' },
        floatFree: { at: null, source: 'missing' },
      },
    })
    const bankStart = eft({
      kind: 'mzn_moved',
      eventAt: '2026-12-30T07:15:00.000Z',
      settledAt: null,
      settledZar: null,
      requestedZar: 0,
      clockStatus: 'waiting',
      clocks: {
        accepted: { at: null, source: 'missing' },
        floatCommitted: { at: null, source: 'missing' },
        bankInstructed: { at: '2026-12-30T07:15:00.000Z', source: 'bank_stated' },
        customerPaid: { at: null, source: 'missing' },
        bankEvidenceReceived: { at: '2026-12-30T07:20:00.000Z', source: 'recorded_by_us' },
        floatFree: { at: null, source: 'missing' },
      },
    })
    const finish = eft({
      kind: 'zar_available',
      eventAt: '2026-12-30T12:40:00.000Z',
      clocks: {
        accepted: { at: null, source: 'missing' },
        floatCommitted: { at: null, source: 'missing' },
        bankInstructed: { at: null, source: 'missing' },
        customerPaid: { at: null, source: 'missing' },
        bankEvidenceReceived: { at: '2026-12-30T12:45:00.000Z', source: 'recorded_by_us' },
        floatFree: { at: '2026-12-30T12:40:00.000Z', source: 'bank_stated' },
      },
    })
    const inferredOnly = joinPaymentRecords([start, finish], checkedInvoice)[0]!
    assert.equal(qualifiesJoinedPayment(inferredOnly), false)
    const joined = joinPaymentRecords([start, bankStart, finish], checkedInvoice)[0]!
    assert.equal(qualifiesJoinedPayment(joined), true)
    const sample = speedSampleFromJoined(joined, '2026-12-30T13:00:00.000Z')
    assert.equal(sample?.censored, false)
    assert.equal(sample?.hours, 5.416666666666667)
  })

  it('treats a waiting payment as longer than this so far, not as finished', () => {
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
    const joined = joinPaymentRecords([waiting], checkedInvoice)[0]!
    const sample = speedSampleFromJoined(joined, '2026-12-30T14:00:00.000Z')
    assert.equal(sample?.censored, true)
    assert.equal(sample?.hours, 6)
    const learned = learnRouteSpeeds([waiting], '2026-12-30T20:00:00.000Z', checkedInvoice)
    assert.equal(learned[0]?.waitingCount, 1)
    assert.equal(learned[0]?.sampleCount, 0)
    assert.ok((learned[0]?.meanHours || 0) >= 12)
    assert.equal(WIDE_SPEED_PRIOR.sdHours, 6)
    assert.ok(onTimeProbability({ pathId: 'unseen', ...WIDE_SPEED_PRIOR }, 18) >= PROMISE_PROBABILITY)
  })

  it('meets the promise by probability and proposes 80 percent', () => {
    assert.equal(PROMISE_PROBABILITY, 0.8)
    const slow = { pathId: 'slow', meanHours: 20, sdHours: 2, meanCapacityZar: 20000, sdCapacityZar: 1000, sampleCount: 4, waitingCount: 0 }
    const fast = { pathId: 'fast', meanHours: 6, sdHours: 2, meanCapacityZar: 20000, sdCapacityZar: 1000, sampleCount: 4, waitingCount: 0 }
    const unsure = { pathId: 'unsure', meanHours: 16, sdHours: 8, meanCapacityZar: 20000, sdCapacityZar: 1000, sampleCount: 1, waitingCount: 0 }
    assert.ok(onTimeProbability(fast, 18) >= 0.8)
    assert.ok(onTimeProbability(slow, 18) < 0.8)
    assert.ok(onTimeProbability(unsure, 18) < 0.8)
    const chosen = chooseWithinPromise({
      promiseHours: 18,
      amountZar: 8000,
      routes: [slow, fast, unsure],
    })
    assert.equal(chosen?.pathId, 'fast')
  })

  it('proves one made-up payment can qualify, be predicted, finish and be learned from', () => {
    const proof = runMadeUpPaymentProof()
    assert.equal(proof.label, 'made-up')
    assert.equal(proof.attached.onFile, 'yes')
    assert.equal(proof.generatedAttempt.onFile, 'no')
    assert.equal(proof.waitingQualified, true)
    assert.equal(proof.finishedQualified, true)
    assert.ok(proof.prediction.predictedHours > 0)
    assert.equal(proof.predictionUnchanged, true)
    assert.equal(proof.sample?.censored, false)
    assert.equal(proof.sample?.hours, 8)
    assert.equal(proof.learned[0]?.sampleCount, 1)
    assert.equal(proof.learned[0]?.meanHours, 8)
  })
})
