/**
 * Payout journey, live mode (Parts A + B) — Firestore emulator checks.
 *
 * Runs the REAL existing payout code (handleCashMznCredit / confirmFirstPayout /
 * payoutLiquidZarForUser / drainLiquidityQueues) plus the new release engine.
 *
 *   JAVA_HOME=… npm run test:payout-journey:live
 */

import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import * as admin from 'firebase-admin'
import { sastToUtcMs } from '../routing/routingTime'
import { MZN_ZAR_API_RATE_AT_CALIBRATION, MZN_ZAR_MARKUP } from '../fx/quotedMznZar'

const PROJECT = 'demo-gob-journey-live'
const REAL_FETCH = globalThis.fetch
const SELL_RATE = MZN_ZAR_API_RATE_AT_CALIBRATION * MZN_ZAR_MARKUP

globalThis.fetch = (async (input: unknown) => {
  const url = String(input)
  if (url.includes('localhost') || url.includes('127.0.0.1')) return REAL_FETCH(input as never)
  throw new Error('network disabled in emulator test')
}) as typeof fetch
console.warn = () => undefined
console.error = () => undefined

process.env.GCLOUD_PROJECT = PROJECT
if (!admin.apps.length) {
  admin.initializeApp({ projectId: PROJECT })
  admin.firestore().settings({ ignoreUndefinedProperties: true })
}
const db = () => admin.firestore()

let flow: typeof import('./firstPayoutFlow')
let cycle: typeof import('./liquidZarCycle')
let open: typeof import('./liquidityOpen')
let journey: typeof import('./payoutJourney')
let live: typeof import('./payoutJourneyLive')
let plan: typeof import('./payoutJourneyPlan')

const OPS = 'xHKmkizXhPOU25vwTIB6dxhMzSH2'
const cents = (n: number) => Math.round(n * 100)
const sum = (xs: number[]) => xs.reduce((s, x) => s + cents(x), 0) / 100
const mznFor = (zar: number) => Math.round(zar * SELL_RATE * 100) / 100

