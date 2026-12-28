/**
 * Payout journey — the record.
 *
 * One `payoutJourneys/{paymentReference}` doc per accepted pay-in.
 *
 *  - `recordPayInAcceptance` runs when a cashMZN credit is accepted. It fixes
 *    the plan (immediate part + slots on the release times), commits the cycle
 *    budget, and stores both. The plan is never regenerated.
 *  - `reconcilePayoutEvent` runs after the existing system makes a real payout.
 *    It fills the journey's slots in order (earliest first; a slot can be partly
 *    paid) or flags what it cannot place.
 *  - `markJourneySlotsDue` flips passed slots planned → due. Nothing is dropped.
 *
 * `mode: 'record'` journeys only observe the existing flow (everyone by default).
 * `mode: 'live'` journeys belong to switched-on users: payouts follow the
 * journey (see payoutJourneyLive.ts).
 *
 * Every legacy call site wraps these in `safely`: a failure here must never
 * change how or when money is paid for users that are not switched on.
 */

import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { resolveUserPaymentReference } from './orderPayInRef'
import { PAY_IN_BANK } from './payoutJourneyConfig'
import {
  DAILY_PAYOUT_BUDGET_ZAR,
  MAX_PLAN_CYCLES,
  CYCLE_MS,
  allocatePayout,
  cycleKeyAt,
  cycleStartMs,
  flipDueSlots,
  releaseNextAtFor,
  planPayoutJourney,
  summarizeJourney,
  type CycleCommitment,
  type JourneyPlan,
  type JourneySlot,
} from './payoutJourneyPlan'

export const PAYOUT_JOURNEYS = 'payoutJourneys'
export const PAYOUT_BUDGETS = 'payoutBudgets'
export const PAYOUT_JOURNEY_FLAGS = 'payoutJourneyFlags'

export const JOURNEY_SCHEMA_VERSION = 2

/** Events the existing system writes when it really pays out. */
const PAYOUT_ROUTING_ACTIONS = new Set(['payout_confirmed', 'daily_liquid_zar_payout'])

export type JourneyFlagType =
  | 'no_payment_reference'
  | 'plan_horizon_exceeded'
  | 'paid_ahead_of_plan'
  | 'payout_exceeds_journey'
  | 'payout_after_complete'
  | 'payout_without_open_slot'
  | 'journey_record_failed'

export type JourneyFlag = {
  type: JourneyFlagType
  severity: 'info' | 'warn'
  atMs: number
  eventId?: string
  amountZar?: number
  detail?: string
}

export type JourneyMode = 'record' | 'live'

export type PayoutJourney = {
  schemaVersion: number
  journeyId: string
  userId: string
  mode: JourneyMode
  paymentReference: string | null
  creditKey: string
  acceptedAtMs: number
  mznAccepted: number
  sellRate: number
  totalZar: number
  immediateZar: number
  acceptedCycle: CycleCommitment
  cycleCommitments: CycleCommitment[]
  unplacedZar: number
  slots: JourneySlot[]
  /** Real money applied to slots. paidZar + unmatchedPayoutZar = real payouts seen. */
  paidZar: number
  complete: boolean
  completedAtMs: number | null
  nextSlotAtMs: number | null
  nextPlannedAtMs: number | null
  /** Live journeys: earliest time ops must release a slot (null for record mode / nothing open). */
  releaseNextAtMs: number | null
  /** Real bank we pay (from the user's payout details / the first real payout). */
  payoutBankTag: string | null
  /** Bank the pay-in landed at (route start on the stream). */
  payInBank?: string
  matchedEventIds: string[]
  /** Real payout money the journey had no room for (kept so nothing is lost). */
  unmatchedEventIds: string[]
  unmatchedPayoutZar: number
  flags: JourneyFlag[]
  createdAtMs: number
  updatedAtMs: number
}

/**
 * Per-user OFF switch. The journey is the default for every user and every new
 * pay-in; only `payoutJourneySwitch/{uid}.enabled === false` turns it off (that
 * user's new pay-ins then stay on the current flow). It lives in its own
 * collection (clients can read their own doc, only Cloud Functions / ops can write)
 * because a user can edit their own `users/{uid}` document.
 */
