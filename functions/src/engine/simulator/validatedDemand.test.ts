import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { policyBayesianUnrestricted } from '../control/policies'
import { runDeterministicClockEpisode, runValidatedEpisode } from './validatedDemand'

describe('validated demand clocks', () => {
  it('classifies a 16h customer payment on-time when the invoice deadline is 18h after acceptance', () => {
    const row = runDeterministicClockEpisode({ arriveHour: 0, acceptHour: 0, deadlineHour: 18 })
    assert.equal(row.customerPaidAt, 16)
    assert.equal(row.recoveredAt, 6)
    assert.equal(row.classification, 'on-time')
  })

  it('classifies the same clocks late when the invoice deadline is 12h', () => {
    const row = runDeterministicClockEpisode({ arriveHour: 0, acceptHour: 0, deadlineHour: 12 })
    assert.equal(row.customerPaidAt, 16)
    assert.equal(row.classification, 'late')
  })

  it('keeps a payment that crosses midnight attributable to the original invoice', () => {
    const row = runDeterministicClockEpisode({ arriveHour: 8, acceptHour: 10, deadlineHour: 28 })
    assert.equal(row.customerPaidAt, 26)
    assert.equal(row.recoveredAt, 16)
    assert.equal(row.classification, 'on-time')
  })

  it('keeps a payment that crosses a cycle boundary attributable', () => {
    const row = runDeterministicClockEpisode({ arriveHour: 7, acceptHour: 10, deadlineHour: 30, cycle: 1 })
    assert.equal(row.acceptedAt, 34)
    assert.equal(row.customerPaidAt, 50)
    assert.equal(row.recoveredAt, 40)
    assert.equal(row.classification, 'on-time')
  })

  it('reconciles presented demand on a validated arriving episode', () => {
    const row = runValidatedEpisode({
      seed: 1000,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'accept-all',
      choose: policyBayesianUnrestricted,
      particleCount: 40,
    })
    assert.equal(row.reconOk, true)
    assert.ok(Math.abs(row.presented - (row.accepted + row.refused + row.queued)) < 1e-6)
    assert.ok(row.presented > 0)
  })

  it('keeps the default synthetic-stress deadline on the historical invoice rule', () => {
    const row = runValidatedEpisode({
      seed: 1000,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'accept-all',
      choose: policyBayesianUnrestricted,
      particleCount: 40,
      trace: true,
    })
    const invoice = row.traces[0]
    assert.ok(invoice)
    const arriveHour = invoice!.arriveAt % 24
    assert.ok(invoice!.deadlineAt <= invoice!.arriveAt - arriveHour + 18 + 1e-9)
    assert.ok(invoice!.deadlineAt + 1e-9 >= invoice!.arriveAt)
  })

  it('starts a rolling 18-hour clock at bank instruction', () => {
    const row = runValidatedEpisode({
      seed: 1000,
      mode: 'arriving',
      condition: 'customer-slow-recovery-fast',
      admission: 'accept-all',
      choose: policyBayesianUnrestricted,
      particleCount: 40,
      deadlineMode: 'rolling-18-instruct',
      trace: true,
    })
    const funded = row.traces.find((item) => item.fundedAt != null)
    assert.ok(funded)
    assert.equal(funded!.deadlineAt, funded!.fundedAt! + 18)
    assert.equal(row.reconOk, true)
  })
})
