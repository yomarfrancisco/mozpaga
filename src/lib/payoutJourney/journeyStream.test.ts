import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sastToUtcMs } from '@/lib/routing/routingTime'
import { buildJourneyStreamCards, buildPlanningCard, journeyLandsByMs, journeyPartOneMeta } from './journeyStream'
import {
  findJourneyForPayout,
  journeyFromDoc,
  journeyRoleFor,
  journeyWithHostPaid,
  type JourneySlot,
  type PayoutJourney,
} from './journeyTypes'
import { isAbsorbedIntoMultipartStream, isMultiPartPart1PaidOut } from '@/lib/notifications/multipartPayoutStream'
import type { ActivityItem } from '@/store/activity'

const T = (h: number, m = 0, d = 16) => sastToUtcMs(2026, 12, d, h, m, 0)

function slot(p: Partial<JourneySlot> & { id: string; plannedAmountZar: number; originalPlannedAtMs: number }): JourneySlot {
  return {
    kind: 'slot',
    index: 1,
    plannedAtMs: p.originalPlannedAtMs,
    status: 'planned',
    paidAmountZar: 0,
    paidAtMs: null,
    payments: [],
    moves: [],
    sourceBank: null,
    ...p,
  }
}

function journey(slots: JourneySlot[], extra: Partial<PayoutJourney> = {}): PayoutJourney {
  return {
    journeyId: 'REF1',
    userId: 'u1',
    mode: 'live',
    paymentReference: 'WOLFMOZA20261216123',
    acceptedAtMs: T(10),
    totalZar: slots.reduce((s, x) => s + x.plannedAmountZar, 0),
    immediateZar: 10_000,
    unplacedZar: 0,
    slots,
    paidZar: 0,
    complete: false,
    completedAtMs: null,
    payoutBankTag: null,
    payInBank: null,
    ...extra,
  }
}

const imm = slot({
  id: 'imm',
  kind: 'immediate',
  index: 0,
  plannedAmountZar: 10_000,
  originalPlannedAtMs: T(9),
  status: 'paid',
  paidAmountZar: 10_000,
  paidAtMs: T(10, 1),
  payments: [{ eventId: 'p0', amountZar: 10_000, paidAtMs: T(10, 1) }],
})
const s1 = () => slot({ id: 's1', index: 1, plannedAmountZar: 15_000, originalPlannedAtMs: T(13) })
const s2 = () => slot({ id: 's2', index: 2, plannedAmountZar: 25_000, originalPlannedAtMs: T(15) })

const rows = (c: { groups: { rows: { status: string; timeLabel: string }[] }[] }) => c.groups.flatMap((g) => g.rows)

