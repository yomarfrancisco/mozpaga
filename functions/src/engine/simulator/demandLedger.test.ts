import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyDueEvents,
  classifyDeterministicCase,
  classifyInvoice,
  reconcileDemand,
  scoreLedger,
  type LedgerInvoice,
  type PaymentEvent,
  type RecoveryEvent,
} from './demandLedger'

function invoice(partial: Partial<LedgerInvoice> & Pick<LedgerInvoice, 'id' | 'arriveAt' | 'deadlineAt'>): LedgerInvoice {
  return {
    amount: 10,
    acceptedAt: partial.arriveAt,
    refused: false,
    funded: 0,
    settled: 0,
    customerPaidAt: null,
    recoveredAt: null,
    pathId: null,
    bankDeclined: 0,
    ...partial,
  }
}

describe('demand ledger classification', () => {
  it('marks a customer paid 16h after acceptance as on-time when the deadline still covers it', () => {
    assert.equal(
      classifyDeterministicCase({
        arriveAt: 0,
        acceptAt: 0,
        customerHours: 16,
        recoveryHours: 6,
        deadlineAt: 18,
        horizon: 24,
      }),
      'on-time'
    )
  })

  it('marks the same 16h customer clock late when the invoice deadline is 12h', () => {
    assert.equal(
      classifyDeterministicCase({
        arriveAt: 0,
        acceptAt: 0,
        customerHours: 16,
        recoveryHours: 6,
        deadlineAt: 12,
        horizon: 24,
      }),
      'late'
    )
  })

  it('keeps a 16h payment attributable when acceptance is at hour 10 and settlement crosses midnight', () => {
    assert.equal(
      classifyDeterministicCase({
        arriveAt: 8,
        acceptAt: 10,
        customerHours: 16,
        recoveryHours: 6,
        deadlineAt: 28,
        horizon: 30,
      }),
      'on-time'
    )
  })

  it('does not censor a payment that lands after the daily hour-18 stop if the horizon continues', () => {
    assert.equal(
      classifyDeterministicCase({
        arriveAt: 7,
        acceptAt: 7,
        customerHours: 16,
        recoveryHours: 6,
        deadlineAt: 25,
        horizon: 18,
      }),
      'outstanding'
    )
    assert.equal(
      classifyDeterministicCase({
        arriveAt: 7,
        acceptAt: 7,
        customerHours: 16,
        recoveryHours: 6,
        deadlineAt: 25,
        horizon: 24,
      }),
      'on-time'
    )
  })

  it('classifies refused, unfunded, failed and outstanding separately', () => {
    assert.equal(classifyInvoice(invoice({ id: 'r', arriveAt: 0, deadlineAt: 18, acceptedAt: null, refused: true }), 18), 'refused')
    assert.equal(classifyInvoice(invoice({ id: 'u', arriveAt: 0, deadlineAt: 10, funded: 0 }), 12), 'unfunded')
    assert.equal(classifyInvoice(invoice({ id: 'o', arriveAt: 0, deadlineAt: 18, funded: 10 }), 12), 'outstanding')
    assert.equal(classifyInvoice(invoice({ id: 'f', arriveAt: 0, deadlineAt: 18, funded: 10 }), 20), 'failed')
  })

  it('attributes a payment that crosses a cycle boundary to the original invoice', () => {
    const invoices = new Map<string, LedgerInvoice>([
      ['c0-i0', invoice({ id: 'c0-i0', arriveAt: 10, deadlineAt: 28, funded: 10, pathId: 'bank-b' })],
    ])
    const payments: PaymentEvent[] = [{ at: 26, invoiceId: 'c0-i0', amount: 10, pathId: 'bank-b' }]
    const recoveries: RecoveryEvent[] = [{ at: 16, invoiceId: 'c0-i0', amount: 10 }]
    const afterRecovery = applyDueEvents({ now: 16, invoices, payments, recoveries, liquid: 0 })
    assert.equal(afterRecovery.liquid, 10)
    assert.equal(invoices.get('c0-i0')!.customerPaidAt, null)
    const afterPay = applyDueEvents({ now: 26, invoices, payments, recoveries, liquid: afterRecovery.liquid })
    assert.equal(invoices.get('c0-i0')!.settled, 10)
    assert.equal(invoices.get('c0-i0')!.customerPaidAt, 26)
    assert.equal(classifyInvoice(invoices.get('c0-i0')!, 30), 'on-time')
    assert.equal(afterPay.liquid, 10)
  })

  it('scores a partial settlement without dropping the paid slice', () => {
    const rows = [
      invoice({
        id: 'p',
        arriveAt: 0,
        deadlineAt: 18,
        amount: 10,
        acceptedAt: 0,
        funded: 6,
        settled: 6,
        customerPaidAt: 6,
      }),
    ]
    const score = scoreLedger(rows, 20)
    assert.equal(score.onTime, 6)
    assert.equal(score.unfunded, 4)
    assert.equal(score.accepted, 10)
  })

  it('reconciles presented demand into accepted, refused and queued', () => {
    const rows = [
      invoice({ id: 'a', arriveAt: 0, deadlineAt: 18, amount: 8, acceptedAt: 0, funded: 8, settled: 8, customerPaidAt: 6 }),
      invoice({ id: 'b', arriveAt: 1, deadlineAt: 18, amount: 5, acceptedAt: null, refused: true }),
      invoice({ id: 'c', arriveAt: 2, deadlineAt: 18, amount: 4, acceptedAt: null }),
    ]
    const score = scoreLedger(rows, 20)
    const recon = reconcileDemand(score)
    assert.equal(score.presented, 17)
    assert.equal(score.accepted, 8)
    assert.equal(score.refused, 5)
    assert.equal(score.queued, 4)
    assert.equal(recon.ok, true)
  })
})
