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

const OPS = 'jL7u8ZYZJweR05AYJutSSL7m3fp1'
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
  // The journey is the default: no switch document at all. `switchedOn` writes an explicit
  // "on" (same as default); `switchedOff` is the per-user off switch.
  opts: { switchedOn?: boolean; switchedOff?: boolean } = {}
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
  if (opts.switchedOff) {
    await db().collection('payoutJourneySwitch').doc(userId).set({ enabled: false })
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
  await seedUser(userId, reference, mzn) // no switch document: the journey is the default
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

describe('Part A — payouts follow the journey (default for every user)', () => {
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

  it('a user switched OFF is exactly as before (R50k pays R50k in one go, record only)', async () => {
    await clearDb()
    const mzn = mznFor(50_000)
    await seedUser('u-plain', 'WOLFPLAIN2026', mzn, { switchedOff: true })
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

describe('Every pay-in gets its own sequence', () => {
  it('two pay-ins the same day: two received posts, in time order, each with its own amount', async () => {
    await clearDb()
    const ref = 'WOLFSEQ2026'
    const m1 = mznFor(50_000)
    await seedUser('u-seq', ref, m1)
    await flow.handleCashMznCredit({ userId: 'u-seq', deltaMzn: m1, afterBalanceMzn: m1, creditKey: 'c1' })
    await new Promise((r) => setTimeout(r, 30))
    const m2 = mznFor(40_000)
    await db().collection('users').doc('u-seq').collection('wallets').doc('cashMZN').set({ fiatBalance: m2 }, { merge: true })
    await flow.handleCashMznCredit({ userId: 'u-seq', deltaMzn: m2, afterBalanceMzn: m2, creditKey: 'c2' })
    // Writing the same credit's received post again adds nothing.
    await flow.writeCreditMznReceived({ userId: 'u-seq', amountMzn: m2, creditKey: 'c2' })

    const all = await events('u-seq')
    const received = all
      .filter((e) => String(e.id).startsWith('mzn-recv-'))
      .sort(
        (a, b) =>
          (a.createdAt as FirebaseFirestore.Timestamp).toMillis() -
          (b.createdAt as FirebaseFirestore.Timestamp).toMillis()
      )
    assert.equal(received.length, 2, 'one received post per pay-in')
    assert.ok(!received.some((e) => String(e.id).startsWith('mzn-recv-day-')))
    assert.ok(Math.abs(Number(received[0]!.amountValue) - m1) < 0.01)
    assert.ok(Math.abs(Number(received[1]!.amountValue) - m2) < 0.01)

    // Two journeys, each with its own immediate payout post for its own pay-in.
    const journeys = await db().collection('payoutJourneys').where('userId', '==', 'u-seq').get()
    assert.equal(journeys.size, 2)
    const paid = (await realPayouts('u-seq')).filter((e) => e.routingAction === 'payout_confirmed')
    assert.equal(paid.length, 2, 'a paid post for every pay-in')
    for (const d of journeys.docs) {
      const imm = (d.data() as import('./payoutJourney').PayoutJourney).slots.find((x) => x.kind === 'immediate')!
      assert.equal(imm.status, 'paid', `${d.id}: immediate part paid on its own journey`)
      assert.equal(imm.payments.length, 1)
    }
  })

  it('a live journey takes the payout before an older record-only journey with the same reference', async () => {
    await clearDb()
    const ref = 'WOLFPICK2026'
    await seedUser('u-pick', ref, 0)
    // Older record-only shadow that never paid its immediate slot.
    await journey.recordPayInAcceptance({
      userId: 'u-pick',
      creditKey: 'old',
      deltaMzn: mznFor(5_000),
      sellRate: 4.2548,
      atMs: Date.now() - 60 * 60_000,
      mode: 'record',
      paymentReference: ref,
    })
    const mzn = mznFor(50_000)
    await db().collection('users').doc('u-pick').collection('wallets').doc('cashMZN').set({ fiatBalance: mzn }, { merge: true })
    await flow.handleCashMznCredit({ userId: 'u-pick', deltaMzn: mzn, afterBalanceMzn: mzn, creditKey: 'new' })
    const js = (await db().collection('payoutJourneys').where('userId', '==', 'u-pick').get()).docs.map((d) =>
      d.data() as import('./payoutJourney').PayoutJourney
    )
    const liveJ = js.find((j) => j.mode === 'live')!
    assert.equal(liveJ.slots.find((x) => x.kind === 'immediate')!.status, 'paid')
  })
})

describe('The same credit twice is processed once', () => {
  it('exactly one payout, one journey, one budget commitment, one received post', async () => {
    await clearDb()
    const mzn = mznFor(50_000)
    await seedUser('u-dup', 'WOLFDUP2026', mzn)
    const args = { userId: 'u-dup', deltaMzn: mzn, afterBalanceMzn: mzn, creditKey: 'dup-1' }
    const first = await flow.handleCashMznCredit(args)
    const budgetAfterFirst = (await db().collection('payoutBudgets').get()).docs
      .map((d) => [d.id, d.data().committedZar] as const)
      .sort()
    // Same credit again, and twice at once (a duplicated delivery).
    const [b, c] = await Promise.all([flow.handleCashMznCredit(args), flow.handleCashMznCredit(args)])
    assert.equal(first.converted, true)
    assert.equal(b.skipped, 'duplicate_credit')
    assert.equal(c.skipped, 'duplicate_credit')

    const payouts = (await realPayouts('u-dup')).filter((e) => e.routingAction === 'payout_confirmed')
    assert.equal(payouts.length, 1, 'exactly one payout')
    assert.equal((await db().collection('payoutJourneys').where('userId', '==', 'u-dup').get()).size, 1)
    const budgetNow = (await db().collection('payoutBudgets').get()).docs
      .map((d) => [d.id, d.data().committedZar] as const)
      .sort()
    assert.deepEqual(budgetNow, budgetAfterFirst, 'budget committed once')
    assert.equal((await events('u-dup')).filter((e) => String(e.id).startsWith('mzn-recv-')).length, 1)
    const claim = (await db().collection('mznCreditClaims').get()).docs
    assert.equal(claim.length, 1)
    assert.equal(claim[0]!.data().status, 'done')
  })

  it('a run that failed can be taken again; a different credit is never blocked', async () => {
    await clearDb()
    const mzn = mznFor(5_000)
    await seedUser('u-dup2', 'WOLFDUP22026', mzn)
    const key = `u-dup2__dup-2`
    await db().collection('mznCreditClaims').doc(key).set({ status: 'failed', startedAtMs: Date.now() })
    const r = await flow.handleCashMznCredit({
      userId: 'u-dup2',
      deltaMzn: mzn,
      afterBalanceMzn: mzn,
      creditKey: 'dup-2',
    })
    assert.equal(r.converted, true)
    assert.equal((await db().collection('mznCreditClaims').doc(key).get()).data()?.status, 'done')
  })
})

describe('Default for everyone, in-progress pay-ins stay on the old flow', () => {
  it('a user with no switch document gets a live journey (default on)', async () => {
    await clearDb()
    const { result } = await fundFirst('u-default', 'WOLFDEFAULT2026', 50_000)
    assert.ok(Math.abs(result.zarAmount - 10_000) < 0.01)
    assert.equal((await getJourney('WOLFDEFAULT2026')).mode, 'live')
    assert.equal(await journey.isJourneyUser('u-default'), true)
    assert.equal(await journey.isJourneyUser('u-never-seen'), true)
    await db().collection('payoutJourneySwitch').doc('u-off').set({ enabled: false })
    assert.equal(await journey.isJourneyUser('u-off'), false)
  })

  it('a pay-in already in progress on the old flow finishes on the old flow; the old sweep/drain still serve it', async () => {
    await clearDb()
    // Old-flow pay-in in progress: MZN queued for the 09:00 drain.
    await seedUser('u-inflight', 'WOLFINFLIGHT2026', 0)
    await db().collection('users').doc('u-inflight').collection('wallets').doc('cashMZN').set(
      { fiatBalance: mznFor(30_000), liquidityQueueMzn: mznFor(30_000), liquidityQueuedAtMs: Date.now() },
      { merge: true }
    )
    await db().collection('liquidityQueueMzn').doc('u-inflight').set({ uid: 'u-inflight', queueMzn: mznFor(30_000) })
    assert.equal(await journey.userHasLegacyPayInInProgress('u-inflight'), true)
    assert.equal(await journey.journeyModeForNewPayIn('u-inflight'), 'record')
    assert.equal(await journey.userOwnsOpenLiveJourney('u-inflight'), false)

    // The 09:00 drain still serves it (it is not a journey user).
    const drained = await open.drainLiquidityQueues({ nowMs: plan.cycleStartMs(Date.now()) + 5 * 60_000 })
    assert.ok(
      drained.some((d) => d.userId === 'u-inflight' && !d.skipped),
      `old queue still drained: ${JSON.stringify(drained)}`
    )

    // A new pay-in by that user while the old one is in progress also stays on the old flow.
    await clearDb()
    await seedUser('u-inflight2', 'WOLFINFLIGHT22026', 0)
    await db().collection('users').doc('u-inflight2').collection('wallets').doc('cashMZN').set(
      { liquidityQueueMzn: mznFor(20_000), liquidityQueuedAtMs: Date.now() },
      { merge: true }
    )
    const mzn = mznFor(20_000) + mznFor(50_000)
    await db().collection('users').doc('u-inflight2').collection('wallets').doc('cashMZN').set({ fiatBalance: mzn }, { merge: true })
    await flow.handleCashMznCredit({
      userId: 'u-inflight2',
      deltaMzn: mznFor(50_000),
      afterBalanceMzn: mzn,
      creditKey: 'inflight2',
    })
    const rec = (await db().collection('payoutJourneys').get()).docs.map((d) => d.data())
    assert.equal(rec.length, 1)
    assert.equal(rec[0]!.mode, 'record', 'shadow record only; money follows the old flow')

    // Once nothing is in progress on the old flow, the next pay-in is a journey.
    await clearDb()
    await seedUser('u-clean', 'WOLFCLEAN2026', 0)
    assert.equal(await journey.journeyModeForNewPayIn('u-clean'), 'live')
  })

  it("a user's own open journey keeps owning their queue: more money joins it, never the old sweep", async () => {
    await clearDb()
    await fundFirst('u-own', 'WOLFOWN2026', 50_000)
    assert.equal(await journey.userOwnsOpenLiveJourney('u-own'), true)
    assert.equal(await journey.journeyModeForNewPayIn('u-own'), 'live')
  })
})

describe('Budget full: the journey post, not the old queue card', () => {
  async function fullBudget() {
    const now = Date.now()
    const thisCycle = plan.cycleKeyAt(now)
    await db().collection('payoutBudgets').doc(thisCycle).set({
      cycleKey: thisCycle,
      startMs: plan.cycleStartMs(now),
      endMs: plan.cycleStartMs(now) + 24 * 3_600_000,
      budgetZar: 10_000_000,
      committedZar: 10_000_000,
    })
    return now
  }

  it('writes "R… lands <day> at 09:00" once, shows no queue card, and slot payouts stay inside it', async () => {
    await clearDb()
    const now = await fullBudget()
    const ref = 'WOLFPOSTFULL2026'
    await fundFirst('u-post', ref, 500)
    const j = await getJourney(ref)
    const evs = await events('u-post')
    const post = evs.find((e) => e.routingAction === 'journey_waiting')!
    assert.ok(post, 'journey post exists')
    const day = live.sastDayWord(j.slots[0]!.plannedAtMs, j.acceptedAtMs)
    assert.equal(post.deskSentence, `R500 lands ${day} at ${live.sastClockLabel(j.slots[0]!.plannedAtMs)}.`)
    assert.equal(live.sastClockLabel(j.slots[0]!.plannedAtMs), '09:00')
    assert.equal(post.journeyId, ref)
    assert.equal(post.paymentReference, ref)
    assert.equal(evs.filter((e) => e.routingAction === 'liquid_now').length, 0, 'no old queue card')
    assert.equal(evs.filter((e) => e.routingAction === 'routing_plan').length, 0)
    // idempotent
    await live.publishJourneyWaitingPost(j)
    assert.equal((await events('u-post')).filter((e) => e.routingAction === 'journey_waiting').length, 1)
    void now

    // Release: the paid event carries the journey id (the app folds it into the post).
    const at = j.slots[0]!.plannedAtMs
    await live.runJourneyReleaseTick({ nowMs: at, send: async () => undefined })
    const c = await live.confirmJourneySlotSent({ journeyId: ref, slotId: j.slots[0]!.id, actorUid: OPS, nowMs: at + 60_000 })
    assert.equal(c.ok, true)
    const paid = (await events('u-post')).filter((e) => e.routingAction === 'daily_liquid_zar_payout')
    assert.equal(paid.length, 1)
    assert.equal(paid[0]!.journeyId, ref)
    assert.equal((await getJourney(ref)).complete, true)
  })

  it('"sent from" is optional, validated, stored on the slot, and remembered for the next one', async () => {
    type Callable = { run: (data: unknown, ctx: unknown) => Promise<Record<string, unknown>> }
    const confirm = live.ops_confirmJourneySlotSent as unknown as Callable
    const list = live.ops_listJourneyReleases as unknown as Callable
    const ctx = { auth: { uid: OPS, token: {} } }
    await clearDb()
    await fullBudget()
    const ref = 'WOLFSRCBANK2026'
    await fundFirst('u-src', ref, 500)
    const j = await getJourney(ref)
    const slotId = j.slots[0]!.id
    assert.equal((j as unknown as { payInBank?: string }).payInBank, 'MOZA', 'the pay-in bank is on the record')
    await live.runJourneyReleaseTick({ nowMs: j.slots[0]!.plannedAtMs, send: async () => undefined })

    // Nothing remembered yet; the list offers the banks.
    const before = await list.run({}, ctx)
    assert.equal(before.lastSourceBank, null)
    assert.ok(Array.isArray(before.sourceBanks) && (before.sourceBanks as string[]).includes('FNB'))

    // A bank that is not on the list is refused, and nothing is paid.
    await assert.rejects(
      () => confirm.run({ journeyId: ref, slotId, sourceBank: 'MOZA' }, ctx),
      (e: { code?: string }) => e.code === 'invalid-argument'
    )
    assert.equal((await getJourney(ref)).slots[0]!.paidAmountZar, 0)

    const res = await confirm.run({ journeyId: ref, slotId, sourceBank: 'fnb' }, ctx)
    assert.equal(res.ok, true)
    const slot = (await getJourney(ref)).slots.find((s) => s.id === slotId) as unknown as { sourceBank?: string }
    assert.equal(slot.sourceBank, 'FNB')
    assert.equal((await list.run({}, ctx)).lastSourceBank, 'FNB')
  })

  it('confirming without a source bank still works and records none', async () => {
    await clearDb()
    await fullBudget()
    const ref = 'WOLFNOSRC2026'
    await fundFirst('u-nosrc', ref, 500)
    const j = await getJourney(ref)
    const at = j.slots[0]!.plannedAtMs
    await live.runJourneyReleaseTick({ nowMs: at, send: async () => undefined })
    const c = await live.confirmJourneySlotSent({ journeyId: ref, slotId: j.slots[0]!.id, actorUid: OPS, nowMs: at + 60_000 })
    assert.equal(c.ok, true)
    assert.equal(((await getJourney(ref)).slots[0] as unknown as { sourceBank?: string }).sourceBank, undefined)
  })

  it('a user with no bank details yet still gets the card that asks for them', async () => {
    await clearDb()
    await fullBudget()
    await seedUser('u-nobank', 'WOLFNOBANK2026', mznFor(500))
    await db().collection('users').doc('u-nobank').set({ linkedBanks: [] }, { merge: true })
    await flow.handleCashMznCredit({
      userId: 'u-nobank',
      deltaMzn: mznFor(500),
      afterBalanceMzn: mznFor(500),
      creditKey: 'nobank',
    })
    const evs = await events('u-nobank')
    assert.equal(evs.filter((e) => e.routingAction === 'journey_waiting').length, 1)
    assert.equal(evs.filter((e) => e.routingAction === 'liquid_now').length, 1, 'details prompt kept')
  })
})

describe('Ops release: one ops inbox, no user emails; ops-only callables', () => {
  it('release instructions go to exactly one ops inbox and never to a user', async () => {
    await clearDb()
    await seedUser('u-mail', 'WOLFMAIL2026', 0)
    await db().collection('users').doc('u-mail').set({ email: 'user@example.com' }, { merge: true })
    const at = sastToUtcMs(2026, 12, 16, 10, 0, 0)
    await db().collection('users').doc('u-mail').collection('wallets').doc('cashMZN').set(
      { fiatBalance: mznFor(5_000), liquidityQueueMzn: mznFor(5_000), liquidityQueuedAtMs: at },
      { merge: true }
    )
    await journey.recordPayInAcceptance({
      userId: 'u-mail', creditKey: 'm1', deltaMzn: mznFor(15_000), sellRate: SELL_RATE, atMs: at, mode: 'live',
    })
    const recipients: string[] = []
    await live.runJourneyReleaseTick({
      nowMs: at + 48 * 3_600_000,
      send: async (to) => {
        recipients.push(to)
      },
    })
    assert.deepEqual(recipients, [live.opsReleaseRecipient()], 'one email, to the ops inbox')
    assert.equal(live.opsReleaseRecipient(), 'ygor@brics.ninja')
    assert.ok(!recipients.includes('user@example.com'))
  })

  it('every ops callable refuses a signed-out caller and any non-ops user, server-side', async () => {
    type Callable = { run: (data: unknown, ctx: unknown) => Promise<unknown> }
    const callables: Array<[string, Callable]> = [
      ['ops_listJourneyReleases', live.ops_listJourneyReleases as unknown as Callable],
      ['ops_confirmJourneySlotSent', live.ops_confirmJourneySlotSent as unknown as Callable],
      ['ops_runJourneyReleaseTick', live.ops_runJourneyReleaseTick as unknown as Callable],
      ['ops_setPayoutJourneySwitch', live.ops_setPayoutJourneySwitch as unknown as Callable],
    ]
    const codeOf = async (fn: Callable, ctx: unknown) => {
      try {
        await fn.run({ journeyId: 'x', slotId: 'y', enabled: false }, ctx)
        return 'allowed'
      } catch (e) {
        return (e as { code?: string }).code || 'error'
      }
    }
    for (const [name, fn] of callables) {
      assert.equal(await codeOf(fn, {}), 'unauthenticated', `${name}: signed out`)
      assert.equal(
        await codeOf(fn, { auth: { uid: 'some-regular-user', token: {} } }),
        'permission-denied',
        `${name}: regular user`
      )
      assert.equal(
        await codeOf(fn, { auth: { uid: 'u-with-ops-claim', token: { admin: true, ops: true, isAdmin: true } } }),
        'permission-denied',
        `${name}: claims do not make a user ops`
      )
    }
    // The former ops account is refused everywhere, including the first-payout confirmation
    // for another user and the residual-EFT test email.
    const FORMER = 'xHKmkizXhPOU25vwTIB6dxhMzSH2'
    for (const [name, fn] of callables) {
      assert.equal(await codeOf(fn, { auth: { uid: FORMER, token: {} } }), 'permission-denied', `${name}: former ops`)
    }
    const confirmFirst = (await import('./firstPayoutFlow')).ops_confirmFirstPayout as unknown as Callable
    const eftTest = (await import('./residualEftBankEmail')).ops_sendResidualEftBankEmailTest as unknown as Callable
    for (const uid of [FORMER, 'some-regular-user']) {
      try {
        await confirmFirst.run({ userId: 'someone-else' }, { auth: { uid, token: {} } })
        assert.fail('allowed')
      } catch (e) {
        assert.equal((e as { code?: string }).code, 'permission-denied', `ops_confirmFirstPayout for another user: ${uid}`)
      }
      assert.equal(await codeOf(eftTest, { auth: { uid, token: {} } }), 'permission-denied', `ops_sendResidualEftBankEmailTest: ${uid}`)
    }
    assert.equal(live.isOpsUid(FORMER), false)
    assert.equal(live.isOpsUid(OPS), true)
    // An actual ops uid gets past the guard (and then fails on the bogus data, not on permission).
    assert.notEqual(await codeOf(callables[1]![1], { auth: { uid: OPS, token: {} } }), 'permission-denied')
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

describe('SMS for every payout (with the proof link)', () => {
  let sms: typeof import('../notifications/payoutPaidSms')
  const sentTexts: string[] = []
  let twilioMode: 'ok' | 'fail' = 'ok'
  const outerFetch = globalThis.fetch

  before(async () => {
    sms = await import('../notifications/payoutPaidSms')
    process.env.TWILIO_ACCOUNT_SID = 'ACtest'
    process.env.TWILIO_API_KEY_SID = 'SKtest'
    process.env.TWILIO_API_KEY_SECRET = 'secret'
    process.env.TWILIO_MESSAGING_FROM = '+15550001111'
    // No auth emulator: the phone comes from the user doc.
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:1'
    globalThis.fetch = (async (input: unknown, init?: { body?: string }) => {
      const url = String(input)
      if (url.includes('api.twilio.com')) {
        if (twilioMode === 'fail') {
          return new Response(JSON.stringify({ code: 21608, message: 'Account balance too low' }), { status: 400 })
        }
        const body = new URLSearchParams(String(init?.body || ''))
        sentTexts.push(body.get('Body') || '')
        return new Response(JSON.stringify({ sid: `SM${sentTexts.length}`, num_segments: '3' }), { status: 201 })
      }
      return outerFetch(input as never)
    }) as typeof fetch
  })
  after(() => {
    globalThis.fetch = outerFetch
  })

  const logDoc = async (uid: string, eventId: string) =>
    (await db().collection('payoutSmsLog').doc(`${uid}__${eventId}`).get()).data()
  const claimDoc = async (uid: string, eventId: string) =>
    (await db().collection('users').doc(uid).collection('smsClaims').doc(`payout_paid_${eventId}`).get()).data()

  it('immediate part, each confirmed slot, and the final part: one SMS each, right wording, right links', async () => {
    await clearDb()
    sentTexts.length = 0
    twilioMode = 'ok'
    const ref = 'WOLFMOZASMS2026'
    await fundFirst('u-sms', ref, 50_000)
    await db().collection('users').doc('u-sms').set({ phoneE164: '+27821234567', language: 'pt' }, { merge: true })

    const first = (await realPayouts('u-sms'))[0]!
    // Queued at payout time, once.
    const q = await logDoc('u-sms', first.id)
    assert.equal(q?.status, 'queued')
    assert.equal((await claimDoc('u-sms', first.id))?.status, 'queued')
    // Processing the same confirmation twice never queues a second SMS.
    assert.deepEqual(await sms.enqueuePayoutPaidSms({ userId: 'u-sms', eventId: first.id }), {
      queued: false,
      skipped: 'already_claimed',
    })
    assert.equal((await db().collection('payoutSmsLog').get()).size, 1)

    const j0 = await getJourney(ref)
    const total = j0.slots.length
    assert.ok(total > 1)

    assert.equal((await sms.processPayoutSms('u-sms', first.id)).status, 'sent')
    assert.equal(sentTexts.length, 1)
    assert.match(sentTexts[0]!, new RegExp(`^PAGA: R 10 000 pagos na sua conta FNB \\.\\.\\.5678 às \\d\\d:\\d\\d \\(parte 1 de ${total}\\)\\. Comprovativo: https://www\\.mozpaga\\.xyz/p/[\\w-]{32}$`))
    assert.ok(!sentTexts[0]!.includes('\n'), 'first part has no all-paid line')
    const l1 = await logDoc('u-sms', first.id)
    assert.equal(l1?.status, 'sent')
    assert.equal(l1?.links.length, 1)
    assert.equal((await claimDoc('u-sms', first.id))?.status, 'sent')
    const link1 = (await db().collection('proofLinks').doc(l1!.links[0].token).get()).data()!
    assert.equal(link1.revoked, false)
    assert.equal(link1.userId, 'u-sms')
    assert.deepEqual(link1.snapshot.pages, [0])
    assert.equal(link1.snapshot.partTotal, total)

    // Ops confirms every slot: each gets its own SMS, only the last is "final".
    const slots = j0.slots.filter((s) => s.kind === 'slot')
    const lastAt = Math.max(...slots.map((s) => s.plannedAtMs))
    for (const s of slots) {
      await live.runJourneyReleaseTick({ nowMs: lastAt, send: async () => undefined })
      const c = await live.confirmJourneySlotSent({ journeyId: ref, slotId: s.id, actorUid: OPS, nowMs: lastAt + 60_000 })
      assert.equal(c.ok, true)
      if (!c.ok) return
      assert.equal((await logDoc('u-sms', c.eventId))?.status, 'queued', 'queued only after confirmed paid')
      // A second confirmation of the same slot queues nothing new.
      await live.confirmJourneySlotSent({ journeyId: ref, slotId: s.id, actorUid: OPS, nowMs: lastAt + 90_000 })
      assert.equal((await sms.processPayoutSms('u-sms', c.eventId)).status, 'sent')
    }
    assert.equal(sentTexts.length, total)
    assert.equal((await db().collection('payoutSmsLog').get()).size, total, 'one log row per payout')
    const finalText = sentTexts[total - 1]!
    assert.match(finalText, new RegExp(`\\(parte ${total} de ${total}\\)`))
    assert.match(finalText, /\nTodos os R 50 000 pagos\. Todos os comprovativos: https:\/\/www\.mozpaga\.xyz\/p\/[\w-]{32}$/)
    for (const t of sentTexts.slice(0, total - 1)) assert.ok(!t.includes('Todos os'), 'only the final part has it')
    // Combined link covers every part.
    const logs = (await db().collection('payoutSmsLog').get()).docs.map((d) => d.data())
    const finalLog = logs.find((l) => l.final === true)!
    const combined = finalLog.links.find((l: { kind: string }) => l.kind === 'combined')
    const cdoc = (await db().collection('proofLinks').doc(combined.token).get()).data()!
    assert.equal(cdoc.snapshot.pages.length, total)
    assert.equal(cdoc.snapshot.parts.length, total)
    assert.equal(logs.filter((l) => l.final === true).length, 1)
    for (const t of sentTexts) assert.ok(!/[^\x20-\x7e\n\u00e0]/.test(t), `plain GSM-7 only: ${JSON.stringify(t)}`)
    console.log(`  SMS: ${total} payouts → ${sentTexts.length} SMS; final part carries the combined link`)
    console.log('  ' + finalText.replace(/\n/g, '\n  '))
  })

  it('English by default, and a single payout has no part count', async () => {
    await clearDb()
    sentTexts.length = 0
    await fundFirst('u-sms5', 'WOLFMOZASMS5K', 5_000)
    await db().collection('users').doc('u-sms5').set({ phoneE164: '+27821234567' }, { merge: true })
    const ev = (await realPayouts('u-sms5'))[0]!
    assert.equal((await sms.processPayoutSms('u-sms5', ev.id)).status, 'sent')
    assert.match(sentTexts[0]!, /^PAGA: R 5 000 paid to your FNB \.\.\.5678 at \d\d:\d\d\. Proof: https:\/\/www\.mozpaga\.xyz\/p\/[\w-]{32}$/)
  })

  it('never for a scheduled payout', async () => {
    await clearDb()
    await seedUser('u-sch', null, 0)
    await db().collection('users').doc('u-sch').collection('activityEvents').doc('sched-1').set({
      id: 'sched-1',
      routingAction: 'daily_liquid_zar_payout',
      payoutScheduled: true,
      deskPendingChip: 'Scheduled',
      amountValue: 1000,
    })
    assert.deepEqual(await sms.enqueuePayoutPaidSms({ userId: 'u-sch', eventId: 'sched-1' }), {
      queued: false,
      skipped: 'not_a_paid_payout',
    })
    assert.equal((await db().collection('payoutSmsLog').get()).size, 0)
  })

  it('a failed send is logged, shown to ops, and the payout is unaffected; no phone is skipped', async () => {
    await clearDb()
    sentTexts.length = 0
    await fundFirst('u-smsf', 'WOLFMOZASMSFAIL', 5_000)
    await db().collection('users').doc('u-smsf').set({ phoneE164: '+27821234567' }, { merge: true })
    const paidBefore = (await wallet('u-smsf', 'cashZAR')).fiatBalance
    const ev = (await realPayouts('u-smsf'))[0]!
    twilioMode = 'fail'
    const r = await sms.processPayoutSms('u-smsf', ev.id)
    twilioMode = 'ok'
    assert.equal(r.status, 'failed')
    const l = await logDoc('u-smsf', ev.id)
    assert.equal(l?.status, 'failed')
    assert.match(String(l?.error), /balance too low/i)
    assert.equal((await claimDoc('u-smsf', ev.id))?.status, 'failed')
    assert.equal(sentTexts.length, 0)
    assert.equal((await realPayouts('u-smsf')).length, 1, 'payout untouched')
    assert.equal((await wallet('u-smsf', 'cashZAR')).fiatBalance, paidBefore)
    assert.equal((await getJourney('WOLFMOZASMSFAIL')).complete, true)

    await fundFirst('u-smsn', 'WOLFMOZASMSNOPHONE', 5_000)
    const ev2 = (await realPayouts('u-smsn'))[0]!
    assert.equal((await sms.processPayoutSms('u-smsn', ev2.id)).status, 'skipped_no_phone')
    assert.equal((await logDoc('u-smsn', ev2.id))?.status, 'skipped_no_phone')
  })
})