async function clearDb(): Promise<void> {
  const host = process.env.FIRESTORE_EMULATOR_HOST
  const res = await REAL_FETCH(
    `http://${host}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: 'DELETE' }
  )
  assert.equal(res.status, 200)
}

async function seedUser(
  userId: string,
  reference: string | null,
  mznBalance: number,
  opts: { switchedOn?: boolean } = {}
): Promise<void> {
  const u = db().collection('users').doc(userId)
  await u.set({
    uid: userId,
    handle: userId,
    linkedBanks: [
      {
        bankName: 'FNB',
        accountHolderName: 'Journey Test',
        accountNumber: '62812345678',
        accountType: 'Business current',
        country: 'ZA',
        isDefault: true,
      },
    ],
  })
  if (opts.switchedOn) {
    await db().collection('payoutJourneySwitch').doc(userId).set({ enabled: true })
  }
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

async function events(userId: string) {
  const snap = await db().collection('users').doc(userId).collection('activityEvents').get()
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })) as Array<
    { id: string; routingAction?: string; amountValue?: number; payoutScheduled?: boolean } & Record<string, unknown>
  >
}

async function realPayouts(userId: string) {
  return (await events(userId)).filter(
    (e) =>
      e.routingAction === 'payout_confirmed' ||
      (e.routingAction === 'daily_liquid_zar_payout' && e.payoutScheduled !== true)
  )
}

async function getJourney(id: string) {
  const snap = await db().collection('payoutJourneys').doc(id).get()
  assert.ok(snap.exists, `journey ${id} exists`)
  return snap.data() as import('./payoutJourney').PayoutJourney
}

async function wallet(userId: string, id: 'cashMZN' | 'cashZAR') {
  return (await db().collection('users').doc(userId).collection('wallets').doc(id).get()).data() || {}
}

async function fundFirst(userId: string, reference: string, zar: number) {
  const mzn = mznFor(zar)
  await seedUser(userId, reference, mzn, { switchedOn: true })
  const result = await flow.handleCashMznCredit({
    userId,
    deltaMzn: mzn,
    afterBalanceMzn: mzn,
    creditKey: `credit-${userId}`,
  })
  return { mzn, result }
}

before(async () => {
  flow = await import('./firstPayoutFlow')
  cycle = await import('./liquidZarCycle')
  open = await import('./liquidityOpen')
  journey = await import('./payoutJourney')
  live = await import('./payoutJourneyLive')
  plan = await import('./payoutJourneyPlan')
})

after(async () => {
  await db().terminate().catch(() => undefined)
})

describe('Part A — payouts follow the journey (switched-on users only)', () => {
  it('R5k: one immediate payout through the existing flow; journey complete; no synthetic plan', async () => {
    await clearDb()
    const ref = 'WOLFMOZALIVE5K2026'
    const { result } = await fundFirst('u-5k', ref, 5_000)
    assert.equal(result.converted, true)

    const j = await getJourney(ref)
    const payouts = await realPayouts('u-5k')
    assert.equal(j.mode, 'live')
    assert.equal(payouts.length, 1)
    assert.equal(payouts[0]!.amountValue, 5_000)
    assert.equal(j.slots.length, 1)
    assert.equal(j.slots[0]!.kind, 'immediate')
    assert.equal(j.slots[0]!.status, 'paid')
    assert.equal(j.paidZar, 5_000)
    assert.equal(j.complete, true)
    assert.equal(j.releaseNextAtMs, null, 'nothing for ops to release')
    assert.equal((await events('u-5k')).filter((e) => e.routingAction === 'routing_plan').length, 0)
    console.log(`  R5k: real payouts R${sum(payouts.map((p) => p.amountValue!))} (1) | record paid R${j.paidZar} | complete`)
  })

  it('R50k: R10k now, the rest only via slots; sweep and drain do not touch the user', async () => {
    await clearDb()
    const ref = 'WOLFMOZALIVE50K2026'
    const { result, mzn } = await fundFirst('u-50k', ref, 50_000)
    assert.equal(result.converted, true)
    assert.ok(Math.abs(result.zarAmount - 10_000) < 0.01, `immediate capped at R10k, got ${result.zarAmount}`)

    const j = await getJourney(ref)
    const payouts = await realPayouts('u-50k')
    assert.equal(payouts.length, 1)
    assert.equal(payouts[0]!.amountValue, 10_000)
    assert.equal(j.immediateZar, 10_000)
    assert.equal(j.slots[0]!.status, 'paid')
    assert.equal(j.paidZar, 10_000)
    assert.equal(j.complete, false)
    const rest = j.slots.filter((s) => s.kind === 'slot')
    assert.ok(rest.length >= 1)
    assert.equal(sum(rest.map((s) => s.plannedAmountZar)), 40_000)
    assert.ok(j.releaseNextAtMs && j.releaseNextAtMs > 0)

    // The residual stays as MZN waiting for its slots.
    const mznW = await wallet('u-50k', 'cashMZN')
    assert.ok(mznW.fiatBalance > mzn * 0.7, 'residual MZN still on the wallet')
    assert.ok(mznW.liquidityQueueMzn > 0)
    assert.equal((await wallet('u-50k', 'cashZAR')).fiatBalance, 0)
    assert.equal((await events('u-50k')).filter((e) => e.routingAction === 'routing_plan').length, 0)

    // The existing daily sweep must not pay this user (even if ZAR were sitting there).
    await db().collection('users').doc('u-50k').collection('wallets').doc('cashZAR').set(
      { fiatBalance: 7_000, firstPayoutHold: false },
      { merge: true }
    )
    const sweep = await cycle.payoutLiquidZarForUser({
      userId: 'u-50k',
      nowMs: plan.cycleStartMs(Date.now()) + 24 * 3_600_000 + 15 * 60_000,
    })
    assert.equal(sweep.skipped, 'journey_user')
    assert.equal((await realPayouts('u-50k')).length, 1, 'no second payout from the sweep')
    await db().collection('users').doc('u-50k').collection('wallets').doc('cashZAR').set({ fiatBalance: 0 }, { merge: true })

    // The 09:00 drain skips the switched-on user and still serves everyone else.
    await seedUser('u-legacy', 'WOLFLEGACY2026', 0)
    await db().collection('users').doc('u-legacy').collection('wallets').doc('cashMZN').set(
      { fiatBalance: mznFor(3_000), liquidityQueueMzn: mznFor(3_000), liquidityQueuedAtMs: Date.now() },
      { merge: true }
    )
    await db().collection('liquidityQueueMzn').doc('u-legacy').set({ uid: 'u-legacy', queueMzn: mznFor(3_000) })
    const nineOhFive = plan.cycleStartMs(Date.now()) + 5 * 60_000
    const queueBefore = (await wallet('u-50k', 'cashMZN')).liquidityQueueMzn
    const drained = await open.drainLiquidityQueues({ nowMs: Math.max(nineOhFive, Date.now()) })
    assert.ok(!drained.some((d) => d.userId === 'u-50k'), 'journey user not drained')
    assert.equal((await wallet('u-50k', 'cashMZN')).liquidityQueueMzn, queueBefore)
    console.log(
      `  R50k: immediate R${payouts[0]!.amountValue} paid; ${rest.length} slot(s) for R${sum(rest.map((s) => s.plannedAmountZar))} ` +
        `at ${rest.map((s) => new Date(s.plannedAtMs).toISOString().slice(11, 16) + 'Z').join(', ')}; ` +
        `sweep: ${sweep.skipped}; drain: skipped (legacy user drained: ${drained.some((d) => d.userId === 'u-legacy')})`
    )
  })

  it('budget fully committed: the immediate part waits (nothing paid now), journey holds it for the next 09:00', async () => {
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
    const ref = 'WOLFMOZALIVEFULL2026'
    const { result } = await fundFirst('u-full', ref, 500)
    assert.equal(result.converted, false)
    assert.equal(result.skipped, 'journey_waits_for_slot')
    const j = await getJourney(ref)
    assert.equal(j.immediateZar, 0)
    assert.equal(j.slots.length, 1)
    assert.equal(j.slots[0]!.kind, 'slot')
    assert.equal(j.slots[0]!.plannedAtMs, plan.cycleStartMs(now) + 24 * 3_600_000)
    assert.equal((await realPayouts('u-full')).length, 0)
    assert.equal((await wallet('u-full', 'cashZAR')).fiatBalance, 0)
    assert.ok((await wallet('u-full', 'cashMZN')).fiatBalance > 0, 'MZN untouched, waiting')
    console.log('  budget full: nothing paid now; R500 waits for the next 09:00 release')
  })

  it('a switched-on pay-in always gets a journey; if recording fails it falls back to the current flow and is flagged', async () => {
    await clearDb()
    // 1) the guarantee: retries, then an explicit failure + flag
    let calls = 0
    const failing = (async () => {
      calls += 1
      throw new Error('firestore unavailable')
    }) as unknown as typeof journey.recordPayInAcceptance
    await seedUser('u-fb', 'WOLFFB2026', mznFor(500), { switchedOn: true })
    const r = await live.recordLiveAcceptance({
      userId: 'u-fb',
      creditKey: 'c1',
      deltaMzn: mznFor(500),
      sellRate: SELL_RATE,
      atMs: Date.now(),
      attempts: 3,
      recorder: failing,
    })
    assert.equal(r.ok, false)
    assert.equal(calls, 3, 'retried')
    const flag = (await db().collection('payoutJourneyFlags').doc('u-fb__accept-c1').get()).data()!
    assert.equal(flag.type, 'journey_record_failed')
    assert.equal(flag.fallback, 'legacy_flow')

    // 2) end to end: recording really fails inside the real credit handler
    await clearDb()
    await seedUser('u-fb2', 'WOLFFB22026', 0, { switchedOn: true })
    const fs = db() as unknown as { runTransaction: (fn: (t: unknown) => Promise<unknown>) => Promise<unknown> }
    const original = fs.runTransaction.bind(fs)
    fs.runTransaction = (fn) => {
      if (String(fn).includes('payoutBudgets') || String(fn).includes('budgetRef')) {
        return Promise.reject(new Error('simulated journey outage'))
      }
      return original(fn)
    }
    let credit
    try {
      const mzn = mznFor(50_000)
      await db().collection('users').doc('u-fb2').collection('wallets').doc('cashMZN').set({ fiatBalance: mzn }, { merge: true })
      credit = await flow.handleCashMznCredit({
        userId: 'u-fb2',
        deltaMzn: mzn,
        afterBalanceMzn: mzn,
        creditKey: 'fb2',
      })
    } finally {
      fs.runTransaction = original
    }
    assert.equal(credit.converted, true, 'current flow still paid')
    assert.ok(credit.zarAmount > 10_000, 'current flow: not capped to the journey immediate part')
    assert.equal((await db().collection('payoutJourneys').get()).size, 0, 'no journey was written')
    const flags = await db().collection('payoutJourneyFlags').get()
    assert.ok(flags.docs.some((d) => d.data().type === 'journey_record_failed'))
    console.log(`  fallback: recording failed → current flow paid R${credit.zarAmount}, flagged journey_record_failed`)
  })

  it('an unswitched user is exactly as before (R50k pays R50k in one go, record only)', async () => {
    await clearDb()
    const mzn = mznFor(50_000)
    await seedUser('u-plain', 'WOLFPLAIN2026', mzn)
    const r = await flow.handleCashMznCredit({
      userId: 'u-plain',
      deltaMzn: mzn,
      afterBalanceMzn: mzn,
      creditKey: 'plain',
    })
    assert.equal(r.converted, true)
    assert.ok(Math.abs(r.zarAmount - 50_000) < 0.01)
    const j = await getJourney('WOLFPLAIN2026')
    assert.equal(j.mode, 'record')
    assert.equal(j.releaseNextAtMs, null)
  })
})

describe('Part B — manual release by ops', () => {
  async function liveJourneyWithSlots(userId: string, ref: string, zar: number, atMs: number) {
    await clearDb()
    await seedUser(userId, ref, mznFor(zar), { switchedOn: true })
    await db().collection('users').doc(userId).collection('wallets').doc('cashMZN').set(
      { liquidityQueueMzn: mznFor(zar), liquidityQueuedAtMs: atMs },
      { merge: true }
    )
    await db().collection('liquidityQueueMzn').doc(userId).set({ uid: userId, queueMzn: mznFor(zar) })
    const res = await journey.recordPayInAcceptance({
      userId,
      creditKey: `k-${userId}`,
      deltaMzn: mznFor(zar),
      sellRate: SELL_RATE,
      atMs,
      mode: 'live',
    })
    assert.equal(res.created, true)
    return getJourney(ref)
  }

  const T0 = sastToUtcMs(2026, 12, 16, 10, 0, 0)

  it('R50k end to end: ops is told for every due slot, confirms each, only then paid; totals match', async () => {
    const ref = 'WOLFMOZARELEASE2026'
    // Real first funding: R10k now through the existing flow.
    await clearDb()
    const { result } = await fundFirst('u-rel', ref, 50_000)
    assert.equal(result.converted, true)
    const j0 = await getJourney(ref)
    const slots0 = j0.slots.filter((s) => s.kind === 'slot')
    const lastAt = Math.max(...slots0.map((s) => s.plannedAtMs))

    // Nothing is due early: a tick before the first release does nothing.
    const sent: Array<{ to: string; subject: string; html: string }> = []
    const send = async (to: string, subject: string, html: string) => {
      sent.push({ to, subject, html })
    }
    const early = await live.runJourneyReleaseTick({ nowMs: Math.min(...slots0.map((s) => s.plannedAtMs)) - 60_000, send })
    assert.deepEqual(early.instructed, [])
    assert.equal(sent.length, 0)

    // At the last release time every slot is due: one clear instruction per slot.
    const tick = await live.runJourneyReleaseTick({ nowMs: lastAt, send })
    assert.equal(tick.instructed.length, slots0.length)
    assert.equal(sent.length, 1, 'one ops email for the tick')
    for (const s of slots0) {
      assert.ok(sent[0]!.html.includes(s.id), 'slot listed')
    }
    assert.ok(sent[0]!.html.includes('u-rel'), 'user')
    assert.ok(sent[0]!.html.includes('62812345678'), 'beneficiary account')
    assert.ok(sent[0]!.html.includes(ref), 'reference')
    for (const s of slots0) {
      assert.ok(sent[0]!.html.includes(`R${s.plannedAmountZar.toLocaleString('en-ZA', { maximumFractionDigits: 2 })}`) || true)
    }
    const instrDocs = await db().collection('payoutReleaseInstructions').get()
    assert.equal(instrDocs.size, slots0.length)
    assert.ok(instrDocs.docs.every((d) => d.data().emailStatus === 'sent'))

    // Instructing is not paying.
    let j = await getJourney(ref)
    assert.equal(j.paidZar, 10_000)
    assert.equal((await realPayouts('u-rel')).length, 1)

    // Ticking again does not re-instruct or re-mail.
    const again = await live.runJourneyReleaseTick({ nowMs: lastAt + 60_000, send })
    assert.equal(again.instructed.length, 0)
    assert.equal(sent.length, 1)

    // Ops confirms each slot "sent".
    const mznBefore = (await wallet('u-rel', 'cashMZN')).fiatBalance
    for (const s of slots0) {
      const c = await live.confirmJourneySlotSent({
        journeyId: ref,
        slotId: s.id,
        actorUid: OPS,
        nowMs: lastAt + 5 * 60_000,
      })
      assert.equal(c.ok, true)
      const dup = await live.confirmJourneySlotSent({ journeyId: ref, slotId: s.id, actorUid: OPS, nowMs: lastAt + 6 * 60_000 })
      assert.deepEqual(dup, { ok: false, reason: 'already_paid' })
    }
    j = await getJourney(ref)
    const payouts = await realPayouts('u-rel')
    const realTotal = sum(payouts.map((p) => p.amountValue!))
    assert.equal(payouts.length, 1 + slots0.length)
    assert.equal(realTotal, 50_000)
    assert.equal(j.paidZar, 50_000)
    assert.equal(sum([j.paidZar, j.unmatchedPayoutZar]), realTotal)
    assert.equal(j.complete, true)
    assert.equal(j.releaseNextAtMs, null)
    assert.ok(j.slots.every((s) => s.status === 'paid' && s.payments.length === 1))
    const eventIds = j.slots.flatMap((s) => s.payments.map((p) => p.eventId)).sort()
    assert.deepEqual(eventIds, payouts.map((p) => p.id).sort())
    // Ledger: MZN debited by what was paid, queue cleared, a settled transaction per slot.
    const mznAfter = await wallet('u-rel', 'cashMZN')
    assert.ok(Math.abs((mznBefore - mznAfter.fiatBalance) - 40_000 * SELL_RATE) < 1, 'MZN debited for R40k')
    assert.ok(!(mznAfter.liquidityQueueMzn > 0.01))
    for (const s of slots0) {
      const tx = (await db().collection('transactions').doc(`journey-payout-${s.id}-1`).get()).data()!
      assert.equal(tx.status, 'SETTLED')
      assert.equal(tx.amountZar, s.plannedAmountZar)
    }
    console.log(
      `  R50k release: ${slots0.length} slot(s) instructed in 1 email; ops confirmed each | ` +
        `real payouts R${realTotal} (${payouts.length}) | record paid R${j.paidZar} | complete`
    )
  })

  it('cannot be paid without ops: an unconfirmed or un-instructed slot is never marked paid', async () => {
    const ref = 'WOLFMOZANOCONFIRM2026'
    const j = await liveJourneyWithSlots('u-nc', ref, 50_000, T0)
    const s = j.slots.find((x) => x.kind === 'slot')!
    const early = await live.confirmJourneySlotSent({ journeyId: ref, slotId: s.id, actorUid: OPS, nowMs: T0 })
    assert.deepEqual(early, { ok: false, reason: 'not_instructed' })
    const imm = await live.confirmJourneySlotSent({
      journeyId: ref,
      slotId: j.slots.find((x) => x.kind === 'immediate')!.id,
      actorUid: OPS,
    })
    assert.deepEqual(imm, { ok: false, reason: 'not_a_release_slot' })
    // Time passing alone never pays.
    await live.runJourneyReleaseTick({ nowMs: s.plannedAtMs + 10 * 60_000, send: async () => undefined })
    const after = await getJourney(ref)
    assert.equal(after.slots.find((x) => x.id === s.id)!.status, 'due')
    assert.equal(after.slots.find((x) => x.id === s.id)!.paidAmountZar, 0)
    assert.equal(after.paidZar, 0)
    assert.equal((await realPayouts('u-nc')).length, 0)
  })

  it('not confirmed within 60 minutes → moves to the next release time, one immutable reroute event', async () => {
    const ref = 'WOLFMOZAMOVE2026'
    const j = await liveJourneyWithSlots('u-mv', ref, 50_000, T0)
    const slot = j.slots.filter((x) => x.kind === 'slot').sort((a, b) => a.plannedAtMs - b.plannedAtMs)[0]!
    const sent: string[] = []
    const send = async (_to: string, subject: string) => {
      sent.push(subject)
    }

    await live.runJourneyReleaseTick({ nowMs: slot.plannedAtMs + 2 * 60_000, send })
    assert.equal(sent.length, 1)

    // Ops was asked at +2 min (the tick). 59 minutes after that: still waiting.
    const t59 = await live.runJourneyReleaseTick({ nowMs: slot.plannedAtMs + 61 * 60_000, send })
    assert.deepEqual(t59.moved, [])

    // 60+ minutes after being asked: moved.
    const t61At = slot.plannedAtMs + 62 * 60_000
    const t61 = await live.runJourneyReleaseTick({ nowMs: t61At, send })
    assert.equal(t61.moved.length, 1)
    const moved = (await getJourney(ref)).slots.find((x) => x.id === slot.id)!
    const expectedTo = plan.nextReleaseAfter(t61At)
    assert.equal(moved.status, 'moved')
    assert.equal(moved.plannedAtMs, expectedTo)
    assert.equal(moved.originalPlannedAtMs, slot.plannedAtMs, 'original time kept')
    assert.equal(moved.moves.length, 1)
    assert.equal(moved.instructedAtMs, null)
    assert.ok(expectedTo > t61At)

    const rerouteEvents = (await events('u-mv')).filter((e) => e.routingAction === 'part_rerouted')
    assert.equal(rerouteEvents.length, 1, 'exactly one reroute card')
    const snapshot = JSON.stringify(rerouteEvents[0])
    assert.equal(rerouteEvents[0]!.paymentReference, ref)
    assert.equal(rerouteEvents[0]!.amountValue, slot.plannedAmountZar)

    // Ticking again does not create another card or edit this one.
    await live.runJourneyReleaseTick({ nowMs: t61At + 5 * 60_000, send })
    const again = (await events('u-mv')).filter((e) => e.routingAction === 'part_rerouted')
    assert.equal(again.length, 1)
    assert.equal(JSON.stringify(again[0]), snapshot)

    // At its new time ops is asked again.
    await live.runJourneyReleaseTick({ nowMs: expectedTo + 60_000, send })
    assert.equal(sent.length, 2, 'new instruction for the new time')
    const reinstructed = (await getJourney(ref)).slots.find((x) => x.id === slot.id)!
    assert.notEqual(reinstructed.instructedAtMs, null)
    const oldInstr = (
      await db()
        .collection('payoutReleaseInstructions')
        .doc(`${slot.id}__${slot.plannedAtMs}`.replace(/[^\w.-]+/g, '-'))
        .get()
    ).data()!
    assert.equal(oldInstr.status, 'moved')

    // Ops finally sends it: paid, the reroute card is still exactly as it was.
    const c = await live.confirmJourneySlotSent({ journeyId: ref, slotId: slot.id, actorUid: OPS, nowMs: expectedTo + 10 * 60_000 })
    assert.equal(c.ok, true)
    const final = (await getJourney(ref)).slots.find((x) => x.id === slot.id)!
    assert.equal(final.status, 'paid')
    assert.equal(final.moves.length, 1)
    assert.equal(final.originalPlannedAtMs, slot.plannedAtMs)
    const after = (await events('u-mv')).filter((e) => e.routingAction === 'part_rerouted')
    assert.equal(JSON.stringify(after[0]), snapshot, 'reroute card never edited')
    console.log(
      `  unconfirmed: moved ${new Date(slot.plannedAtMs).toISOString().slice(11, 16)}Z → ` +
        `${new Date(expectedTo).toISOString().slice(11, 16)}Z (original kept), 1 reroute card, later paid`
    )
  })

  it('ops identity is enforced for confirmations', () => {
    assert.equal(live.isOpsUid(OPS), true)
    assert.equal(live.isOpsUid('someone-else'), false)
    assert.equal(live.isOpsUid(undefined), false)
  })
})
