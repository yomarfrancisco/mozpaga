import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sastParts, sastToUtcMs } from '../routing/routingTime'
import { liquidCycleKeyAt } from './liquidZarCycle'
import {
  CYCLE_MS,
  DAILY_PAYOUT_BUDGET_ZAR,
  MIN_SLOT_ZAR,
  PAYOUT_RELEASE_TIMES_SAST,
  allocatePayout,
  cycleKeyAt,
  cycleStartMs,
  flipDueSlots,
  moveSlot,
  nextReleaseAfter,
  planPayoutJourney,
  releaseNextAtFor,
  summarizeJourney,
  toCents,
  type JourneyPlan,
  type JourneySlot,
} from './payoutJourneyPlan'

const FULL = (n = 6) => new Array(n).fill(DAILY_PAYOUT_BUDGET_ZAR)
// Wed 16 Dec 2026 10:00 SAST — an hour into the cycle that opened at 09:00.
const T_10_00 = sastToUtcMs(2026, 12, 16, 10, 0, 0)
const T_08_55 = sastToUtcMs(2026, 12, 16, 8, 55, 0)

function plan(totalZar: number, nowMs = T_10_00, remaining = FULL(), journeyId = 'REF1'): JourneyPlan {
  return planPayoutJourney({ journeyId, totalZar, nowMs, remainingBudgetZar: remaining })
}

const sumPlanned = (p: JourneyPlan) =>
  p.slots.reduce((s, x) => s + toCents(x.plannedAmountZar), 0) / 100
const sumCommitted = (p: JourneyPlan) =>
  p.cycleCommitments.reduce((s, c) => s + toCents(c.committedZar), 0) / 100

