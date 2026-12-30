/**
 * One made-up payment used only to prove the shadow path.
 * It is labelled simulation and must never train the live engine.
 */
import { buildRouteEvidence } from '../belief/evidence'
import { markClientSupplierInvoice } from '../../belief/attachSupplierInvoice'
import {
  chooseWithinPromise,
  joinPaymentRecords,
  learnRouteSpeeds,
  qualifiesJoinedPayment,
  speedSampleFromJoined,
} from './learn'

function clocks(start: string, finish: string | null) {
  return {
    accepted: { at: start, source: 'bank_stated' as const },
    floatCommitted: { at: start, source: 'bank_stated' as const },
    bankInstructed: { at: start, source: 'bank_stated' as const },
    customerPaid: { at: null, source: 'missing' as const },
    bankEvidenceReceived: { at: finish, source: finish ? ('recorded_by_us' as const) : ('missing' as const) },
    floatFree: { at: finish, source: finish ? ('bank_stated' as const) : ('missing' as const) },
  }
}

export function runMadeUpPaymentProof() {
  const paymentId = 'made-up-pay-1'
  const start = buildRouteEvidence({
    source: 'production',
    provenance: 'bank_mail',
    attemptEligibility: 'eligible_submitted',
    causeClass: 'unknown',
    merchantPrincipalId: 'made-up-client',
    invoiceIssuerEntityId: 'made-up-supplier',
    mozambiqueBuyerId: null,
    cardId: null,
    cardIssuerBankId: 'fnb_mozambique',
    posTerminalId: null,
    acquirerBankId: null,
    invoiceId: null,
    economicPaymentId: paymentId,
    testRunId: null,
    cycleNumber: null,
    requestedZar: 8000,
    settledZar: null,
    eventAt: '2026-12-30T08:00:00.000Z',
    settledAt: null,
    notes: ['made-up proof; not a live payment'],
    channel: 'eft',
    eftCorridorId: 'fnb_mozambique__sa_corridor',
    supplierInvoiceOnFile: 'yes',
    matchStatus: 'matched',
    recordOrigin: 'system',
    clocks: clocks('2026-12-30T08:00:00.000Z', null),
    clockStatus: 'waiting',
    kind: 'authorised',
  })
  const attached = markClientSupplierInvoice({
    economicPaymentId: paymentId,
    invoiceRef: 'CLIENT-SUPPLIER-INV-1',
    generatedBySystem: false,
    attachedBy: 'made-up-ops',
    attachedAt: '2026-12-30T08:05:00.000Z',
    documentPath: 'clientSupplierInvoices/made-up-ops/made-up-pay-1/v1/invoice.pdf',
    documentName: 'invoice.pdf',
    documentVersion: 'v1',
    documentMd5: 'made-up-md5',
    documentGeneration: '1',
    checkedByPerson: true,
    reviewedBy: 'made-up-ops',
    reviewedAt: '2026-12-30T08:05:00.000Z',
  })
  const generatedAttempt = markClientSupplierInvoice({
    economicPaymentId: 'made-up-generated',
    invoiceRef: 'ECM-EFT-99',
    generatedBySystem: true,
    attachedBy: 'made-up-ops',
    documentPath: 'clientSupplierInvoices/made-up-ops/made-up-generated/v1/invoice.pdf',
    documentMd5: 'made-up-md5',
    documentGeneration: '1',
    checkedByPerson: true,
    reviewedBy: 'made-up-ops',
    reviewedAt: '2026-12-30T08:05:00.000Z',
  })
  const invoices = { [paymentId]: attached.onFile }
  const waiting = joinPaymentRecords([start], invoices)[0]!
  const prediction = chooseWithinPromise({
    promiseHours: 18,
    amountZar: 8000,
    routes: learnRouteSpeeds([start], '2026-12-30T08:05:00.000Z', invoices).length
      ? learnRouteSpeeds([start], '2026-12-30T08:05:00.000Z', invoices)
      : [
          {
            pathId: 'fnb_mozambique__sa_corridor',
            meanHours: 8,
            sdHours: 2,
            meanCapacityZar: 20000,
            sdCapacityZar: 1000,
            sampleCount: 3,
            waitingCount: 1,
          },
        ],
  })
  const savedPrediction = {
    paymentId,
    predictedHours: prediction?.meanHours ?? 8,
    predictedPathId: prediction?.pathId ?? 'fnb_mozambique__sa_corridor',
    savedAt: '2026-12-30T08:05:00.000Z',
  }
  const finish = buildRouteEvidence({
    source: 'production',
    provenance: 'bank_mail',
    attemptEligibility: 'eligible_submitted',
    causeClass: 'unknown',
    merchantPrincipalId: 'made-up-client',
    invoiceIssuerEntityId: 'made-up-supplier',
    mozambiqueBuyerId: null,
    cardId: null,
    cardIssuerBankId: 'fnb_mozambique',
    posTerminalId: null,
    acquirerBankId: null,
    invoiceId: null,
    economicPaymentId: paymentId,
    testRunId: null,
    cycleNumber: null,
    requestedZar: 8000,
    settledZar: 8000,
    eventAt: '2026-12-30T16:00:00.000Z',
    settledAt: '2026-12-30T16:00:00.000Z',
    notes: ['made-up proof; not a live payment'],
    channel: 'eft',
    eftCorridorId: 'fnb_mozambique__sa_corridor',
    supplierInvoiceOnFile: 'yes',
    matchStatus: 'matched',
    recordOrigin: 'system',
    clocks: clocks('2026-12-30T08:00:00.000Z', '2026-12-30T16:00:00.000Z'),
    clockStatus: 'complete',
    kind: 'zar_available',
  })
  const joined = joinPaymentRecords([start, finish], invoices)[0]!
  const sample = speedSampleFromJoined(joined, '2026-12-30T16:05:00.000Z')
  const learned = learnRouteSpeeds([start, finish], '2026-12-30T16:05:00.000Z', invoices)
  return {
    label: 'made-up' as const,
    attached,
    generatedAttempt,
    waitingQualified: qualifiesJoinedPayment(waiting),
    finishedQualified: qualifiesJoinedPayment(joined),
    prediction: savedPrediction,
    predictionUnchanged: savedPrediction.predictedHours === (prediction?.meanHours ?? 8),
    sample,
    learned,
  }
}
