import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applyDueEvents, scoreLedger, type LedgerInvoice, type PaymentEvent, type RecoveryEvent } from './demandLedger'
import { estimatePaths, kmRestrictedMean } from './withinBankLearn'
import { runWithinBankEpisode, unrecoveredCapital } from './withinBankEpisode'
import { CLOCK_SCHEDULES, matchedClockWorld } from './withinBankWorld'

function invoice(partial: Partial<LedgerInvoice> & Pick<LedgerInvoice, 'id'>): LedgerInvoice {
  return {
    amount: 10,
    arriveAt: 0,
    deadlineAt: 18,
    acceptedAt: 0,
    refused: false,
    funded: 10,
    settled: 0,
    customerPaidAt: null,
    recoveredAt: null,
    pathId: 'a1',
    bankDeclined: 0,
    ...partial,
  }
}

describe('manuscript specification', () => {
  it('keeps archived defaults unchanged for a development seed', () => {
    const archived = runWithinBankEpisode({
      seed: 1000,
      condition: 'strong-heterogeneity',
      mode: 'path',
      allocator: 'recovery-aware',
      explore: false,
    })
    assert.equal(archived.onTime, 170)
  })

  it('does not release a realised duration before its event', () => {
    const estimatesBefore = estimatePaths({
      mode: 'path',
      paths: matchedClockWorld('opposing').paths,
      observations: [{ pathId: 'a1', bankId: 'bank-a', amount: 10, declined: false, fundedAt: 0 }],
      estimator: 'completed-mean',
      now: 5,
    })
    const a1 = estimatesBefore.find((row) => row.pathId === 'a1')!
    assert.equal(a1.customerHours, 12)
    assert.equal(a1.recoveryHours, 12)
    assert.equal(a1.borrowedFrom, 'prior')
  })

  it('uses the latest customer payment timestamp and full-invoice credit', () => {
    const invoices = new Map<string, LedgerInvoice>([['inv', invoice({ id: 'inv' })]])
    const payments: PaymentEvent[] = [
      { at: 6, invoiceId: 'inv', amount: 4, pathId: 'a1' },
      { at: 16, invoiceId: 'inv', amount: 6, pathId: 'a2' },
    ]
    applyDueEvents({ now: 16, invoices, payments, recoveries: [], liquid: 0, latestPayment: true })
    assert.equal(invoices.get('inv')!.customerPaidAt, 16)
    const full = scoreLedger([invoices.get('inv')!], 20, undefined, { fullInvoice: true })
    assert.equal(full.onTime, 10)
    const partial = invoice({ id: 'p', funded: 6, settled: 6, customerPaidAt: 6 })
    assert.equal(scoreLedger([partial], 20, undefined, { fullInvoice: true }).onTime, 0)
  })

  it('does not mark an invoice recovered until every funded part has returned', () => {
    const invoices = new Map<string, LedgerInvoice>([['inv', invoice({ id: 'inv', funded: 10 })]])
    const recoveries: RecoveryEvent[] = [
      { at: 6, invoiceId: 'inv', amount: 4 },
      { at: 14, invoiceId: 'inv', amount: 6 },
    ]
    applyDueEvents({ now: 6, invoices, payments: [], recoveries, liquid: 0, partRecovery: true })
    assert.equal(invoices.get('inv')!.recoveredAt, null)
    assert.equal(invoices.get('inv')!.recoveredAmount, 4)
    assert.equal(unrecoveredCapital(invoices.get('inv')!), 6)
    applyDueEvents({ now: 14, invoices, payments: [], recoveries, liquid: 4, partRecovery: true })
    assert.equal(invoices.get('inv')!.recoveredAt, 14)
    assert.equal(invoices.get('inv')!.recoveredAmount, 10)
    assert.equal(unrecoveredCapital(invoices.get('inv')!), 0)
  })

  it('lets a pending duration contribute only its elapsed lower bound', () => {
    const rmst = kmRestrictedMean({
      completed: [6, 7, 8],
      censored: [10],
      horizon: 24,
      prior: 12,
    })
    assert.ok(rmst >= 6)
    const pendingOnly = estimatePaths({
      mode: 'path',
      paths: matchedClockWorld('equal').paths,
      observations: [{ pathId: 'a1', bankId: 'bank-a', amount: 8, declined: false, fundedAt: 0 }],
      estimator: 'km-rmst',
      now: 9,
    }).find((row) => row.pathId === 'a1')!
    assert.ok(pendingOnly.customerHours >= 12)
    assert.equal(CLOCK_SCHEDULES.aligned.recovery[0], 6)
    assert.equal(CLOCK_SCHEDULES.opposing.recovery[0], 14)
  })

  it('reproduces the Version 2 matched original-order seed 1000 path recovery-first outcome', () => {
    const episode = runWithinBankEpisode({
      seed: 1000,
      condition: 'strong-heterogeneity',
      mode: 'path',
      allocator: 'recovery-aware',
      explore: false,
      spec: 'manuscript-v2',
    })
    assert.equal(episode.onTime, 141)
    assert.equal(episode.acceptedCount, 43)
    assert.equal(episode.onTimeCount, 17)
  })
})