/** "HH:MM" SAST of an instant. */
function hhmm(ms: number): string {
  const p = sastParts(ms)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

function assertInvariants(p: JourneyPlan, nowMs: number) {
  assert.equal(sumPlanned(p), p.totalZar - p.unplacedZar)
  assert.equal(sumCommitted(p), sumPlanned(p), 'budget committed equals what is planned')
  assert.equal(new Set(p.slots.map((s) => s.id)).size, p.slots.length)
  const small = p.slots.filter((s) => s.kind === 'slot' && s.plannedAmountZar < MIN_SLOT_ZAR)
  assert.ok(small.length <= 1, 'at most one sub-R1000 slot')
  if (small.length) {
    const last = [...p.slots].filter((s) => s.kind === 'slot').sort((a, b) => b.plannedAtMs - a.plannedAtMs)[0]
    assert.equal(small[0]!.id, last!.id, 'the sub-R1000 slot is the final one')
  }
  const seen = new Set<number>()
  for (const s of p.slots) {
    assert.ok(s.plannedAtMs >= nowMs || s.kind === 'immediate')
    assert.equal(s.originalPlannedAtMs, s.plannedAtMs)
    assert.equal(s.paidAmountZar, 0)
    assert.deepEqual(s.payments, [])
    // Slots only ever sit on the fixed release times.
    assert.ok(PAYOUT_RELEASE_TIMES_SAST.includes(hhmm(s.plannedAtMs)), `release time ${hhmm(s.plannedAtMs)}`)
    assert.equal(cycleKeyAt(s.plannedAtMs), s.cycleKey)
    // One slot per release time.
    assert.ok(!seen.has(s.plannedAtMs), 'one slot per release time')
    seen.add(s.plannedAtMs)
  }
  for (const c of p.cycleCommitments) {
    assert.ok(c.committedZar <= c.budgetRemainingBeforeZar + 0.001)
    assert.ok(c.committedZar <= DAILY_PAYOUT_BUDGET_ZAR)
  }
}

describe('payout journey plan', () => {
  it('cycle key matches the existing liquid cycle key', () => {
    for (const t of [
      sastToUtcMs(2026, 12, 16, 8, 59, 59),
      sastToUtcMs(2026, 12, 16, 9, 0, 0),
      sastToUtcMs(2026, 12, 16, 23, 59, 0),
      sastToUtcMs(2027, 1, 1, 0, 30, 0),
    ]) {
      assert.equal(cycleKeyAt(t), liquidCycleKeyAt(t))
    }
  })

  it('R500: one immediate payout, nothing else', () => {
    const p = plan(500)
    assert.equal(p.immediateZar, 500)
    assert.equal(p.slots.length, 1)
    assert.equal(p.slots[0]!.kind, 'immediate')
    assert.equal(p.slots[0]!.status, 'due')
    assert.equal(p.slots[0]!.plannedAtMs, cycleStartMs(T_10_00), 'immediate sits on the cycle open')
    assert.deepEqual(p.cycleCommitments.map((c) => [c.cycleKey, c.committedZar]), [['2026-12-16', 500]])
    assertInvariants(p, T_10_00)
  })

  it('R10,000 (the boundary): still one immediate payout', () => {
    const p = plan(10_000)
    assert.equal(p.immediateZar, 10_000)
    assert.equal(p.slots.length, 1)
    assertInvariants(p, T_10_00)
  })

  it('R10,500: R10k immediately + a single R500 leftover slot', () => {
    const p = plan(10_500)
    assert.equal(p.immediateZar, 10_000)
    assert.equal(p.slots.length, 2)
    assert.equal(p.slots[1]!.plannedAmountZar, 500)
    assert.ok(p.slots[1]!.plannedAtMs > T_10_00)
    assert.equal(p.slots[1]!.cycleKey, '2026-12-16')
    assertInvariants(p, T_10_00)
  })

  it('R100k: R10k immediately, R90k in random slots ≥ R1000 before 09:00', () => {
    const p = plan(100_000)
    assert.equal(p.immediateZar, 10_000)
    const rest = p.slots.filter((s) => s.kind === 'slot')
    assert.ok(rest.length >= 1)
    assert.ok(rest.every((s) => s.plannedAmountZar >= MIN_SLOT_ZAR))
    assert.equal(rest.reduce((s, x) => s + toCents(x.plannedAmountZar), 0) / 100, 90_000)
    assert.ok(rest.every((s) => s.cycleKey === '2026-12-16'))
    assert.ok(rest.every((s) => s.plannedAtMs > T_10_00))
    assert.deepEqual(p.cycleCommitments.map((c) => c.committedZar), [100_000])
    assertInvariants(p, T_10_00)
  })

  it('R2m fits inside the current cycle', () => {
    const p = plan(2_000_000)
    assert.equal(p.immediateZar, 10_000)
    assert.deepEqual(p.cycleCommitments.map((c) => c.committedZar), [2_000_000])
    assertInvariants(p, T_10_00)
  })

  it('R20m: current cycle takes what is left of R10m, the rest rolls to the next cycle', () => {
    const p = plan(20_000_000)
    assert.equal(p.immediateZar, 10_000)
    assert.deepEqual(
      p.cycleCommitments.map((c) => [c.cycleKey, c.committedZar]),
      [
        ['2026-12-16', 10_000_000],
        ['2026-12-17', 10_000_000],
      ]
    )
    // Rolled money starts as soon as the new cycle opens (09:00).
    const rolled = p.slots.filter((s) => s.cycleKey === '2026-12-17')
    assert.equal(Math.min(...rolled.map((s) => s.plannedAtMs)), sastToUtcMs(2026, 12, 17, 9, 0, 0))
    assert.equal(p.unplacedZar, 0)
    assertInvariants(p, T_10_00)
  })

  it('R100k at 08:55: R10k now (old cycle), no time left, the rest rolls to 09:00', () => {
    const p = plan(100_000, T_08_55)
    assert.equal(p.immediateZar, 10_000)
    const imm = p.slots.find((s) => s.kind === 'immediate')!
    assert.equal(imm.cycleKey, '2026-12-15')
    const rest = p.slots.filter((s) => s.kind === 'slot')
    assert.ok(rest.every((s) => s.cycleKey === '2026-12-16'))
    assert.equal(Math.min(...rest.map((s) => s.plannedAtMs)), sastToUtcMs(2026, 12, 16, 9, 0, 0))
    assert.deepEqual(
      p.cycleCommitments.map((c) => [c.cycleKey, c.committedZar]),
      [
        ['2026-12-15', 10_000],
        ['2026-12-16', 90_000],
      ]
    )
    assertInvariants(p, T_08_55)
  })

  it('small pay-in when today is fully committed: nothing now, whole amount at next 09:00', () => {
    const p = plan(500, T_10_00, [0, ...FULL(5)])
    assert.equal(p.immediateZar, 0)
    assert.equal(p.slots.length, 1)
    assert.equal(p.slots[0]!.kind, 'slot')
    assert.equal(p.slots[0]!.plannedAmountZar, 500)
    assert.equal(p.slots[0]!.plannedAtMs, sastToUtcMs(2026, 12, 17, 9, 0, 0))
    assert.deepEqual(p.cycleCommitments.map((c) => [c.cycleKey, c.committedZar]), [['2026-12-17', 500]])
    assertInvariants(p, T_10_00)
  })

  it('partial budget left today: immediate is capped, the shortfall rolls', () => {
    const p = plan(10_000, T_10_00, [4_000, ...FULL(5)])
    assert.equal(p.immediateZar, 4_000)
    assert.equal(sumPlanned(p), 10_000)
    assert.deepEqual(p.cycleCommitments.map((c) => c.committedZar), [4_000, 6_000])
    assertInvariants(p, T_10_00)
  })

  it('budget scraps under R1000 do not become slots; they roll on', () => {
    const p = plan(50_000, T_10_00, [10_000 + 600, ...FULL(5)])
    // immediate takes R10k, R600 left today is too small to be a slot.
    assert.deepEqual(p.cycleCommitments.map((c) => [c.cycleKey, c.committedZar]), [
      ['2026-12-16', 10_000],
      ['2026-12-17', 40_000],
    ])
    assertInvariants(p, T_10_00)
  })

  it('spills over several cycles when budgets are nearly gone', () => {
    const p = plan(30_000, T_10_00, [10_000, 0, 0, 12_000, ...FULL(3)])
    assert.deepEqual(p.cycleCommitments.map((c) => c.committedZar), [10_000, 12_000, 8_000])
    assertInvariants(p, T_10_00)
  })

  it('asks for more cycles instead of dropping money', () => {
    const p = plan(25_000_000, T_10_00, FULL(2))
    assert.equal(p.needsMoreCycles, true)
    assert.ok(p.unplacedZar > 0)
    const q = plan(25_000_000, T_10_00, FULL(6))
    assert.equal(q.needsMoreCycles, false)
    assert.equal(q.unplacedZar, 0)
    assert.equal(sumPlanned(q), 25_000_000)
    // Same seed → the shared prefix of the plan is identical.
    assert.deepEqual(q.slots.slice(0, p.slots.length), p.slots)
  })

  it('is deterministic for the same journey, and differs across journeys', () => {
    assert.deepEqual(plan(100_000), plan(100_000))
    const other = plan(100_000, T_10_00, FULL(), 'REF2')
    assert.notDeepEqual(
      plan(100_000).slots.map((s) => s.plannedAmountZar),
      other.slots.map((s) => s.plannedAmountZar)
    )
  })

  it('holds invariants across many random-ish totals and clock times', () => {
    for (let i = 0; i < 300; i++) {
      const total = Math.round((500 + ((i * 7919) % 400) * 25_000 + (i % 13) * 137.31) * 100) / 100
      const now = T_10_00 + ((i * 3_137) % (23 * 60)) * 60_000
      const remaining = FULL(8).map((v, k) => (k === 0 ? ((i * 104_729) % 11) * 1_000_000 : v))
      const p = plan(total, now, remaining, `R${i}`)
      assert.equal(p.unplacedZar, 0, `total ${total}`)
      assertInvariants(p, now)
    }
  })

  it('slots sit only on the release times (09/11/13/15/17), later ones after now', () => {
    const p = plan(100_000)
    const hours = p.slots.filter((x) => x.kind === 'slot').map((x) => hhmm(x.plannedAtMs))
    assert.ok(hours.every((h) => ['11:00', '13:00', '15:00', '17:00'].includes(h)), hours.join(','))
    const imm = p.slots.find((x) => x.kind === 'immediate')!
    assert.equal(hhmm(imm.plannedAtMs), '09:00')
  })

  it('records slot state without dropping anything', () => {
    const p = plan(100_000)
    const slots = p.slots
    const later = Math.max(...slots.map((s) => s.plannedAtMs)) + 1
    const flipped = flipDueSlots(slots, later)
    assert.equal(flipped.length, slots.length)
    assert.ok(flipped.every((s) => s.status === 'due'))

    const target = slots[1]!
    const to = nextReleaseAfter(target.plannedAtMs + 60 * 60_000)
    const moved = moveSlot(target, to, T_10_00, 'evt-1')
    assert.equal(moved.status, 'moved')
    assert.equal(moved.originalPlannedAtMs, target.plannedAtMs)
    assert.equal(moved.plannedAtMs, to)
    assert.deepEqual(moved.moves, [{ fromMs: target.plannedAtMs, toMs: to, atMs: T_10_00, eventId: 'evt-1' }])
    assert.equal(moved.instructedAtMs, null)
  })

  it('next release time is strictly after, rolling into the next day', () => {
    assert.equal(hhmm(nextReleaseAfter(sastToUtcMs(2026, 12, 16, 11, 0, 0))), '13:00')
    assert.equal(hhmm(nextReleaseAfter(sastToUtcMs(2026, 12, 16, 12, 5, 0))), '13:00')
    const night = nextReleaseAfter(sastToUtcMs(2026, 12, 16, 17, 0, 0))
    assert.equal(night, sastToUtcMs(2026, 12, 17, 9, 0, 0))
    assert.equal(nextReleaseAfter(sastToUtcMs(2026, 12, 16, 3, 0, 0)), sastToUtcMs(2026, 12, 16, 9, 0, 0))
  })

  it('release desk only watches ops slots, not the immediate part', () => {
    const p = plan(100_000)
    const next = releaseNextAtFor(p.slots)!
    assert.equal(next, Math.min(...p.slots.filter((s) => s.kind === 'slot').map((s) => s.plannedAtMs)))
    assert.equal(releaseNextAtFor([p.slots[0]!]), null)
  })

  describe('real payouts fill slots in order', () => {
    // A plan with several slots, so partial fills are exercised.
    const base = (() => {
      for (let i = 0; i < 200; i++) {
        const p = plan(100_000, T_10_00, FULL(), `FILL${i}`)
        if (p.slots.length >= 4) return p
      }
      throw new Error('no multi-slot plan found')
    })()
    const pay = (slots: JourneySlot[], eventId: string, amountZar: number, paidAtMs = T_10_00) =>
      allocatePayout(slots, { eventId, amountZar, paidAtMs })

    it('one payout of R10k pays the immediate slot only', () => {
      const a = pay(base.slots, 'e1', 10_000)
      assert.deepEqual(a.applied.map((x) => [x.slotId, x.amountZar, x.ahead]), [[base.slots[0]!.id, 10_000, false]])
      assert.equal(a.slots[0]!.status, 'paid')
      assert.equal(a.excessZar, 0)
      const s = summarizeJourney(a.slots, 100_000)
      assert.equal(s.paidZar, 10_000)
      assert.equal(s.complete, false)
    })

    it('a payout spanning slots fills earliest first and can leave one partly paid', () => {
      const first = base.slots[1]!.plannedAmountZar
      const a = pay(base.slots, 'e2', 10_000 + first + 100)
      assert.equal(a.slots[0]!.status, 'paid')
      assert.equal(a.slots[1]!.status, 'paid')
      assert.equal(a.slots[2]!.paidAmountZar, 100)
      assert.notEqual(a.slots[2]!.status, 'paid')
      assert.ok(a.applied.slice(1).every((x) => x.ahead), 'future slots are paid ahead of plan')
      const b = pay(a.slots, 'e3', a.slots[2]!.plannedAmountZar - 100)
      assert.equal(b.slots[2]!.status, 'paid')
      assert.equal(b.slots[2]!.payments.length, 2)
    })

    it('the whole R100k in one payout completes the journey; record paid = real paid', () => {
      const a = pay(base.slots, 'e4', 100_000)
      const s = summarizeJourney(a.slots, 100_000)
      assert.equal(s.complete, true)
      assert.equal(s.paidZar, 100_000)
      assert.equal(s.nextSlotAtMs, null)
    })

    it('over-payment is reported, never absorbed', () => {
      const a = pay(base.slots, 'e5', 100_250)
      assert.equal(a.excessZar, 250)
      assert.equal(summarizeJourney(a.slots, 100_000).paidZar, 100_000)
    })

    it('complete only when ALL slots are paid', () => {
      const a = pay(base.slots, 'e6', 99_999)
      assert.equal(summarizeJourney(a.slots, 100_000).complete, false)
    })

    it('kinds filter keeps legacy payouts off the ops slots', () => {
      const a = allocatePayout(base.slots, { eventId: 'e7', amountZar: 50_000, paidAtMs: T_10_00 }, { kinds: ['immediate'] })
      assert.equal(a.slots.filter((s) => s.status === 'paid').length, 1)
      assert.equal(a.excessZar, 40_000)
    })
  })

  it('cycle length is one day', () => {
    assert.equal(CYCLE_MS, 86_400_000)
    assert.equal(cycleStartMs(T_10_00), sastToUtcMs(2026, 12, 16, 9, 0, 0))
  })
})
