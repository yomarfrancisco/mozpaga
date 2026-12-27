/**
 * Payout journey stage 1 — Firestore emulator checks.
 *
 * Runs the REAL existing payout code (handleCashMznCredit → confirmFirstPayout,
 * payoutLiquidZarForUser) against the emulator and checks the journey record
 * beside it.
 *
 *   JAVA_HOME=… npm run test:payout-journey:emulator
 *
 * Optional, to prove the existing system is untouched:
 *   LEGACY_BASELINE_SRC=/path/to/functions/src-at-HEAD  (code WITHOUT the hooks)
 * The first-funding scenarios are then run against both trees and the whole
 * database (minus the new journey collections) is diffed.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { after, before, describe, it } from 'node:test'
import * as admin from 'firebase-admin'
import { sastParts, sastToUtcMs } from '../routing/routingTime'
import { MZN_ZAR_API_RATE_AT_CALIBRATION, MZN_ZAR_MARKUP } from '../fx/quotedMznZar'

const PROJECT = 'demo-gob-journey'
const REAL_FETCH = globalThis.fetch
const SELL_RATE = MZN_ZAR_API_RATE_AT_CALIBRATION * MZN_ZAR_MARKUP

// Deterministic corridor rate, and nothing can reach the network (FX, email).
globalThis.fetch = (async (input: unknown) => {
  const url = String(input)
  if (url.includes('localhost') || url.includes('127.0.0.1')) {
    return REAL_FETCH(input as never)
  }
  throw new Error('network disabled in emulator test')
}) as typeof fetch
console.warn = () => undefined

process.env.GCLOUD_PROJECT = PROJECT
if (!admin.apps.length) {
  admin.initializeApp({ projectId: PROJECT })
  // Same setting functions/src/index.ts applies in production.
  admin.firestore().settings({ ignoreUndefinedProperties: true })
}
const db = () => admin.firestore()

const SRC_ROOT = path.resolve(__dirname, '..')
const LEGACY_ROOT = process.env.LEGACY_SRC_ROOT ? path.resolve(process.env.LEGACY_SRC_ROOT) : SRC_ROOT
const SNAPSHOT_ONLY = process.env.SNAPSHOT_ONLY === '1'

const NEW_COLLECTIONS = ['payoutJourneys', 'payoutBudgets', 'payoutJourneyFlags', 'payoutJourneySwitch', 'mznCreditClaims']

type LegacyFlow = typeof import('./firstPayoutFlow')
type LegacyCycle = typeof import('./liquidZarCycle')
let flow: LegacyFlow
let cycle: LegacyCycle
let journey: typeof import('./payoutJourney')
let plan: typeof import('./payoutJourneyPlan')

// ── helpers ──────────────────────────────────────────────────────────────────

async function clearDb(): Promise<void> {
  const host = process.env.FIRESTORE_EMULATOR_HOST
  const res = await REAL_FETCH(
    `http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: 'DELETE' }
  )
  assert.equal(res.status, 200)
}

const mznFor = (zar: number) => Math.round(zar * SELL_RATE * 100) / 100

async function seedUser(userId: string, reference: string | null, mznBalance = 0): Promise<void> {
  const u = db().collection('users').doc(userId)
  // These are the record-only (stage 1) checks: the journey is the default for everyone
  // now, so these users are explicitly switched OFF — the earlier flow plus the shadow
  // record, which is also what the whole-DB baseline diff compares.
  await db().collection('payoutJourneySwitch').doc(userId).set({ enabled: false })
  await u.set({
    uid: userId,
    handle: userId,
    linkedBanks: [
      {
        bankName: 'FNB',
        accountHolderName: 'Journey Test',
        accountNumber: '62812345678',
        country: 'ZA',
        isDefault: true,
      },
    ],
  })
  await u.collection('wallets').doc('cashMZN').set({
    walletId: 'cashMZN',
    kind: 'cash',
    displayCurrency: 'MZN',
    fiatBalance: mznBalance,
    usdtBalance: 0,
  })
  await u.collection('wallets').doc('cashZAR').set({
    walletId: 'cashZAR',
    kind: 'cash',
    displayCurrency: 'ZAR',
    fiatBalance: 0,
    usdtBalance: 0,
  })
  if (reference) {
    await u.collection('activityEvents').doc(`welcome-fund-mzn-${userId}`).set({
      id: `welcome-fund-mzn-${userId}`,
      routingAction: 'fund_intro',
      paymentReference: reference,
      createdAt: admin.firestore.Timestamp.now(),
    })
  }
}

async function realPayouts(userId: string) {
  const snap = await db().collection('users').doc(userId).collection('activityEvents').get()
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
    .filter(
      (e) =>
        (e as { routingAction?: string }).routingAction === 'payout_confirmed' ||
        ((e as { routingAction?: string }).routingAction === 'daily_liquid_zar_payout' &&
          (e as { payoutScheduled?: boolean }).payoutScheduled !== true)
    ) as Array<{ id: string; amountValue: number; payoutPaidAtMs: number }>
}

async function getJourney(id: string) {
  const snap = await db().collection('payoutJourneys').doc(id).get()
  assert.ok(snap.exists, `journey ${id} exists`)
  return snap.data() as import('./payoutJourney').PayoutJourney
}

const cents = (n: number) => Math.round(n * 100)
const sum = (xs: number[]) => xs.reduce((s, x) => s + cents(x), 0) / 100

async function fundFirst(userId: string, reference: string, zar: number) {
  const mzn = mznFor(zar)
  await seedUser(userId, reference, mzn)
  const result = await flow.handleCashMznCredit({
    userId,
    deltaMzn: mzn,
    afterBalanceMzn: mzn,
    creditKey: `credit-${userId}`,
  })
  return { mzn, result }
}

// ── whole-database snapshot (for the "existing system unchanged" diff) ───────

/** Remove run-dependent noise: clocks, long ids, random transfer refs. */
function scrub(text: string): string {
  if (/^[A-Za-z0-9]{20}$/.test(text)) return '<auto>'
  return text
    .replace(/\d{10,}/g, '<n>')
    .replace(/ref \.\.\d+/g, 'ref ..<r>')
    .replace(/\b\d{2}:\d{2}\b/g, '<hh:mm>')
}

