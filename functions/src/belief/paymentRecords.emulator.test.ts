/**
 * Firestore emulator checks for payment records.
 *
 *   firebase emulators:exec --only firestore --project demo-gob-records \
 *     "tsx --test functions/src/belief/paymentRecords.emulator.test.ts"
 */
import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import * as admin from 'firebase-admin'
import { buildRouteEvidence } from '../engine/belief/evidence'
import { evidenceFromEftInstructed } from './emitters'
import {
  RECORD_SAVE_STATS_COLLECTION,
  RECORD_SAVE_STATS_DOC,
  evidenceFingerprint,
  readRecordSaveFailureCount,
  resetRecordSaveFailureCount,
  saveRecordFailOpen,
} from './paymentClocks'
import {
  recordCustomerPaidFromPayout,
  recordEftFromBankTransfer,
  recordEftInstructed,
  recordEftZarAvailable,
} from './recordProduction'
import { lookupPagaTransferCode } from './pagaTransferCode'
import { persistRouteEvidence } from './persist'
import type { RouteEvidence } from '../engine/belief/types'
import { joinPaymentRecords, qualifiesJoinedPayment, speedSampleFromJoined } from '../engine/speed/learn'
import { parseFnbMzBankTransfer } from '../inbound/fnbMzParse'
import { parseFnbPosCredit } from '../inbound/fnbParse'
import { saveClientSupplierInvoice, markClientSupplierInvoice } from './attachSupplierInvoice'

const PROJECT = 'demo-gob-records'

if (!admin.apps.length) {
  admin.initializeApp({ projectId: PROJECT })
  admin.firestore().settings({ ignoreUndefinedProperties: true })
}

const db = () => admin.firestore()