describe('journey stream (rendered only from the record)', () => {
  it('no events yet: one plan card; a passed slot is never shown paid on time alone', () => {
    const j = journey([imm, s1(), s2()])
    // 14:00 — s1 (13:00) has passed but nothing was paid.
    const cards = buildJourneyStreamCards(j, T(14))
    assert.equal(cards.length, 1)
    assert.equal(cards[0]!.kind, 'plan')
    const r = rows(cards[0]!)
    assert.equal(r.filter((x) => x.status === 'paid').length, 1, 'only the immediate part is paid')
    assert.equal(r.find((x) => x.status === 'active')?.timeLabel, '13:00', 'due and waiting on ops, not paid')
    assert.ok(r.some((x) => x.status === 'pending'))
  })

  it('timer follows the journey: counts to the last slot and moves with the clock', () => {
    const j = journey([imm, s1(), s2()])
    assert.equal(journeyLandsByMs(j), T(15))
    const a = buildJourneyStreamCards(j, T(11))[0]!
    const b = buildJourneyStreamCards(j, T(12, 30))[0]!
    assert.notEqual(a.timerValue, b.timerValue)
    assert.ok(b.progressPct > a.progressPct)
    assert.match(a.subtitle, /2 more parts, landing by 15:00/)
  })

  it('one card per real event: paid → progress card; all paid → all-paid card', () => {
    const paid1 = {
      ...s1(),
      status: 'paid' as const,
      paidAmountZar: 15_000,
      paidAtMs: T(13, 20),
      payments: [{ eventId: 'p1', amountZar: 15_000, paidAtMs: T(13, 20) }],
    }
    let j = journey([imm, paid1, s2()], { paidZar: 25_000 })
    let cards = buildJourneyStreamCards(j, T(14))
    assert.deepEqual(cards.map((c) => c.kind), ['plan', 'progress'])
    assert.equal(cards[1]!.title, 'Part 3 is on its way.')
    assert.equal(cards[1]!.subtitle, '2 of 3 landed.')
    assert.equal(rows(cards[1]!).filter((x) => x.status === 'paid').length, 1, 'latest paid + open')

    const paid2 = {
      ...s2(),
      status: 'paid' as const,
      paidAmountZar: 25_000,
      paidAtMs: T(15, 10),
      payments: [{ eventId: 'p2', amountZar: 25_000, paidAtMs: T(15, 10) }],
    }
    j = journey([imm, paid1, paid2], { paidZar: 50_000, complete: true, completedAtMs: T(15, 10) })
    cards = buildJourneyStreamCards(j, T(16))
    assert.deepEqual(cards.map((c) => c.kind), ['plan', 'progress', 'all_paid'])
    assert.equal(cards[2]!.proofsTotal, 3)
    assert.match(cards[2]!.title, /All R.*50.*paid\./)
  })

  it('a moved slot gets exactly one reroute card that never changes afterwards', () => {
    const moved = slot({
      id: 's1',
      index: 1,
      plannedAmountZar: 15_000,
      originalPlannedAtMs: T(13),
      plannedAtMs: T(15),
      status: 'moved',
      moves: [{ fromMs: T(13), toMs: T(15), atMs: T(14, 5), eventId: 'journey-move-s1-1' }],
    })
    const j = journey([imm, moved, s2()])
    const early = buildJourneyStreamCards(j, T(14, 10))
    const late = buildJourneyStreamCards(j, T(18))
    assert.deepEqual(early.map((c) => c.kind), ['plan', 'reroute'])
    assert.deepEqual(late.map((c) => c.kind), ['plan', 'reroute'])
    const reroute = (cards: typeof early) => cards.find((c) => c.kind === 'reroute')!
    assert.equal(reroute(early).title, 'Part 2 moves to 15:00.')
    assert.deepEqual(reroute(early).groups, reroute(late).groups, 'rows frozen at the event')
    assert.equal(reroute(early).id, reroute(late).id)
    const [from, to] = reroute(early).groups.flatMap((g) => g.rows)
    assert.equal(from!.status, 'moved')
    assert.equal(from!.struckTimeLabel, '13:00')
    assert.equal(to!.status, 'pending')
    assert.equal(to!.timeLabel, '15:00')
    // The plan card (first) is a snapshot too once events exist: it still shows the original 13:00.
    assert.ok(rows(early[0]!).some((x) => x.timeLabel === '13:00'))
  })

  it('routes (version D): paid in full colour, open parts the whole expected route faint, ending at the payout bank; never Moza', () => {
    const none = buildJourneyStreamCards(journey([imm, s1()]), T(11))[0]!
    assert.ok(rows(none).every((r) => (r as unknown as { bankLogos: string[] }).bankLogos.length === 0), 'no bank, no tiles')

    const paid = (id: string, at: number) =>
      slot({
        id,
        index: 1,
        plannedAmountZar: 15_000,
        originalPlannedAtMs: at,
        status: 'paid',
        paidAmountZar: 15_000,
        paidAtMs: at + 5 * 60_000,
        payments: [{ eventId: `p-${id}`, amountZar: 15_000, paidAtMs: at + 5 * 60_000 }],
      })
    const j = journey([imm, paid('s1', T(13)), s2()], { payoutBankTag: 'ABSA ··5678' })
    const card = buildJourneyStreamCards(j, T(14))[0]!
    type R = { status: string; bankLogos: string[]; routePlus?: number; routeFaint?: boolean }
    const rs = rows(card) as unknown as R[]
    assert.ok(rs.some((r) => r.status === 'paid') && rs.some((r) => r.status !== 'paid'))
    for (const r of rs) {
      assert.ok(r.bankLogos.every((l) => !l.includes('moza')), 'Moza is never on a row')
      assert.equal(r.bankLogos.length + ((r.routePlus ?? 0) > 0 ? 1 : 0), 2, 'exactly two tiles')
      assert.equal(r.bankLogos[r.bankLogos.length - 1], '/assets/banks/bank-absa.png', 'ends at the payout bank')
      assert.ok((r.routePlus ?? 0) === 0 || ((r.routePlus ?? 0) >= 2 && (r.routePlus ?? 0) <= 9))
      assert.equal(r.routeFaint === true, r.status !== 'paid', 'only unpaid rows are faint')
    }
    // Stable: same record → same routes, again and again.
    assert.deepEqual(card.groups, buildJourneyStreamCards(j, T(14))[0]!.groups)
  })

  it('when a part is paid its row switches to the route it took (seeded by the same slot id)', () => {
    const open = slot({ id: 'sX', index: 1, plannedAmountZar: 15_000, originalPlannedAtMs: T(13) })
    const paid = slot({
      id: 'sX',
      index: 1,
      plannedAmountZar: 15_000,
      originalPlannedAtMs: T(13),
      status: 'paid',
      paidAmountZar: 15_000,
      paidAtMs: T(13, 5),
      payments: [{ eventId: 'pX', amountZar: 15_000, paidAtMs: T(13, 5) }],
    })
    const tag = { payoutBankTag: 'ABSA ··5678' }
    const row = (sl: JourneySlot, t: number, label: string) => {
      const cards = buildJourneyStreamCards(journey([imm, sl, s2()], tag), t)
      return rows(cards[cards.length - 1]!).find((r) => r.timeLabel === label) as unknown as {
        status: string
        bankLogos: string[]
        routePlus?: number
        routeFaint?: boolean
      }
    }
    const before = row(open, T(12), '13:00')
    const after = row(paid, T(14), '13:05')
    assert.equal(before.routeFaint, true)
    assert.equal(after.routeFaint, false)
    assert.equal(after.status, 'paid')
    assert.deepEqual(row(paid, T(15), '13:05'), { ...after }, 'paid route is stable')
  })

  it('a recorded source bank replaces the placeholder on the paid row (no invented +N)', () => {
    const paid = slot({
      id: 's1',
      index: 1,
      plannedAmountZar: 15_000,
      originalPlannedAtMs: T(13),
      status: 'paid',
      paidAmountZar: 15_000,
      paidAtMs: T(13, 5),
      payments: [{ eventId: 'p1', amountZar: 15_000, paidAtMs: T(13, 5) }],
      sourceBank: 'NEDBANK',
    })
    const j = journey([imm, paid, s2()], { payoutBankTag: 'ABSA ··5678' })
    const rs = rows(buildJourneyStreamCards(j, T(14)).find((c) => c.kind === 'progress')!) as unknown as {
      timeLabel: string
      bankLogos: string[]
      routePlus?: number
      routeFaint?: boolean
    }[]
    const r = rs.find((x) => x.timeLabel === '13:05')!
    assert.deepEqual(r.bankLogos, ['/assets/banks/bank-nedbank.png', '/assets/banks/bank-absa.png'])
    assert.equal(r.routePlus ?? 0, 0)
    assert.equal(r.routeFaint, false)
  })

  describe('multi-day pay-ins (a day is a 09:00 → 09:00 budget cycle)', () => {
    const paidSlot = (id: string, index: number, amt: number, d: number, h: number, m = 0) =>
      slot({
        id,
        index,
        plannedAmountZar: amt,
        originalPlannedAtMs: T(h, 0, d),
        status: 'paid',
        paidAmountZar: amt,
        paidAtMs: T(h, m, d),
        payments: [{ eventId: `p-${id}`, amountZar: amt, paidAtMs: T(h, m, d) }],
      })
    const openSlot = (id: string, index: number, amt: number, d: number, h: number) =>
      slot({ id, index, plannedAmountZar: amt, originalPlannedAtMs: T(h, 0, d) })
    const tag = { payoutBankTag: 'ABSA ··5678' }
    type Row = { status: string; timeLabel: string; foldParts?: string; amountLabel: string; bankLogos: string[] }
    const rws = (c: { groups: { label: string; rows: unknown[] }[] }) =>
      c.groups.map((g) => [g.label, g.rows as Row[]] as const)

    it('day 1: today in full, later days folded under "Next", landing day named', () => {
      const j = journey(
        [
          imm,
          paidSlot('s1', 1, 100_000, 16, 13, 5),
          openSlot('s2', 2, 200_000, 16, 15),
          openSlot('s3', 3, 300_000, 16, 17),
          openSlot('d1', 4, 400_000, 17, 9),
          openSlot('d2', 5, 500_000, 17, 11),
        ],
        tag
      )
      const card = buildJourneyStreamCards(j, T(14)).find((c) => c.kind === 'progress')!
      assert.equal(card.subtitle, '2 of 6 landed.', '"N parts over D days." is only on the first card')
      assert.equal(buildJourneyStreamCards(j, T(14))[0]!.subtitle, '6 parts over 2 days.')
      assert.equal(card.title, 'Part 3 is on its way.')
      assert.equal(card.timerLabel, 'All of it lands by')
      assert.equal(card.timerValue, 'Thu 11:00')
      const g = rws(card)
      assert.deepEqual(g.map(([l]) => l), ['Today', 'Next'])
      const today = g[0]![1]
      assert.deepEqual(today.map((r) => r.timeLabel), ['10:01', '13:05', '15:00', '17:00'], 'every part of today')
      assert.ok(today.every((r) => r.bankLogos.length > 0), 'route tiles on full rows')
      const next = g[1]![1]
      assert.equal(next.length, 1)
      assert.equal(next[0]!.timeLabel, 'Thu')
      assert.equal(next[0]!.foldParts, '2 parts')
      assert.match(next[0]!.amountLabel, /900/, 'day total from the record')
      assert.equal(next[0]!.amountLabel, 'R 900 000', 'rows show the full amount')
      assert.match(String((next[0] as { amountFull?: string }).amountFull).replace(/\s/g, ''), /^R900000$/, 'full amount for the tap')
      assert.equal(next[0]!.bankLogos.length, 0, 'no tiles on folded rows')
      assert.equal(next[0]!.status, 'pending')
    })

    it('at 09:00 the card rolls over: yesterday folds to one ticked row, today opens', () => {
      const j = journey(
        [
          imm,
          paidSlot('s1', 1, 100_000, 16, 13, 5),
          paidSlot('s2', 2, 200_000, 16, 15, 5),
          paidSlot('s3', 3, 300_000, 16, 17, 5),
          openSlot('d1', 4, 400_000, 17, 9),
          openSlot('d2', 5, 500_000, 17, 11),
        ],
        tag
      )
      // 09:30 on day 2, nothing paid yet today: the rollover card exists on its own.
      const cards = buildJourneyStreamCards(j, T(9, 30, 17))
      const day = cards[cards.length - 1]!
      assert.equal(day.title, 'Day 2 is on its way.')
      assert.equal(day.subtitle, '4 of 6 landed.')
      const g = rws(day)
      assert.deepEqual(g.map(([l]) => l), ['Earlier', 'Today'])
      assert.equal(g[0]![1][0]!.status, 'paid')
      assert.equal(g[0]![1][0]!.timeLabel, 'Wed')
      assert.equal(g[0]![1][0]!.foldParts, '4 parts')
      assert.deepEqual(g[1]![1].map((r) => r.timeLabel), ['09:00', '11:00'])
      assert.equal(g[1]![1][0]!.status, 'active')
      // Before 09:00 there is no day-2 card yet.
      const before = buildJourneyStreamCards(j, T(8, 59, 17))
      assert.ok(!before.some((c) => c.title.startsWith('Day 2')))
      // A day-2 payment: its card also leads with Day 2.
      const j2 = journey(
        [
          imm,
          paidSlot('s1', 1, 100_000, 16, 13, 5),
          paidSlot('s2', 2, 200_000, 16, 15, 5),
          paidSlot('s3', 3, 300_000, 16, 17, 5),
          paidSlot('d1', 4, 400_000, 17, 9, 12),
          openSlot('d2', 5, 500_000, 17, 11),
        ],
        tag
      )
      const last = buildJourneyStreamCards(j2, T(10, 0, 17)).at(-1)!
      assert.equal(last.title, 'Day 2 is on its way.')
      assert.equal(last.subtitle, '5 of 6 landed.')
      assert.equal(last.timerLabel, 'All of it lands in', 'lands today: hours kept')
    })

    it('completion lists one ticked row per day', () => {
      const j = journey(
        [
          imm,
          paidSlot('s1', 1, 100_000, 16, 13, 5),
          paidSlot('d1', 2, 400_000, 17, 9, 12),
          paidSlot('d2', 3, 500_000, 17, 11, 7),
        ],
        { ...tag, complete: true, completedAtMs: T(11, 7, 17) }
      )
      const done = buildJourneyStreamCards(j, T(12, 0, 17)).at(-1)!
      assert.equal(done.kind, 'all_paid')
      assert.equal(done.subtitle, '4 parts over 2 days · Thu 11:07')
      assert.equal(rws(done)[0]![0], 'Earlier')
      const rowsByDay = rws(done)[0]![1]
      assert.deepEqual(rowsByDay.map((r) => [r.timeLabel, r.foldParts, r.status]), [
        ['Wed', '2 parts', 'paid'],
        ['Thu', '2 parts', 'paid'],
      ])
    })

    it('a pay-in that fits in one day is unchanged', () => {
      const j = journey([imm, paidSlot('s1', 1, 15_000, 16, 13, 5), openSlot('s2', 2, 25_000, 16, 15)], tag)
      const card = buildJourneyStreamCards(j, T(14)).find((c) => c.kind === 'progress')!
      assert.equal(card.subtitle, '2 of 3 landed.')
      assert.equal(card.timerLabel, 'All of it lands in')
      assert.ok(card.groups.every((g) => ['Today'].includes(g.label)))
    })
  })

  it('no journey yet: "planning", with no times', () => {
    const c = buildPlanningCard('p1')
    assert.equal(c.title, 'Planning the rest.')
    assert.deepEqual(c.groups, [])
    assert.ok(!/\d{2}:\d{2}/.test(`${c.title}${c.subtitle}${c.timerValue}`))
    assert.equal(journeyPartOneMeta(null).celebrationLine, 'Part 1 · planning the rest')
  })

  it('part-1 line shows the real next time', () => {
    const j = journey([imm, s1(), s2()])
    assert.equal(journeyPartOneMeta(j, T(11)).celebrationLine, 'Part 1 of 3 · next at 13:00')
  })

  it('matches a payout to its journey by recorded event, then by reference — never by guess', () => {
    const j = journey([{ ...imm }, s1()])
    const other = journey([s2()], { journeyId: 'OTHER', paymentReference: 'WOLFOTHER9999', slots: [s2()] })
    assert.equal(findJourneyForPayout([other, j], { id: 'p0' })?.journeyId, 'REF1')
    assert.equal(
      findJourneyForPayout([other, j], { id: 'unknown', paymentReference: 'WOLFMOZA20261216123', paidAtMs: T(10, 1) })
        ?.journeyId,
      'REF1'
    )
    assert.equal(findJourneyForPayout([other, j], { id: 'unknown' }), null)
    // Record-mode journeys are found too (callers check `mode`): they are the shadow
    // record of a pay-in that finished on the earlier flow, and are never rendered.
    assert.equal(findJourneyForPayout([{ ...j, mode: 'record' }], { id: 'p0' })?.mode, 'record')
  })

  it('journeyFromDoc tolerates a partial doc', () => {
    const j = journeyFromDoc('X', { slots: [{ id: 'a', plannedAmountZar: 5 }], mode: 'live' })
    assert.equal(j.slots[0]!.status, 'planned')
    assert.equal(j.slots[0]!.payments.length, 0)
    assert.equal(j.mode, 'live')
  })

  it('part-1 line names the next later part, never the immediate slot (09:00)', () => {
    // The record has not caught up with the paid post yet: immediate still "due" at 09:00.
    const lagging = journey([{ ...imm, status: 'due', paidAtMs: null, paidAmountZar: 0, payments: [] }, s1(), s2()])
    const asOfPost = journeyWithHostPaid(lagging, { id: 'p0', paidAtMs: T(10, 59), amountZar: 10_000 })
    assert.equal(journeyPartOneMeta(asOfPost, T(11)).celebrationLine, 'Part 1 of 3 · next at 13:00')
    assert.equal(journeyPartOneMeta(lagging, T(11)).celebrationLine, 'Part 1 of 3 · next at 13:00')
  })

  it('the immediate part shows paid with its real time, not pending at its slot time', () => {
    const lagging = journey([{ ...imm, status: 'due', paidAtMs: null, paidAmountZar: 0, payments: [] }, s1()])
    const asOfPost = journeyWithHostPaid(lagging, { id: 'p0', paidAtMs: T(10, 59), amountZar: 10_000 })
    const card = buildJourneyStreamCards(asOfPost, T(11))[0]!
    const first = rows(card)[0]!
    assert.equal(first.status, 'paid')
    assert.equal(first.timeLabel, '10:59')
  })

  it('every pay-in owns its stream: two pay-ins that share one payment reference do not merge', () => {
    const ref = 'WOLFMOZA20261216639'
    const mk = (id: string, eventId: string, paidAt: number, acceptedAt: number) =>
      journey(
        [
          {
            ...imm,
            id: `${id}-imm`,
            payments: [{ eventId, amountZar: 10_000, paidAtMs: paidAt }],
            paidAtMs: paidAt,
          },
          slot({ id: `${id}-s1`, index: 1, plannedAmountZar: 50_000, originalPlannedAtMs: T(13) }),
        ],
        { journeyId: id, paymentReference: ref, acceptedAtMs: acceptedAt }
      )
    const j1 = mk('J1', 'e1', T(9, 55), T(9, 54))
    const j2 = mk('J2', 'e2', T(10, 59), T(10, 58))
    const ev = (id: string, at: number, extra: Partial<ActivityItem> = {}) =>
      ({
        id,
        routingAction: 'payout_confirmed',
        paymentReference: ref,
        payoutPaidAtMs: at,
        createdAt: at,
        title: 'paid',
        ...extra,
      }) as unknown as ActivityItem
    const e1 = ev('e1', T(9, 55))
    const e2 = ev('e2', T(10, 59))
    const feed = [e1, e2]
    const journeys = [j1, j2]
    assert.equal(journeyRoleFor(journeys, e1)?.journey.journeyId, 'J1')
    assert.equal(journeyRoleFor(journeys, e2)?.journey.journeyId, 'J2')
    assert.equal(journeyRoleFor(journeys, e2)?.role, 'host')
    // Both are hosts; neither is absorbed into the other's stream.
    assert.equal(isMultiPartPart1PaidOut(e1, feed, journeys), true)
    assert.equal(isMultiPartPart1PaidOut(e2, feed, journeys), true)
    assert.equal(isAbsorbedIntoMultipartStream(e1, feed, journeys), false)
    assert.equal(isAbsorbedIntoMultipartStream(e2, feed, journeys), false)
    // A later part of J2 lives in J2's stream only.
    const later = {
      id: 'later',
      routingAction: 'daily_liquid_zar_payout',
      journeyId: 'J2',
      createdAt: T(13, 5),
      title: 'x',
    } as unknown as ActivityItem
    assert.equal(isAbsorbedIntoMultipartStream(later, [...feed, later], journeys), true)
    // Before the journeys load nothing is claimed.
    assert.equal(journeyRoleFor([], e2), null)
  })

  it('a pay-in of one part (10 000 or less) is its own single post, never absorbed', () => {
    const single = journey([{ ...imm, id: 'only-imm' }], { journeyId: 'S1' })
    const e = {
      id: 'p0',
      routingAction: 'payout_confirmed',
      paymentReference: single.paymentReference,
      payoutPaidAtMs: T(10, 1),
      createdAt: T(10, 1),
      title: 'paid',
    } as unknown as ActivityItem
    assert.equal(journeyRoleFor([single], e)?.role, 'host')
    assert.equal(isMultiPartPart1PaidOut(e, [e], [single]), false)
    assert.equal(isAbsorbedIntoMultipartStream(e, [e], [single]), false)
  })
})