export const JOURNEY_SWITCH_COLLECTION = 'payoutJourneySwitch'

export async function isJourneyUser(userId: string): Promise<boolean> {
  try {
    const snap = await admin.firestore().collection(JOURNEY_SWITCH_COLLECTION).doc(userId).get()
    return snap.data()?.enabled !== false
  } catch {
    // Can't read the switch → don't start a new journey; the current flow is the safe path.
    return false
  }
}

/**
 * True while the user has a live journey that is not finished. Its money (queued
 * MZN, held ZAR) belongs to the journey: the legacy sweep, drain and synthetic plan
 * must leave it alone.
 */
export async function userOwnsOpenLiveJourney(userId: string): Promise<boolean> {
  try {
    const snap = await db().collection(PAYOUT_JOURNEYS).where('userId', '==', userId).get()
    return snap.docs.some((d) => {
      const j = d.data() as Partial<PayoutJourney>
      return j.mode === 'live' && j.complete !== true
    })
  } catch {
    return false
  }
}

/**
 * A pay-in that was already in progress on the current flow when the journey became
 * the default: queued MZN residual, or a first payout still waiting for details /
 * payout. Those finish on the current flow, and so does anything this user pays in
 * until they do (the queue is one balance — mixing the two flows on it would pay the
 * same money twice).
 */
export async function userHasLegacyPayInInProgress(userId: string): Promise<boolean> {
  try {
    const wallets = db().collection('users').doc(userId).collection('wallets')
    const [mzn, zar] = await Promise.all([wallets.doc('cashMZN').get(), wallets.doc('cashZAR').get()])
    const queued = Number(mzn.data()?.liquidityQueueMzn || 0)
    if (queued > 0.005) return true
    const z = zar.data() || {}
    const status = String(z.firstPayoutStatus || '')
    return z.firstPayoutHold === true || status === 'awaiting_details' || status === 'awaiting_payout'
  } catch {
    return true
  }
}

/** How a brand-new pay-in is handled. */
export async function journeyModeForNewPayIn(userId: string): Promise<JourneyMode> {
  if (!(await isJourneyUser(userId))) return 'record'
  // The user's own open live journey owns the queue: more money joins it.
  if (await userOwnsOpenLiveJourney(userId)) return 'live'
  if (await userHasLegacyPayInInProgress(userId)) return 'record'
  return 'live'
}

export function db(): FirebaseFirestore.Firestore {
  return admin.firestore()
}

export function sanitizeId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^\w.-]+/g, '-')
    .slice(0, 140)
}

export function roundMajor(n: number): number {
  return Math.round(n * 100) / 100
}

export function journeyRef(journeyId: string): FirebaseFirestore.DocumentReference {
  return db().collection(PAYOUT_JOURNEYS).doc(journeyId)
}

function budgetRef(cycleKey: string): FirebaseFirestore.DocumentReference {
  return db().collection(PAYOUT_BUDGETS).doc(cycleKey)
}

// ─────────────────────────────────────────────────────────────────────────────
// Acceptance
// ─────────────────────────────────────────────────────────────────────────────

export type AcceptanceResult =
  | { created: true; journeyId: string; journey: PayoutJourney }
  | { created: false; journeyId: string; reason: 'already_recorded' }
  | { created: false; journeyId: null; reason: 'dust' }