async function clearDb(): Promise<void> {
  const host = process.env.FIRESTORE_EMULATOR_HOST
  const res = await fetch(`http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
    method: 'DELETE',
  })
  assert.equal(res.status, 200)
}

describe('payment records emulator', () => {
  before(async () => {
    if (!process.env.FIRESTORE_EMULATOR_HOST) {
      throw new Error('FIRESTORE_EMULATOR_HOST is required')
    }
    await clearDb()
  })

  after(async () => {
    await clearDb()
  })

  it('keeps the fingerprint after a Firestore save and read, even if keys come back reordered', async () => {
    const row = buildRouteEvidence({
      source: 'production',
      provenance: 'desk_confirm',
      attemptEligibility: 'eligible_submitted',
      causeClass: 'unknown',
      merchantPrincipalId: 'lemon_economics',
      invoiceIssuerEntityId: 'lemon_economics',
      mozambiqueBuyerId: null,
      cardId: '5',
      cardIssuerBankId: 'moza',
      posTerminalId: '1',
      acquirerBankId: 'fnb',
      invoiceId: 'inv-emu-1',
      economicPaymentId: 'run-c1-5-1-v1',
      testRunId: 'run',
      cycleNumber: 1,
      requestedZar: 8000,
      settledZar: null,
      eventAt: '2026-12-30T08:00:00.000Z',
      settledAt: null,
      notes: [],
      kind: 'authorised',
    })
    const written = await persistRouteEvidence(row)
    assert.equal(written.wrote, true)
    const snap = await db().collection('routeEvidence').doc(row.observationId).get()
    const read = snap.data() as RouteEvidence
    assert.equal(evidenceFingerprint(read), read.evidenceFingerprint)
    assert.equal(evidenceFingerprint(read), evidenceFingerprint(row))

    const reversed = Object.fromEntries(Object.entries(read).reverse()) as RouteEvidence
    reversed.clocks = {
      floatFree: read.clocks!.floatFree,
      customerPaid: read.clocks!.customerPaid,
      bankEvidenceReceived: read.clocks!.bankEvidenceReceived,
      bankInstructed: read.clocks!.bankInstructed,
      floatCommitted: read.clocks!.floatCommitted,
      accepted: read.clocks!.accepted,
    }
    await db().collection('routeEvidence').doc(row.observationId).set(reversed)
    const reread = (await db().collection('routeEvidence').doc(row.observationId).get()).data() as RouteEvidence
    assert.equal(evidenceFingerprint(reread), read.evidenceFingerprint)

    const bankEdit = { ...reread, acquirerBankId: 'capitec' }
    const routeEdit = { ...reread, cardId: '9', posTerminalId: '2' }
    const eligibilityEdit = { ...reread, attemptEligibility: 'ineligible' as const }
    const declineEdit = { ...reread, notes: ['Reason: card limit'], causeClass: 'card_limit' as const }
    assert.notEqual(evidenceFingerprint(bankEdit), reread.evidenceFingerprint)
    assert.notEqual(evidenceFingerprint(routeEdit), reread.evidenceFingerprint)
    assert.notEqual(evidenceFingerprint(eligibilityEdit), reread.evidenceFingerprint)
    assert.notEqual(evidenceFingerprint(declineEdit), reread.evidenceFingerprint)
  })

  it('marks an unmatched meticais transfer and does not train on it', async () => {
    await recordEftFromBankTransfer({
      evidenceId: 'mzn-unmatched-1',
      amountMzn: 8200,
      bankReference: 'NO-SUCH-START',
      bankStatedAt: '2026-12-30T10:00:00.000Z',
    })
    const rows = (await db().collection('routeEvidence').get()).docs.map((doc) => doc.data() as RouteEvidence)
    const unmatched = rows.find((row) => row.evidenceRef === 'mzn-unmatched-1')
    assert.ok(unmatched)
    assert.equal(unmatched?.kind, 'mzn_moved')
    assert.equal(unmatched?.matchStatus, 'unmatched')
    assert.equal(unmatched?.trainEligible, false)
    assert.equal(unmatched?.clocks?.floatFree.source, 'missing')
  })

  it('counts a failed record save in Firestore', async () => {
    resetRecordSaveFailureCount()
    await saveRecordFailOpen('emulator-demo', async () => {
      throw new Error('save failed')
    })
    assert.equal(readRecordSaveFailureCount(), 1)
    const stats = (await db().collection(RECORD_SAVE_STATS_COLLECTION).doc(RECORD_SAVE_STATS_DOC).get()).data()
    assert.equal(stats?.count, 1)
    console.log('recordSaveFailureCount', stats?.count)
  })

  it('traces one made-up bank transfer from start to finish', async () => {
    const paymentId = 'eft-demo-pay-1'
    const pagaCode = await recordEftInstructed({
      eftCorridorId: 'fnb_mozambique__sa_corridor',
      economicPaymentId: paymentId,
      requestedZar: 12000,
      eventAt: '2026-12-30T07:00:00.000Z',
    })
    assert.ok(pagaCode)
    assert.equal((await lookupPagaTransferCode(pagaCode!))?.economicPaymentId, paymentId)
    const instructed = (await db().collection('routeEvidence').where('economicPaymentId', '==', paymentId).get())
      .docs.map((doc) => doc.data() as RouteEvidence)
      .find((row) => row.kind === 'authorised')
    assert.ok(instructed)
    await db().collection('payoutJourneys').doc('journey-demo-1').set({
      userId: 'demo-user',
      paymentReference: paymentId,
      acceptedAtMs: Date.parse('2026-12-30T06:50:00.000Z'),
      slots: [
        {
          payments: [{ eventId: 'payout-demo-1' }],
          originalPlannedAtMs: Date.parse('2026-12-30T15:00:00.000Z'),
          plannedAtMs: Date.parse('2026-12-30T15:00:00.000Z'),
        },
      ],
    })

    await recordEftFromBankTransfer({
      evidenceId: 'mzn-mail-1',
      amountMzn: 49200,
      bankReference: paymentId,
      economicPaymentId: paymentId,
      bankStatedAt: '2026-12-30T09:15:00.000Z',
    })
    await recordEftZarAvailable({
      evidenceId: 'zar-mail-1',
      amountZar: 12000,
      economicPaymentId: paymentId,
      bankStatedAt: '2026-12-30T14:40:00.000Z',
    })
    await recordCustomerPaidFromPayout({
      userId: 'demo-user',
      eventId: 'payout-demo-1',
      amountZar: 12000,
      paidAtMs: Date.parse('2026-12-30T15:05:00.000Z'),
      paymentReference: paymentId,
      deskPaymentId: paymentId,
    })

    const evidence = (await db().collection('routeEvidence').get()).docs.map((doc) => doc.data() as RouteEvidence)
    const start = evidence.find((row) => row.kind === 'authorised' && row.economicPaymentId === paymentId)
    const mzn = evidence.find((row) => row.kind === 'mzn_moved' && row.economicPaymentId === paymentId)
    const zar = evidence.find((row) => row.kind === 'zar_available' && row.economicPaymentId === paymentId)
    const paid = (await db().collection('customerPayoutClocks').doc('payout-demo-1').get()).data()

    assert.ok(start)
    assert.ok(mzn)
    assert.ok(zar)
    assert.equal(mzn?.amountMzn, 49200)
    assert.equal(mzn?.kind, 'mzn_moved')
    assert.equal(mzn?.clocks?.floatFree.source, 'missing')
    assert.equal(zar?.settledZar, 12000)
    assert.equal(zar?.clocks?.floatFree.source, 'bank_stated')
    assert.equal(paid?.clocks.customerPaid.source, 'recorded_by_us')
    assert.equal(paid?.deskPaymentId, paymentId)
    assert.equal(paid?.promisedAt, '2026-12-30T15:00:00.000Z')
    assert.equal(paid?.clocks.accepted.at, '2026-12-30T06:50:00.000Z')
    assert.equal(paid?.clocks.accepted.source, 'recorded_by_us')

    const trace = {
      paymentId,
      start: start?.clocks,
      mznMoved: mzn?.clocks,
      zarAvailable: zar?.clocks,
      customerPaid: paid?.clocks,
      promisedAt: paid?.promisedAt,
    }
    console.log(JSON.stringify(trace, null, 2))
  })

  it('makes the next bank transfer learnable from real bank email times and the invoice on file', async () => {
    const paymentId = 'residual-eft-demo-invoice'
    const invoiceNumber = 'ECM-EFT-20261230-012000'
    const mzMail = parseFnbMzBankTransfer(
      [
        'FNB Mozambique',
        'Transferencia interbancaria',
        'Montante: 49200.00 MZN',
        'NIB destino: 000123456789012345678',
        `Descricao: ${invoiceNumber}`,
        `Referencia: ${invoiceNumber}`,
        'Data: 30/12/2026 09:15',
      ].join('\n')
    )
    const saMail = parseFnbPosCredit(
      `FNB :-) R12000.00 paid to Current a/c..000111 @ Eft. Ref.${invoiceNumber}. 30Dec 14:40`
    )
    assert.ok(mzMail)
    assert.ok(saMail)
    assert.equal(mzMail?.occurredAt, '30/12/2026 09:15')
    assert.equal(saMail?.paidOn, '30Dec 14:40')

    await recordEftInstructed({
      eftCorridorId: 'fnb_mz__brics_ei__lemon_fnb',
      economicPaymentId: paymentId,
      requestedZar: 12000,
      eventAt: '2026-12-30T07:00:00.000Z',
      invoiceNumber,
    })
    await saveClientSupplierInvoice(
      markClientSupplierInvoice({
        economicPaymentId: paymentId,
        invoiceRef: 'CLIENT-SUPPLIER-INV-30',
        generatedBySystem: false,
        attachedBy: 'ops-demo',
        documentPath: 'clientSupplierInvoices/ops-demo/residual-eft-demo-invoice/v1/invoice.pdf',
        documentName: 'invoice.pdf',
        documentVersion: 'v1',
        documentMd5: 'demo-md5',
        documentGeneration: '1',
        checkedByPerson: true,
        reviewedBy: 'ops-demo',
        reviewedAt: '2026-12-30T07:05:00.000Z',
      })
    )
    await recordEftFromBankTransfer({
      evidenceId: 'mzn-mail-invoice-1',
      amountMzn: mzMail!.amountMzn,
      destinationNib: mzMail!.destinationNib,
      bankReference: mzMail!.bankReference,
      description: mzMail!.description,
      bankStatedAt: mzMail!.occurredAt,
    })
    await recordEftZarAvailable({
      evidenceId: 'zar-mail-invoice-1',
      amountZar: saMail!.amountZar,
      bankReference: saMail!.reference,
      description: saMail!.reference,
      bankStatedAt: '2026-12-30T12:40:00.000Z',
    })

    const evidence = (await db().collection('routeEvidence').get()).docs.map((doc) => doc.data() as RouteEvidence)
    const start = evidence.find((row) => row.kind === 'authorised' && row.economicPaymentId === paymentId)
    const mzn = evidence.find((row) => row.kind === 'mzn_moved' && row.economicPaymentId === paymentId)
    const zar = evidence.find((row) => row.kind === 'zar_available' && row.economicPaymentId === paymentId)
    assert.equal(start?.clocks?.bankInstructed.source, 'inferred')
    assert.equal(mzn?.matchStatus, 'matched')
    assert.equal(mzn?.clocks?.bankInstructed.source, 'bank_stated')
    assert.equal(mzn?.clocks?.bankInstructed.at, '2026-12-30T07:15:00.000Z')
    assert.equal(zar?.matchStatus, 'matched')
    assert.equal(zar?.clocks?.floatFree.source, 'bank_stated')
    assert.equal(zar?.clocks?.floatFree.at, '2026-12-30T12:40:00.000Z')
    assert.equal(mzn?.eftCorridorId, 'fnb_mz__brics_ei__lemon_fnb')

    const joined = joinPaymentRecords(
      evidence.filter((row) => row.economicPaymentId === paymentId),
      { [paymentId]: 'yes' }
    )[0]!
    assert.equal(qualifiesJoinedPayment(joined), true)
    const sample = speedSampleFromJoined(joined, '2026-12-30T13:00:00.000Z')
    assert.equal(sample?.censored, false)
    assert.equal(sample?.pathId, 'fnb_mz__brics_ei__lemon_fnb')
    assert.ok((sample?.hours || 0) > 5 && (sample?.hours || 0) < 6)
  })
})
