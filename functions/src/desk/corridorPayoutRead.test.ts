import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sastToUtcMs } from '../routing/routingTime'
import {
  formatPayoutWhenLabel,
  loadJourneyRecordsForUser,
  loadJourneysForUser,
  payoutRulesPayload,
  serializeJourney,
} from './corridorPayoutRead'
import type { PayoutJourney } from '../treasury/payoutJourney'
import { assembleSettlementEvents } from './settlementEvents'
import { assembleProofLookup } from './payoutProofRead'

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

function fakeDb(rows: Array<{ id: string; data: Record<string, unknown> }>) {
  return {
    collection() {
      return {
        where() {
          return {
            async get() {
              return {
                docs: rows.map((row) => ({
                  id: row.id,
                  data: () => row.data,
                })),
              }
            },
          }
        },
      }
    },
  } as unknown as FirebaseFirestore.Firestore
}

function journey(id: string, acceptedAtMs: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    data: {
      userId: 'user-1',
      journeyId: id,
      paymentReference: id,
      acceptedAtMs,
      totalZar: 10000,
      paidZar: 0,
      complete: false,
      slots: [],
      ...extra,
    },
  }
}

describe('loadJourneyRecordsForUser', () => {
  it('returns every journey when an account has more than 25 payments', async () => {
    const rows = Array.from({ length: 26 }, (_, index) =>
      journey(`PAY-${String(index + 1).padStart(2, '0')}`, 1_700_000_000_000 + index),
    )
    const loaded = await loadJourneyRecordsForUser(fakeDb(rows), 'user-1')
    assert.equal(loaded.length, 26)
    assert.equal(loaded[0]?.journeyId, 'PAY-26')
    assert.equal(loaded[25]?.journeyId, 'PAY-01')

    const serialized = await loadJourneysForUser(fakeDb(rows), 'user-1')
    assert.equal(serialized.length, 26)
    assert.equal(
      serialized.some((row) => row.paymentReference === 'PAY-26'),
      true,
    )

    const events = assembleSettlementEvents(loaded, { limit: 50 })
    const ids = new Set(
      ((events.json as { events: Array<{ journeyId: string }> }).events || []).map((event) => event.journeyId),
    )
    assert.equal(ids.has('PAY-26'), true)
    assert.equal(ids.size, 26)

    const proof = assembleProofLookup({
      paymentReference: 'PAY-26',
      partNo: null,
      journeys: serialized.filter((row) => row.paymentReference === 'PAY-26'),
      proofs: [],
    })
    assert.equal(proof.journeyCount, 1)
  })

  it('still returns a hand-edited record when fields are missing', async () => {
    const rows = [
      {
        id: 'HAND-EDIT',
        data: {
          userId: 'user-1',
          paymentReference: 'HAND-EDIT',
        },
      },
    ]
    const loaded = await loadJourneyRecordsForUser(fakeDb(rows), 'user-1')
    assert.equal(loaded.length, 1)
    assert.equal(loaded[0]?.journeyId, 'HAND-EDIT')
    assert.equal(loaded[0]?.paymentReference, 'HAND-EDIT')
    assert.deepEqual(loaded[0]?.slots, [])

    const serialized = serializeJourney(loaded[0]!)
    assert.equal(serialized.journeyId, 'HAND-EDIT')
    assert.equal(serialized.paymentReference, 'HAND-EDIT')
    assert.deepEqual(serialized.slots, [])

    const proof = assembleProofLookup({
      paymentReference: 'HAND-EDIT',
      partNo: null,
      journeys: [serialized],
      proofs: [],
    })
    assert.equal(proof.journeyCount, 1)
  })
})
