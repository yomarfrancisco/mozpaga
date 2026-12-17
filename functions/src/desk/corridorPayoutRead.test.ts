import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sastToUtcMs } from '../routing/routingTime'
import {
  formatPayoutWhenLabel,
  payoutRulesPayload,
  serializeJourney,
} from './corridorPayoutRead'
import type { PayoutJourney } from '../treasury/payoutJourney'

describe('payoutRulesPayload', () => {
  it('describes R10k immediate, release times, and R10m 09:00 cycle', () => {
    const r = payoutRulesPayload()
    assert.equal(r.immediateCapZar, 10_000)
    assert.match(r.immediateRule, /R10 000/)
    assert.deepEqual(r.releaseTimesSast, ['09:00', '11:00', '13:00', '15:00', '17:00'])
    assert.equal(r.dailyBudgetZar, 10_000_000)
    assert.equal(r.cycle, '09:00–09:00 SAST')
    assert.match(r.landingRule, /journey/)
    assert.doesNotMatch(JSON.stringify(r), /15:00 cut-off/)
  })
})

describe('formatPayoutWhenLabel', () => {
  it('labels a SAST release time with the calendar day', () => {
    const ms = sastToUtcMs(2026, 12, 17, 9, 0, 0)
    assert.equal(formatPayoutWhenLabel(ms), 'Thu 17 Dec 09:00 SAST')
  })
})

describe('serializeJourney', () => {
  it('exposes next landing from the journey, not a global cut-off', () => {
    const next = sastToUtcMs(2026, 12, 17, 11, 0, 0)
    const j = {
      complete: false,
      nextSlotAtMs: next,
      totalZar: 74_000,
      immediateZar: 10_000,
      paidZar: 10_000,
      acceptedAtMs: sastToUtcMs(2026, 12, 16, 14, 0, 0),
      mznAccepted: 17441.4,
      sellRate: 4.25,
      paymentReference: 'WOLFMOZA20261216230',
      payoutBankTag: 'ABSA',
      slots: [
        {
          id: 'j-imm',
          kind: 'immediate',
          index: 0,
          cycleKey: '2026-12-16',
          plannedAtMs: sastToUtcMs(2026, 12, 16, 15, 0, 0),
          originalPlannedAtMs: sastToUtcMs(2026, 12, 16, 15, 0, 0),
          plannedAmountZar: 10_000,
          status: 'paid',
          paidAmountZar: 10_000,
          paidAtMs: sastToUtcMs(2026, 12, 16, 15, 10, 0),
          payments: [],
          movedAtMs: null,
          moves: [],
          instructedAtMs: null,
        },
        {
          id: 'j-s1',
          kind: 'slot',
          index: 1,
          cycleKey: '2026-12-17',
          plannedAtMs: next,
          originalPlannedAtMs: next,
          plannedAmountZar: 12_000,
          status: 'planned',
          paidAmountZar: 0,
          paidAtMs: null,
          payments: [],
          movedAtMs: null,
          moves: [],
          instructedAtMs: null,
        },
      ],
    } as PayoutJourney
    const out = serializeJourney(j)
    assert.equal(out.nextLandingLabel, 'Thu 17 Dec 11:00 SAST')
    assert.equal(out.remainingZar, 64_000)
    assert.equal(out.slots[0]?.status, 'paid')
    assert.equal(out.slots[1]?.atLabel, 'Thu 17 Dec 11:00 SAST')
  })
})
