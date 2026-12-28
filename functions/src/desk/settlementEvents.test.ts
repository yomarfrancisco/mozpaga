import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sastToUtcMs } from '../routing/routingTime'
import {
  assembleSettlementEvents,
  decodeSettlementCursor,
  encodeSettlementCursor,
  settlementEventsFromJourneys,
} from './settlementEvents'
import {
  assembleSettlementEvents as assembleSrcEvents,
  settlementEventsFromJourneys as srcEventsFromJourneys,
} from '../../../src/lib/desk/settlementEvents'

const acceptedAtMs = sastToUtcMs(2026, 12, 16, 14, 0, 0)
const paidAtMs = sastToUtcMs(2026, 12, 16, 15, 10, 0)
const movedAtMs = sastToUtcMs(2026, 12, 17, 12, 0, 0)
const fromMs = sastToUtcMs(2026, 12, 17, 11, 0, 0)
const toMs = sastToUtcMs(2026, 12, 17, 13, 0, 0)

const journey = {
  journeyId: 'EXAMPLE-REF',
  paymentReference: 'EXAMPLE-REF',
  acceptedAtMs,
  complete: false,
  completedAtMs: null,
  slots: [
    {
      id: 'example-journey-imm',
      index: 0,
      originalPlannedAtMs: sastToUtcMs(2026, 12, 16, 15, 0, 0),
      plannedAmountZar: 10000,
      paidAmountZar: 10000,
      status: 'paid',
      paidAtMs,
      payments: [{ eventId: 'pay-1', amountZar: 10000, paidAtMs }],
      moves: [],
    },
    {
      id: 'example-journey-s1',
      index: 1,
      originalPlannedAtMs: fromMs,
      plannedAmountZar: 12000,
      paidAmountZar: 0,
      status: 'moved',
      paidAtMs: null,
      payments: [],
      moves: [{ eventId: 'move-1', fromMs, toMs, atMs: movedAtMs }],
    },
  ],
}

describe('settlementEventsFromJourneys', () => {
  it('derives accepted, paid and moved events from the journey record', () => {
    const events = settlementEventsFromJourneys([journey])
    assert.deepEqual(
      events.map((event) => event.type),
      ['journey.accepted', 'slot.paid', 'slot.moved'],
    )
    assert.equal(events[1]?.partNo, 1)
    assert.equal(events[1]?.paidZar, 10000)
    assert.equal(events[2]?.fromLabel, 'Thu 17 Dec 11:00 SAST')
    assert.equal(events[2]?.toLabel, 'Thu 17 Dec 13:00 SAST')
    assert.equal(JSON.stringify(events).includes('proof'), false)
    assert.deepEqual(srcEventsFromJourneys([journey]), events)
  })

  it('pages with a cursor and rejects an invalid cursor or limit', () => {
    const first = assembleSettlementEvents([journey], { limit: 2 })
    assert.equal(first.status, 200)
    const page = first.json as {
      events: Array<{ id: string; atMs: number }>
      nextCursor: string | null
      latestCursor: string | null
      hasMore: boolean
    }
    assert.equal(page.events.length, 2)
    assert.equal(page.hasMore, true)
    assert.ok(page.nextCursor)
    assert.deepEqual(decodeSettlementCursor(page.nextCursor!), {
      atMs: page.events[1]!.atMs,
      type: 'slot.paid',
      id: page.events[1]!.id,
    })

    const second = assembleSettlementEvents([journey], { cursor: page.nextCursor, limit: 2 })
    const rest = second.json as { events: Array<{ type: string }>; hasMore: boolean; nextCursor: string | null }
    assert.equal(rest.events.length, 1)
    assert.equal(rest.events[0]?.type, 'slot.moved')
    assert.equal(rest.hasMore, false)
    assert.equal(rest.nextCursor, null)

    const filtered = assembleSettlementEvents([journey], { paymentReference: 'OTHER' })
    assert.deepEqual((filtered.json as { events: unknown[] }).events, [])

    assert.deepEqual(assembleSettlementEvents([journey], { cursor: 'nope' }), {
      status: 400,
      json: { error: 'cursor is invalid' },
    })
    assert.deepEqual(assembleSettlementEvents([journey], { limit: 0 }), {
      status: 400,
      json: { error: 'limit must be an integer from 1 to 50' },
    })
    assert.equal(
      encodeSettlementCursor({
        atMs: paidAtMs,
        type: 'slot.paid',
        id: 'slot.paid:example-journey-imm:pay-1',
      }).length > 0,
      true,
    )
    assert.deepEqual(assembleSrcEvents([journey], { limit: 2 }).json, first.json)
  })
})