export async function recordPayInAcceptance(params: {
  userId: string
  creditKey: string
  deltaMzn: number
  sellRate: number
  atMs?: number
  mode?: JourneyMode
  /** Tests / ops can pin the reference; normally resolved the same way payouts are stamped. */
  paymentReference?: string | null
  payoutBankTag?: string | null
}): Promise<AcceptanceResult> {
  const sellRate = Number(params.sellRate) || 0
  const totalZar = sellRate > 0 ? roundMajor(Number(params.deltaMzn) / sellRate) : 0
  if (!(totalZar > 0.005)) return { created: false, journeyId: null, reason: 'dust' }

  const acceptedAtMs = params.atMs ?? Date.now()
  const paymentReference =
    (params.paymentReference === undefined
      ? await resolveUserPaymentReference(params.userId)
      : params.paymentReference) || null
  const creditKey = sanitizeId(params.creditKey) || `t${acceptedAtMs}`
  const baseId = paymentReference ? sanitizeId(paymentReference) : `credit-${creditKey}`
  const altId = `${baseId}__${creditKey}`.slice(0, 180)

  return db().runTransaction(async (t): Promise<AcceptanceResult> => {
    // ── reads (all before any write) ──────────────────────────────────────
    const baseSnap = await t.get(journeyRef(baseId))
    let journeyId = baseId
    if (baseSnap.exists) {
      if (baseSnap.data()?.creditKey === creditKey) {
        return { created: false, journeyId: baseId, reason: 'already_recorded' }
      }
      // Same reference, a later credit → its own record, never a rewrite.
      const altSnap = await t.get(journeyRef(altId))
      if (altSnap.exists) return { created: false, journeyId: altId, reason: 'already_recorded' }
      journeyId = altId
    }

    const start0 = cycleStartMs(acceptedAtMs)
    const budgetDocs: Array<FirebaseFirestore.DocumentSnapshot> = []
    const readCycles = async (upTo: number) => {
      const refs: FirebaseFirestore.DocumentReference[] = []
      for (let k = budgetDocs.length; k < upTo; k++) {
        refs.push(budgetRef(cycleKeyAt(start0 + k * CYCLE_MS)))
      }
      if (refs.length) budgetDocs.push(...(await t.getAll(...refs)))
    }
    const remainingFrom = (snaps: FirebaseFirestore.DocumentSnapshot[]) =>
      snaps.map((s) => {
        const d = s.data() || {}
        const budget = Number(d.budgetZar) > 0 ? Number(d.budgetZar) : DAILY_PAYOUT_BUDGET_ZAR
        return Math.max(0, roundMajor(budget - (Number(d.committedZar) || 0)))
      })

    let cyclesRead = 4
    let plan: JourneyPlan
    for (;;) {
      await readCycles(cyclesRead)
      plan = planPayoutJourney({
        journeyId,
        totalZar,
        nowMs: acceptedAtMs,
        remainingBudgetZar: remainingFrom(budgetDocs),
      })
      if (!plan.needsMoreCycles) break
      cyclesRead = Math.min(MAX_PLAN_CYCLES, cyclesRead * 2)
    }

    // ── writes ────────────────────────────────────────────────────────────
    const budgetBefore = new Map(budgetDocs.map((s) => [s.id, s.data() || {}]))
    for (const c of plan.cycleCommitments) {
      const prior = budgetBefore.get(c.cycleKey) || {}
      t.set(
        budgetRef(c.cycleKey),
        {
          cycleKey: c.cycleKey,
          startMs: c.startMs,
          endMs: c.endMs,
          budgetZar: Number(prior.budgetZar) > 0 ? Number(prior.budgetZar) : DAILY_PAYOUT_BUDGET_ZAR,
          committedZar: roundMajor((Number(prior.committedZar) || 0) + c.committedZar),
          updatedAtMs: acceptedAtMs,
        },
        { merge: true }
      )
    }

    const flags: JourneyFlag[] = []
    if (!paymentReference) {
      flags.push({
        type: 'no_payment_reference',
        severity: 'info',
        atMs: acceptedAtMs,
        detail: 'No fund_intro / fund_wire reference found at acceptance.',
      })
    }
    if (plan.unplacedZar > 0.004) {
      flags.push({
        type: 'plan_horizon_exceeded',
        severity: 'warn',
        atMs: acceptedAtMs,
        amountZar: plan.unplacedZar,
        detail: `Not placed within ${MAX_PLAN_CYCLES} cycles.`,
      })
    }

    const summary = summarizeJourney(plan.slots, plan.totalZar, plan.unplacedZar)
    const acceptedCycle: CycleCommitment = plan.cycleCommitments.find(
      (c) => c.cycleKey === cycleKeyAt(acceptedAtMs)
    ) || {
      cycleKey: cycleKeyAt(acceptedAtMs),
      startMs: start0,
      endMs: start0 + CYCLE_MS,
      committedZar: 0,
      budgetRemainingBeforeZar: remainingFrom(budgetDocs.slice(0, 1))[0] ?? DAILY_PAYOUT_BUDGET_ZAR,
    }

    const journey: PayoutJourney = {
      schemaVersion: JOURNEY_SCHEMA_VERSION,
      journeyId,
      userId: params.userId,
      mode: params.mode ?? 'record',
      paymentReference,
      creditKey,
      acceptedAtMs,
      mznAccepted: roundMajor(Number(params.deltaMzn) || 0),
      sellRate,
      totalZar: plan.totalZar,
      immediateZar: plan.immediateZar,
      acceptedCycle,
      cycleCommitments: plan.cycleCommitments,
      unplacedZar: plan.unplacedZar,
      slots: plan.slots,
      paidZar: summary.paidZar,
      complete: summary.complete,
      completedAtMs: null,
      nextSlotAtMs: summary.nextSlotAtMs,
      nextPlannedAtMs: summary.nextPlannedAtMs,
      releaseNextAtMs: (params.mode ?? 'record') === 'live' ? releaseNextAtFor(plan.slots) : null,
      payoutBankTag: params.payoutBankTag ?? null,
      payInBank: PAY_IN_BANK,
      matchedEventIds: [],
      unmatchedEventIds: [],
      unmatchedPayoutZar: 0,
      flags,
      createdAtMs: acceptedAtMs,
      updatedAtMs: acceptedAtMs,
    }
    t.set(journeyRef(journeyId), journey)
    return { created: true, journeyId, journey }
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Reconcile (real payouts made by the existing flow)
// ─────────────────────────────────────────────────────────────────────────────

export type ReconcileOutcome =
  | {
      outcome: 'matched'
      journeyId: string
      applied: Array<{ slotId: string; amountZar: number }>
      excessZar: number
      complete: boolean
    }
  | {
      outcome: 'flagged'
      type: JourneyFlagType | 'no_journey' | 'ambiguous_journey'
      journeyId: string | null
    }
  | { outcome: 'noop'; reason: string }

type RealPayout = {
  userId: string
  eventId: string
  amountZar: number
  paidAtMs: number
  paymentReference: string | null
  bankTag: string | null
}

async function readRealPayout(userId: string, eventId: string): Promise<RealPayout | null> {
  const snap = await db()
    .collection('users')
    .doc(userId)
    .collection('activityEvents')
    .doc(eventId)
    .get()
  if (!snap.exists) return null
  const data = snap.data() || {}
  if (!PAYOUT_ROUTING_ACTIONS.has(String(data.routingAction || ''))) return null
  // Same "is it paid yet" test the existing system uses.
  if (data.payoutScheduled === true) return null
  if (/^scheduled$/i.test(String(data.deskPendingChip || data.deskStatusChip || ''))) return null
  const amountZar = roundMajor(Number(data.amountValue || 0))
  if (!(amountZar > 0.005)) return null
  const created = data.createdAt
  const createdMs =
    created && typeof created.toMillis === 'function'
      ? created.toMillis()
      : typeof created === 'number'
        ? created
        : 0
  const paidAtMs =
    (Number(data.payoutPaidAtMs) > 0 ? Number(data.payoutPaidAtMs) : 0) || createdMs || Date.now()
  let paymentReference = String(data.paymentReference || '').trim() || null
  // The existing system stamps the reference after the payout (and for
  // payout_confirmed on a different doc), so resolve it the same way it does.
  if (!paymentReference) paymentReference = await resolveUserPaymentReference(userId)
  const bankTag = String(data.payoutBankTag || '').trim() || null
  return { userId, eventId, amountZar, paidAtMs, paymentReference, bankTag }
}

async function flagWithoutJourney(
  payout: RealPayout,
  type: 'no_journey' | 'ambiguous_journey',
  nowMs: number
): Promise<void> {
  await db()
    .collection(PAYOUT_JOURNEY_FLAGS)
    .doc(sanitizeId(`${payout.userId}__${payout.eventId}`))
    .set(
      {
        type,
        severity: 'warn',
        userId: payout.userId,
        eventId: payout.eventId,
        amountZar: payout.amountZar,
        paidAtMs: payout.paidAtMs,
        paymentReference: payout.paymentReference,
        createdAtMs: nowMs,
      },
      { merge: true }
    )
}

function pickJourney(
  docs: FirebaseFirestore.QueryDocumentSnapshot[],
  paymentReference: string | null
): { id: string | null; ambiguous: boolean } {
  const rows = docs
    .map((d) => ({ id: d.id, data: d.data() as PayoutJourney }))
    .sort((a, b) => a.data.acceptedAtMs - b.data.acceptedAtMs)
  if (paymentReference) {
    const byRef = rows.filter((r) => r.data.paymentReference === paymentReference)
    if (byRef.length) {
      // Several pay-ins can share a reference: the real payout goes to the one
      // still waiting for its immediate part, else the oldest unfinished one.
      // A live journey owns its own immediate part, so it is preferred over an older
      // record-only journey that shares the reference and never paid its immediate slot.
      const waits = (r: (typeof byRef)[number]) =>
        r.data.slots.some((s) => s.kind === 'immediate' && s.status !== 'paid')
      const waitingImmediate = byRef.find((r) => r.data.mode === 'live' && waits(r)) || byRef.find(waits)
      const open = byRef.find((r) => r.data.mode === 'live' && !r.data.complete) || byRef.find((r) => !r.data.complete)
      return { id: (waitingImmediate || open || byRef[byRef.length - 1]!).id, ambiguous: false }
    }
  }
  // No reference match: only adopt a reference-less journey if it's the only open one.
  const orphans = rows.filter((r) => !r.data.paymentReference && !r.data.complete)
  if (orphans.length === 1) return { id: orphans[0]!.id, ambiguous: false }
  return { id: null, ambiguous: orphans.length > 1 }
}

export async function reconcilePayoutEvent(params: {
  userId: string
  eventId: string
  nowMs?: number
}): Promise<ReconcileOutcome> {
  const nowMs = params.nowMs ?? Date.now()
  const payout = await readRealPayout(params.userId, params.eventId)
  if (!payout) return { outcome: 'noop', reason: 'not_a_paid_payout_event' }

  const owned = await db()
    .collection(PAYOUT_JOURNEYS)
    .where('userId', '==', params.userId)
    .limit(100)
    .get()
  // One real payout is applied once, whichever journey took it.
  for (const d of owned.docs) {
    const j = d.data() as PayoutJourney
    if (j.matchedEventIds.includes(payout.eventId) || j.unmatchedEventIds.includes(payout.eventId)) {
      return { outcome: 'noop', reason: 'already_reconciled' }
    }
  }
  const picked = pickJourney(owned.docs, payout.paymentReference)
  if (!picked.id) {
    const type = picked.ambiguous ? 'ambiguous_journey' : 'no_journey'
    await flagWithoutJourney(payout, type, nowMs)
    return { outcome: 'flagged', type, journeyId: null }
  }

  const ref = journeyRef(picked.id)
  return db().runTransaction(async (t): Promise<ReconcileOutcome> => {
    const snap = await t.get(ref)
    if (!snap.exists) return { outcome: 'noop', reason: 'journey_missing' }
    const j = snap.data() as PayoutJourney
    if (j.matchedEventIds.includes(payout.eventId) || j.unmatchedEventIds.includes(payout.eventId)) {
      return { outcome: 'noop', reason: 'already_reconciled' }
    }

    const flipped = flipDueSlots(j.slots, Math.max(nowMs, payout.paidAtMs))
    const flags = [...j.flags]
    const alloc = j.complete
      ? { slots: flipped, applied: [], excessZar: payout.amountZar }
      : allocatePayout(flipped, payout, j.mode === 'live' ? { kinds: ['immediate'] } : undefined)

    const appliedZar = roundMajor(alloc.applied.reduce((s, a) => s + a.amountZar, 0))
    const aheadZar = roundMajor(alloc.applied.filter((a) => a.ahead).reduce((s, a) => s + a.amountZar, 0))
    if (aheadZar > 0.004) {
      flags.push({
        type: 'paid_ahead_of_plan',
        severity: 'info',
        atMs: nowMs,
        eventId: payout.eventId,
        amountZar: aheadZar,
        detail: 'Real payout landed on slot(s) whose release time had not come yet.',
      })
    }
    let flagType: JourneyFlagType | null = null
    if (alloc.excessZar > 0.004) {
      flagType = j.complete
        ? 'payout_after_complete'
        : appliedZar > 0.004
          ? 'payout_exceeds_journey'
          : 'payout_without_open_slot'
      flags.push({
        type: flagType,
        severity: 'warn',
        atMs: nowMs,
        eventId: payout.eventId,
        amountZar: alloc.excessZar,
        detail: j.complete
          ? 'Journey already paid in full.'
          : 'Real payout is larger than what the journey still owed.',
      })
    }

    const summary = summarizeJourney(alloc.slots, j.totalZar, j.unplacedZar)
    const hasExcess = alloc.excessZar > 0.004
    t.update(ref, {
      slots: alloc.slots,
      flags,
      matchedEventIds: appliedZar > 0.004 ? [...j.matchedEventIds, payout.eventId] : j.matchedEventIds,
      unmatchedEventIds: hasExcess ? [...j.unmatchedEventIds, payout.eventId] : j.unmatchedEventIds,
      unmatchedPayoutZar: roundMajor(j.unmatchedPayoutZar + (hasExcess ? alloc.excessZar : 0)),
      paidZar: summary.paidZar,
      complete: summary.complete,
      completedAtMs: summary.complete ? j.completedAtMs ?? payout.paidAtMs : null,
      nextSlotAtMs: summary.nextSlotAtMs,
      nextPlannedAtMs: summary.nextPlannedAtMs,
      releaseNextAtMs: j.mode === 'live' ? releaseNextAtFor(alloc.slots) : null,
      payoutBankTag: j.payoutBankTag || payout.bankTag || null,
      updatedAtMs: nowMs,
    })

    if (appliedZar <= 0.004) {
      return { outcome: 'flagged', type: flagType!, journeyId: j.journeyId }
    }
    return {
      outcome: 'matched',
      journeyId: j.journeyId,
      applied: alloc.applied.map((a) => ({ slotId: a.slotId, amountZar: a.amountZar })),
      excessZar: alloc.excessZar,
      complete: summary.complete,
    }
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Due sweep (record keeping only)
// ─────────────────────────────────────────────────────────────────────────────

export async function markJourneySlotsDue(nowMs: number = Date.now(), limit = 200): Promise<number> {
  const snap = await db()
    .collection(PAYOUT_JOURNEYS)
    .where('nextPlannedAtMs', '<=', nowMs)
    .limit(limit)
    .get()
  let updated = 0
  for (const doc of snap.docs) {
    await db().runTransaction(async (t) => {
      const fresh = await t.get(doc.ref)
      if (!fresh.exists) return
      const j = fresh.data() as PayoutJourney
      if (j.complete) return
      const slots = flipDueSlots(j.slots, nowMs)
      const summary = summarizeJourney(slots, j.totalZar, j.unplacedZar)
      t.update(doc.ref, {
        slots,
        nextSlotAtMs: summary.nextSlotAtMs,
        nextPlannedAtMs: summary.nextPlannedAtMs,
        updatedAtMs: nowMs,
      })
      updated += 1
    })
  }
  return updated
}

/** Record-mode journeys: flip passed slots planned → due. Live journeys use the release tick. */
export const tx_markPayoutJourneySlotsDue = functions
  .region('us-central1')
  .pubsub.schedule('every 15 minutes')
  .timeZone('Africa/Johannesburg')
  .onRun(async () => {
    const n = await safely('markJourneySlotsDue', () => markJourneySlotsDue())
    functions.logger.info('[payoutJourney] due sweep', { updated: n })
  })

/** Wrap legacy call sites: log and swallow, never throw into the payout path. */
export async function safely<T>(label: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    const result = await fn()
    if (label === 'release tick') {
      const { writeOpsHeartbeat } = await import('../ops/heartbeat')
      await writeOpsHeartbeat('payoutJourneyReleaseTick')
    }
    return result
  } catch (error) {
    functions.logger.warn(`[payoutJourney] ${label} failed (payout unaffected)`, {
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}