function normalize(value: unknown, key = ''): unknown {
  if (value && typeof value === 'object' && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return '<ts>'
  }
  if (Array.isArray(value)) return value.map((v) => normalize(v))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(value as object).sort()) {
      if (/(Ms|At|AtMs)$/.test(k) || k === 'creditKey') {
        out[k] = '<t>'
        continue
      }
      out[k] = normalize((value as Record<string, unknown>)[k], k)
    }
    return out
  }
  if (typeof value === 'string') return scrub(value)
  void key
  return value
}

function diffLeaves(a: unknown, b: unknown, at = ''): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return []
  const isObj = (v: unknown) => v && typeof v === 'object'
  if (!isObj(a) || !isObj(b)) return [`${at}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`]
  const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)])
  return [...keys].flatMap((k) =>
    diffLeaves((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}/${k}`)
  )
}

const CONTENT_FREE = new Set([
  'routing_plan',
  'liquid_now',
  'liquidity_queue_residual',
  'mzn_received_daily',
])

async function dumpLegacyState(): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {}
  const walk = async (col: FirebaseFirestore.CollectionReference, prefix: string) => {
    const snap = await col.get()
    for (const doc of snap.docs) {
      const id = /^[A-Za-z0-9]{20}$/.test(doc.id) ? '<auto>' : doc.id
      const p = scrub(`${prefix}${col.id}/${id}`)
      let data = doc.data() as Record<string, unknown>
      // Plan / notice cards embed clock-relative copy and a per-minute seeded
      // split — compare only that they exist, not their wording.
      if (typeof data.routingAction === 'string' && CONTENT_FREE.has(data.routingAction)) {
        data = { routingAction: data.routingAction, amountValue: data.amountValue }
      }
      out[p] = normalize(data)
      for (const sub of await doc.ref.listCollections()) await walk(sub, `${p}/`)
    }
  }
  for (const col of await db().listCollections()) {
    if (NEW_COLLECTIONS.includes(col.id)) continue
    await walk(col, '')
  }
  return out
}

const FIRST_FUNDINGS: Array<[string, number]> = [
  ['R500', 500],
  ['R10k', 10_000],
  ['R10,500', 10_500],
  ['R100k', 100_000],
  ['R2m', 2_000_000],
  ['R20m', 20_000_000],
]

async function runFirstFundingsForSnapshot(): Promise<Record<string, unknown>> {
  const all: Record<string, unknown> = {}
  for (const [label, zar] of FIRST_FUNDINGS) {
    await clearDb()
    const userId = `u-snap-${label.replace(/\W/g, '')}`
    await fundFirst(userId, `SNAPREF${label.replace(/\W/g, '')}2026`, zar)
    all[label] = await dumpLegacyState()
  }
  return all
}

// ── tests ────────────────────────────────────────────────────────────────────

before(async () => {
  flow = await import(path.join(LEGACY_ROOT, 'treasury/firstPayoutFlow'))
  cycle = await import(path.join(LEGACY_ROOT, 'treasury/liquidZarCycle'))
  if (!SNAPSHOT_ONLY) {
    journey = await import('./payoutJourney')
    plan = await import('./payoutJourneyPlan')
  }
})

after(async () => {
  await db().terminate().catch(() => undefined)
})

if (SNAPSHOT_ONLY) {
  describe('legacy snapshot', () => {
    it('writes the normalized legacy state', async () => {
      const out = process.env.SNAPSHOT_OUT
      assert.ok(out, 'SNAPSHOT_OUT required')
      fs.writeFileSync(out, JSON.stringify(await runFirstFundingsForSnapshot(), null, 1))
    })
  })
} else {
  describe('payout journey (emulator, real payout code)', () => {
    for (const [label, zar] of FIRST_FUNDINGS) {
      it(`first funding ${label}: record's paid amounts equal the real payout events`, async () => {
        await clearDb()
        const userId = `u-${label.replace(/\W/g, '')}`
        const ref = `WOLFMOZA${label.replace(/\W/g, '')}2026`
        const { result } = await fundFirst(userId, ref, zar)
        assert.equal(result.converted, true, 'legacy converted + paid')

        const j = await getJourney(ref)
        const payouts = await realPayouts(userId)
        assert.ok(payouts.length >= 1, 'existing system paid out')
        const realTotal = sum(payouts.map((p) => p.amountValue))

        // The plan was fixed at acceptance.
        assert.equal(j.userId, userId)
        assert.equal(j.paymentReference, ref)
        assert.ok(Math.abs(j.totalZar - zar) < 1, `total ${j.totalZar} ≈ ${zar}`)
        assert.equal(j.immediateZar, Math.min(10_000, j.totalZar))
        assert.equal(j.acceptedCycle.cycleKey, plan.cycleKeyAt(j.acceptedAtMs))
        const planned = sum(j.slots.map((s) => s.plannedAmountZar))
        assert.equal(planned, j.totalZar)
        assert.equal(sum(j.cycleCommitments.map((c) => c.committedZar)), j.totalZar)

        // Record vs reality: every real payout is on slots (in order) or flagged.
        const paidOnSlots = sum(j.slots.map((x) => x.paidAmountZar))
        assert.equal(j.paidZar, paidOnSlots)
        assert.equal(sum([j.paidZar, j.unmatchedPayoutZar]), realTotal, 'record paid + flagged = real payouts')
        assert.equal(j.unmatchedPayoutZar, 0)
        const eventIds = j.slots.flatMap((x) => x.payments.map((p) => p.eventId))
        assert.deepEqual([...new Set([...eventIds, ...j.unmatchedEventIds])].sort(), payouts.map((p) => p.id).sort())
        for (const slot of j.slots) {
          assert.equal(sum(slot.payments.map((p) => p.amountZar)), slot.paidAmountZar)
          assert.equal(slot.status === 'paid', slot.paidAmountZar >= slot.plannedAmountZar)
        }
        // Filled earliest first: no slot has money while an earlier one is not full.
        const byTime = [...j.slots].sort((x, y) => x.plannedAtMs - y.plannedAtMs || x.index - y.index)
        let gap = false
        for (const slot of byTime) {
          if (gap) assert.equal(slot.paidAmountZar, 0, 'earlier slots are filled first')
          if (slot.paidAmountZar < slot.plannedAmountZar) gap = true
        }
        assert.equal(j.complete, j.slots.every((x) => x.status === 'paid'))
        assert.equal(j.complete, realTotal >= j.totalZar - 0.01)

        // Budget used at acceptance: what the journey committed is what the cycle shows.
        for (const c of j.cycleCommitments) {
          const b = (await db().collection('payoutBudgets').doc(c.cycleKey).get()).data()!
          assert.equal(b.committedZar, c.committedZar)
          assert.equal(b.budgetZar, 10_000_000)
        }
        console.log(
          `  ${label}: total R${j.totalZar} | immediate R${j.immediateZar} | slots ${j.slots.length} | ` +
            `real payouts R${realTotal} (${payouts.length}) | record paid R${j.paidZar} | ` +
            `complete=${j.complete} | flags=${j.flags.map((f) => f.type).join(',') || '—'}`
        )
      })
    }

    it('R2m then R20m: later real daily payouts fill slots in order, amounts equal events', async () => {
      for (const [label, zar] of [
        ['R2m', 2_000_000],
        ['R20m', 20_000_000],
      ] as const) {
        await clearDb()
        const userId = `u-multi-${label}`
        const ref = `WOLFMOZAMULTI${label}2026`
        await fundFirst(userId, ref, zar)
        const first = await getJourney(ref)

        // Next cycle's liquid ZAR lands on the wallet; the real 09:15 sweep pays it.
        const sweepAt = plan.cycleStartMs(first.acceptedAtMs) + 24 * 3_600_000 + 15 * 60_000
        const zarRef = db().collection('users').doc(userId).collection('wallets').doc('cashZAR')
        await zarRef.set({ fiatBalance: 250_000, firstPayoutHold: false }, { merge: true })
        const paid = await cycle.payoutLiquidZarForUser({ userId, nowMs: sweepAt })
        assert.ok(paid.amountZar > 0, 'real sweep paid')

        const j = await getJourney(ref)
        const payouts = await realPayouts(userId)
        const realTotal = sum(payouts.map((p) => p.amountValue))
        assert.equal(payouts.length, 2, 'first funding + the 09:15 sweep')
        assert.equal(sum([j.paidZar, j.unmatchedPayoutZar]), realTotal, 'record paid + flagged = real payouts')
        const eventIds = j.slots.flatMap((x) => x.payments.map((p) => p.eventId))
        assert.deepEqual([...new Set([...eventIds, ...j.unmatchedEventIds])].sort(), payouts.map((p) => p.id).sort())
        const paidSlots = j.slots.filter((x) => x.status === 'paid')
        for (const s of j.slots) {
          for (const pay of s.payments) {
            const ev = payouts.find((p) => p.id === pay.eventId)!
            assert.ok(ev, 'payment points at a real event')
            assert.equal(pay.paidAtMs, ev.payoutPaidAtMs)
          }
        }
        console.log(
          `  ${label}: ${payouts.length} real payouts R${realTotal} | matched ${paidSlots.length} slots ` +
            `(${paidSlots.map((s) => s.id.split('-').pop()).join(',')}) | unmatched R${j.unmatchedPayoutZar} | ` +
            `record paid R${j.paidZar} | complete=${j.complete}`
        )
      }
    })

    it('R100k pay-in at 08:55: R10k now, the rest rolls to the next 09:00; real R100k payout recorded', async () => {
      await clearDb()
      const p = sastParts(Date.now() - 3 * 24 * 3_600_000)
      const at0855 = sastToUtcMs(p.year, p.month, p.day, 8, 55, 0)
      const userId = 'u-0855'
      const ref = 'WOLFMOZA0855REF2026'
      await seedUser(userId, ref, 0)

      const acc = await journey.recordPayInAcceptance({
        userId,
        creditKey: 'c-0855',
        deltaMzn: mznFor(100_000),
        sellRate: SELL_RATE,
        atMs: at0855,
      })
      assert.equal(acc.created, true)
      const j0 = await getJourney(ref)
      const nextNine = sastToUtcMs(p.year, p.month, p.day, 9, 0, 0)
      assert.equal(j0.immediateZar, 10_000)
      assert.equal(j0.acceptedCycle.cycleKey, plan.cycleKeyAt(at0855))
      assert.equal(j0.acceptedCycle.committedZar, 10_000)
      assert.equal(j0.cycleCommitments.length, 2)
      assert.equal(j0.cycleCommitments[1]!.committedZar, 90_000)
      assert.equal(
        Math.min(...j0.slots.filter((s) => s.kind === 'slot').map((s) => s.plannedAtMs)),
        nextNine
      )

      // The existing system pays the whole R100k at once.
      const zarRef = db().collection('users').doc(userId).collection('wallets').doc('cashZAR')
      await zarRef.set(
        {
          fiatBalance: 100_000,
          firstPayoutHold: true,
          firstPayoutStatus: 'awaiting_payout',
          firstPayoutDetails: {
            bankName: 'FNB',
            accountHolderName: 'Journey Test',
            accountNumber: '62812345678',
          },
        },
        { merge: true }
      )
      const paid = await flow.confirmFirstPayout({ userId, proofNote: 'test' })
      assert.equal(paid.ok, true)

      const j = await getJourney(ref)
      const payouts = await realPayouts(userId)
      assert.equal(payouts.length, 1)
      assert.equal(j.slots.find((s) => s.kind === 'immediate')!.status, 'paid')
      assert.equal(j.paidZar, payouts[0]!.amountValue)
      assert.equal(j.paidZar, 100_000)
      assert.equal(j.complete, true)
      assert.equal(j.unmatchedPayoutZar, 0)
      console.log(
        `  08:55 R100k: immediate R${j0.immediateZar} in ${j0.acceptedCycle.cycleKey}; ` +
          `rolled R${j0.cycleCommitments[1]!.committedZar} into ${j0.cycleCommitments[1]!.cycleKey} from 09:00 | ` +
          `real payout R${payouts[0]!.amountValue} | record paid R${j.paidZar}`
      )
    })

    it("small pay-in when today's budget is fully committed: planned for next 09:00; the real payout lands on that slot ahead of plan", async () => {
      await clearDb()
      const now = Date.now()
      const thisCycle = plan.cycleKeyAt(now)
      await db().collection('payoutBudgets').doc(thisCycle).set({
        cycleKey: thisCycle,
        startMs: plan.cycleStartMs(now),
        endMs: plan.cycleStartMs(now) + 24 * 3_600_000,
        budgetZar: 10_000_000,
        committedZar: 10_000_000,
      })
      const userId = 'u-budgetfull'
      const ref = 'WOLFMOZABUDGETFULL2026'
      await fundFirst(userId, ref, 500)

      const j = await getJourney(ref)
      const nextStart = plan.cycleStartMs(now) + 24 * 3_600_000
      assert.equal(j.immediateZar, 0)
      assert.equal(j.slots.length, 1)
      assert.equal(j.acceptedCycle.committedZar, 0)
      assert.equal(j.acceptedCycle.budgetRemainingBeforeZar, 0)
      assert.equal(j.slots.length, 1)
      assert.equal(j.slots[0]!.plannedAmountZar, 500)
      assert.equal(j.slots[0]!.plannedAtMs, nextStart)
      assert.equal(j.cycleCommitments[0]!.cycleKey, plan.cycleKeyAt(nextStart))
      const today = (await db().collection('payoutBudgets').doc(thisCycle).get()).data()!
      assert.equal(today.committedZar, 10_000_000, "today's budget untouched")

      // The existing (unswitched) system still pays R500 now. The record must equal
      // reality: the real R500 fills the slot, flagged as ahead of plan.
      const payouts = await realPayouts(userId)
      assert.equal(sum(payouts.map((p) => p.amountValue)), 500)
      assert.equal(j.slots[0]!.status, 'paid')
      assert.equal(j.slots[0]!.paidAmountZar, 500)
      assert.deepEqual(j.slots[0]!.payments.map((p) => p.eventId), [payouts[0]!.id])
      assert.equal(j.paidZar, 500)
      assert.equal(j.unmatchedPayoutZar, 0)
      assert.equal(j.complete, true)
      assert.ok(j.flags.some((f) => f.type === 'paid_ahead_of_plan'))
      console.log(
        `  budget full: immediate R0, R500 planned ${new Date(nextStart).toISOString()} | ` +
          `real payout R500 now | record paid R${j.paidZar} (ahead of plan), flagged R${j.unmatchedPayoutZar}`
      )
    })

    it('budget is first come first served and does not carry over', async () => {
      await clearDb()
      // Pin to 10:00 SAST so today's 11/13/15/17 release times are still open.
      // After 17:00 the planner rolls the rest of a large pay-in, which is a
      // different case from first-come budget fill.
      const cycleOpen = plan.cycleStartMs(Date.now())
      const openParts = sastParts(cycleOpen)
      const now = sastToUtcMs(openParts.year, openParts.month, openParts.day, 10, 0, 0)
      await seedUser('u-A', 'WOLFMOZAFCFSA2026')
      await seedUser('u-B', 'WOLFMOZAFCFSB2026')
      await journey.recordPayInAcceptance({
        userId: 'u-A',
        creditKey: 'a',
        deltaMzn: mznFor(20_000_000),
        sellRate: SELL_RATE,
        atMs: now,
      })
      await journey.recordPayInAcceptance({
        userId: 'u-B',
        creditKey: 'b',
        deltaMzn: mznFor(500),
        sellRate: SELL_RATE,
        atMs: now + 1_000,
      })
      const b = await getJourney('WOLFMOZAFCFSB2026')
      const day2 = plan.cycleStartMs(now) + 2 * 24 * 3_600_000
      // A took today + tomorrow in full; B starts the cycle after.
      assert.equal(b.immediateZar, 0)
      assert.equal(b.slots[0]!.plannedAtMs, day2)
      const budgets = await db().collection('payoutBudgets').get()
      const byKey = Object.fromEntries(budgets.docs.map((d) => [d.id, d.data().committedZar]))
      assert.deepEqual(byKey, {
        [plan.cycleKeyAt(now)]: 10_000_000,
        [plan.cycleKeyAt(now + 24 * 3_600_000)]: 10_000_000,
        [plan.cycleKeyAt(day2)]: 500,
      })
    })

    it('is idempotent and never rewrites a recorded plan', async () => {
      await clearDb()
      await seedUser('u-idem', 'WOLFMOZAIDEM2026')
      const cycleOpen = plan.cycleStartMs(Date.now())
      const openParts = sastParts(cycleOpen)
      const now = sastToUtcMs(openParts.year, openParts.month, openParts.day, 10, 0, 0)
      const args = {
        userId: 'u-idem',
        creditKey: 'k1',
        deltaMzn: mznFor(100_000),
        sellRate: SELL_RATE,
        atMs: now,
      }
      const first = await journey.recordPayInAcceptance(args)
      const again = await journey.recordPayInAcceptance({ ...args, atMs: now + 3_600_000 })
      assert.equal(first.created, true)
      assert.equal(again.created, false)
      const j = await getJourney('WOLFMOZAIDEM2026')
      assert.equal((first as { journey: { slots: unknown[] } }).journey.slots.length, j.slots.length)
      const b = (await db().collection('payoutBudgets').doc(j.acceptedCycle.cycleKey).get()).data()!
      assert.equal(b.committedZar, 100_000, 'budget committed once')

      // A later credit on the same reference gets its own record.
      const second = await journey.recordPayInAcceptance({ ...args, creditKey: 'k2', deltaMzn: mznFor(2_000) })
      assert.equal(second.created, true)
      assert.equal((second as { journeyId: string }).journeyId, 'WOLFMOZAIDEM2026__k2')
      const unchanged = await getJourney('WOLFMOZAIDEM2026')
      assert.deepEqual(unchanged.slots, j.slots)

      // Reconciling the same payout twice is a no-op.
      const ev = db().collection('users').doc('u-idem').collection('activityEvents').doc('pay-1')
      await ev.set({
        routingAction: 'payout_confirmed',
        amountValue: 10_000,
        payoutPaidAtMs: Date.now() + 10_000,
        paymentReference: 'WOLFMOZAIDEM2026',
        createdAt: admin.firestore.Timestamp.now(),
      })
      const r1 = await journey.reconcilePayoutEvent({ userId: 'u-idem', eventId: 'pay-1' })
      const r2 = await journey.reconcilePayoutEvent({ userId: 'u-idem', eventId: 'pay-1' })
      assert.equal(r1.outcome, 'matched')
      assert.deepEqual(r2, { outcome: 'noop', reason: 'already_reconciled' })
      assert.equal((await getJourney('WOLFMOZAIDEM2026')).paidZar, 10_000)
    })

    it('flags a payout with no journey instead of guessing', async () => {
      await clearDb()
      await seedUser('u-none', 'WOLFMOZANONE2026')
      await db().collection('users').doc('u-none').collection('activityEvents').doc('pay-x').set({
        routingAction: 'daily_liquid_zar_payout',
        amountValue: 777,
        payoutScheduled: false,
        payoutPaidAtMs: Date.now(),
        createdAt: admin.firestore.Timestamp.now(),
      })
      const r = await journey.reconcilePayoutEvent({ userId: 'u-none', eventId: 'pay-x' })
      assert.deepEqual(r, { outcome: 'flagged', type: 'no_journey', journeyId: null })
      const flag = (await db().collection('payoutJourneyFlags').doc('u-none__pay-x').get()).data()!
      assert.equal(flag.amountZar, 777)
    })

    it('marks passed slots due and keeps them (nothing dropped)', async () => {
      await clearDb()
      await seedUser('u-due', 'WOLFMOZADUE2026')
      await journey.recordPayInAcceptance({
        userId: 'u-due',
        creditKey: 'd',
        deltaMzn: mznFor(100_000),
        sellRate: SELL_RATE,
      })
      const before = await getJourney('WOLFMOZADUE2026')
      const farFuture = Math.max(...before.slots.map((s) => s.plannedAtMs)) + 60_000
      const n = await journey.markJourneySlotsDue(farFuture)
      assert.equal(n, 1)
      const after = await getJourney('WOLFMOZADUE2026')
      assert.equal(after.slots.length, before.slots.length)
      assert.ok(after.slots.every((s) => s.status === 'due'))
      assert.ok(after.slots.every((s, i) => s.originalPlannedAtMs === before.slots[i]!.originalPlannedAtMs))
      assert.equal(after.nextPlannedAtMs, null)
    })

    it('a journey failure never reaches the payout path', async () => {
      const r = await journey.safely('boom', async () => {
        throw new Error('journey exploded')
      })
      assert.equal(r, null)
    })

    const baseline = process.env.LEGACY_BASELINE_SRC
    it(
      baseline
        ? 'existing system unchanged (whole-DB diff vs the same code without the hooks)'
        : 'existing system unchanged (skipped: set LEGACY_BASELINE_SRC to diff against code without the hooks)',
      { skip: !baseline },
      async () => {
        const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'journey-snap-'))
        const withHooks = await runFirstFundingsForSnapshot()
        const outBase = path.join(dir, 'baseline.json')
        const child = spawnSync(
          process.execPath,
          [
            '--import',
            'tsx',
            '--test',
            '--test-reporter=spec',
            __filename,
          ],
          {
            env: {
              ...process.env,
              NODE_TEST_CONTEXT: undefined, // run as its own test process, not a nested subtest
              SNAPSHOT_ONLY: '1',
              SNAPSHOT_OUT: outBase,
              LEGACY_SRC_ROOT: baseline!,
            },
            encoding: 'utf8',
          }
        )
        assert.equal(child.status, 0, `baseline run failed:\n${child.stdout}\n${child.stderr}`)
        const without = JSON.parse(fs.readFileSync(outBase, 'utf8'))
        const diffs = diffLeaves(JSON.parse(JSON.stringify(withHooks)), without)
        assert.deepEqual(diffs.slice(0, 25), [], `legacy state differs at ${diffs.length} place(s)`)
        const docs = Object.values(withHooks).reduce(
          (n: number, s) => n + Object.keys(s as object).length,
          0
        )
        console.log(`  compared ${docs} legacy documents across ${FIRST_FUNDINGS.length} first fundings: identical`)
      }
    )
  })
}
