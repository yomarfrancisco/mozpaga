/**
 * Phase B cycle jobs:
 * - 15:00 SAST: commit open vault offers against desk ZAR shortfall (as USDC demand)
 * - 09:35 SAST: settle yesterday's cycle from realised vault-leg margin
 */
import * as functions from 'firebase-functions'
import * as admin from 'firebase-admin'
import { refreshNextOpenBookings } from '../treasury/nextOpenBooking'
import {
  FX_HOURLY_COLLECTION,
  FX_RISK_SNAPSHOT_COLLECTION,
  FX_RISK_SNAPSHOT_ID,
} from '../fx/mznZarRepricingRisk'
import {
  FALLBACK_USD_ZAR,
  cycleDayToSettleAt,
  demandUsdcFromDeskPlan,
} from './capitalDeskBridge'
import { bookCorridorMarginForCycle } from './capitalMarginBook'
import {
  capitalCommitCycle,
  capitalPayPendingRewards,
  capitalSettleCycle,
  sastCycleDayKey,
} from './capitalOps'
import { decideCycleRewards, type CycleMarginEvidence } from './settlementFunding'
import {
  recordCommitOpportunity,
  recordSettleOpportunity,
} from './capitalOpportunityStore'
import { writeGoalSnapshot } from './goalProofsOps'

function db() {
  return admin.firestore()
}

async function readUsdZar(): Promise<number> {
  try {
    const snap = await db().collection(FX_RISK_SNAPSHOT_COLLECTION).doc(FX_RISK_SNAPSHOT_ID).get()
    const fromRisk = Number(snap.data()?.usdZar)
    if (Number.isFinite(fromRisk) && fromRisk > 0) return fromRisk
  } catch (err) {
    functions.logger.warn('[capitalCycle] risk snapshot usdZar failed', err)
  }
  try {
    const hourly = await db()
      .collection(FX_HOURLY_COLLECTION)
      .orderBy('providerUpdatedAt', 'desc')
      .limit(1)
      .get()
    const fromHourly = Number(hourly.docs[0]?.data()?.usdZar)
    if (Number.isFinite(fromHourly) && fromHourly > 0) return fromHourly
  } catch (err) {
    functions.logger.warn('[capitalCycle] hourly usdZar failed', err)
  }
  return FALLBACK_USD_ZAR
}

export async function runCapitalCommitFromDesk(params?: {
  nowMs?: number
  cycleReturnPct?: number
  lockHours?: number
}): Promise<Record<string, unknown>> {
  const nowMs = params?.nowMs ?? Date.now()
  const cycleDay = sastCycleDayKey(nowMs)
  const cycleRef = db().collection('vaultCycles').doc(cycleDay)
  const existing = await cycleRef.get()
  if (existing.exists && String(existing.data()?.status) === 'committed') {
    return {
      ok: true,
      skipped: 'already_committed',
      cycleDay,
      filledUsdc: Number(existing.data()?.filledUsdc) || 0,
    }
  }
  if (existing.exists && String(existing.data()?.status) === 'settled') {
    return { ok: true, skipped: 'already_settled', cycleDay }
  }

  const plan = await refreshNextOpenBookings({ nowMs })
  const usdZar = await readUsdZar()
  const demand = demandUsdcFromDeskPlan(
    plan.bookings.map((b) => ({ wantZar: b.wantZar, bookedZar: b.bookedZar })),
    usdZar
  )
  const cycleReturnPct = params?.cycleReturnPct ?? 1
  const lockHours = params?.lockHours ?? 18

  const result = await capitalCommitCycle({
    demandUsdc: demand.demandUsdc,
    cycleReturnPct,
    lockHours,
    cycleDay,
    nowMs,
  })

  // Quoted claim for the opportunity feed only — never used as realised settle margin.
  const expectedMarginUsdc = Math.round(result.filledUsdc * (cycleReturnPct / 100) * 1e6) / 1e6

  await cycleRef.set(
    {
      shortfallZar: demand.shortfallZar,
      demandUsdc: demand.demandUsdc,
      usdZarUsed: demand.usdZar,
      expectedMarginUsdc,
      deskOpenAtMs: plan.openAtMs,
      deskDayKey: plan.dayKey,
      source: 'desk_shortfall',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  )

  await recordCommitOpportunity({
    cycleDay,
    demandUsdc: demand.demandUsdc,
    filledUsdc: result.filledUsdc,
    cycleReturnPct,
    lockHours,
    expectedMarginUsdc,
    shortfallZar: demand.shortfallZar,
    usdZar: demand.usdZar,
    nowMs,
  })

  functions.logger.info('[capitalCycle] commit', {
    cycleDay,
    ...demand,
    filledUsdc: result.filledUsdc,
    fills: result.fills.length,
  })

  return { ok: true, ...result, ...demand, expectedMarginUsdc }
}

function evidenceFromBook(
  booked: Awaited<ReturnType<typeof bookCorridorMarginForCycle>> | null
): CycleMarginEvidence | null {
  if (!booked) return null
  return {
    evidenceComplete: booked.evidenceComplete,
    missingReason: booked.evidenceComplete
      ? null
      : booked.missingReason || 'untagged_legs',
    txCount: booked.txCount,
    taggedCount: booked.taggedCount,
    vaultLegCount: booked.vaultLegCount,
    marginTotalUsdc: booked.marginUsdc,
    marginVaultUsdc: booked.marginVaultUsdc,
    marginDeskUsdc: booked.marginDeskUsdc,
    vaultFundedZar: booked.vaultFundedZar,
    spreadMzn: booked.spreadMzn,
    realisedLoss: booked.realisedLoss === true,
  }
}

export async function runCapitalSettleFromCycle(params?: {
  nowMs?: number
  cycleDay?: string
  marginUsdc?: number
  providerSharePct?: number
  settledByUid?: string | null
}): Promise<Record<string, unknown>> {
  const nowMs = params?.nowMs ?? Date.now()
  const cycleDay = params?.cycleDay || cycleDayToSettleAt(nowMs)
  const cycleRef = db().collection('vaultCycles').doc(cycleDay)
  const cycleSnap = await cycleRef.get()
  if (!cycleSnap.exists) {
    return { ok: true, skipped: 'no_cycle', cycleDay }
  }
  const cycle = cycleSnap.data() || {}
  const status = String(cycle.status || '')
  if (status === 'settled' && cycle.rewardsPending !== true) {
    return { ok: true, skipped: 'already_settled', cycleDay }
  }
  if (
    status !== 'committed' &&
    status !== 'principal_returned' &&
    !(Number(cycle.filledUsdc) > 0)
  ) {
    return { ok: true, skipped: 'not_committed', cycleDay, status: cycle.status }
  }

  const filledUsdc = Number(cycle.filledUsdc) || 0
  const cycleReturnPct = Number(cycle.cycleReturnPct) || 1
  const manual = params?.marginUsdc != null
  const settledByUid = params?.settledByUid || null

  let evidenceUsdZar = 0
  if (filledUsdc > 0 && !manual) {
    const { missingEvidenceRows, realisedRatesFromEvidence } = await import('./cycleEvidence')
    const evidenceSnap = await db().collection('vaultCycleEvidence').doc(cycleDay).get()
    const evidence = evidenceSnap.exists
      ? (evidenceSnap.data() as import('./cycleEvidence').CycleEvidence)
      : null
    const missing = missingEvidenceRows(evidence, filledUsdc)
    if (missing.length) {
      await cycleRef.set(
        {
          evidenceMissing: missing,
          statementPublish: false,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      return { ok: true, skipped: 'evidence_incomplete', cycleDay, missing }
    }
    evidenceUsdZar = realisedRatesFromEvidence(evidence)?.usdcZarRate || 0
  }
  const usdZar =
    evidenceUsdZar > 0
      ? evidenceUsdZar
      : Number(cycle.usdZarUsed) > 0
        ? Number(cycle.usdZarUsed)
        : FALLBACK_USD_ZAR

  let booked: Awaited<ReturnType<typeof bookCorridorMarginForCycle>> | null = null
  let bookFailed = false
  try {
    booked = await bookCorridorMarginForCycle({ cycleDay, nowMs })
  } catch (err) {
    bookFailed = true
    functions.logger.warn('[capitalCycle] corridor margin book failed', err)
  }

  const decision = decideCycleRewards({
    evidence: evidenceFromBook(booked),
    bookFailed,
    filledUsdc,
    usdZar,
    vaultZarAttributedZar: Number(cycle.vaultZarAttributedZar) || 0,
  })

  if (filledUsdc > 0 && !manual && (bookFailed || !booked?.evidenceComplete || decision.rewardsPending)) {
    await cycleRef.set(
      {
        evidenceMissing: booked?.missingReason ? [booked.missingReason] : cycle.evidenceMissing || ['evidence'],
        statementPublish: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    return {
      ok: true,
      skipped: 'evidence_incomplete',
      cycleDay,
      missing: booked?.missingReason || 'evidence',
      booked,
    }
  }

  // Manual admin settlement records the supplied realised vault margin and who did it.
  const rewardsPending = manual ? false : decision.rewardsPending
  const marginVaultUsdc = manual
    ? Math.max(0, Number(params?.marginUsdc) || 0)
    : decision.marginVaultUsdc
  const marginDeskUsdc = manual ? decision.marginDeskUsdc : decision.marginDeskUsdc
  const marginTotalUsdc = manual
    ? Math.round((marginVaultUsdc + marginDeskUsdc) * 1e6) / 1e6
    : decision.marginTotalUsdc
  const marginSource = manual ? 'manual' : rewardsPending ? 'pending' : 'realised_evidence'
  if (manual) {
    await cycleRef.set(
      { statementPublish: false, marginSource: 'manual' },
      { merge: true }
    )
  }

  if (!(filledUsdc > 0) && status !== 'principal_returned') {
    await cycleRef.set(
      {
        status: 'settled',
        marginUsdc: marginTotalUsdc,
        settledAtMs: nowMs,
        marginSource: booked?.evidenceComplete ? 'realised_evidence' : 'empty',
        rewardsPending: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    return { ok: true, skipped: 'empty_fill', cycleDay, booked }
  }

  if (status === 'principal_returned' || cycle.rewardsPending === true) {
    if (rewardsPending) {
      return { ok: true, skipped: 'rewards_still_pending', cycleDay, booked }
    }
    const paid = await capitalPayPendingRewards({
      cycleDay,
      marginVaultUsdc,
      marginDeskUsdc,
      marginTotalUsdc,
      deployedVaultUsdc: decision.deployedVaultUsdc,
      providerSharePct: params?.providerSharePct,
      nowMs,
    })
    return { ok: true, paidPending: true, marginSource, booked, ...paid }
  }

  const result = await capitalSettleCycle({
    cycleDay,
    marginVaultUsdc,
    marginDeskUsdc,
    marginTotalUsdc,
    rewardsPending,
    deployedVaultUsdc: manual ? filledUsdc : decision.deployedVaultUsdc,
    providerSharePct: params?.providerSharePct,
    marginSource,
    manual,
    settledByUid,
    nowMs,
  })

  await recordSettleOpportunity({
    cycleDay,
    filledUsdc: result.totalUsedUsdc || filledUsdc,
    cycleReturnPct,
    lockHours: Number(cycle.lockHours) || 18,
    realizedMarginUsdc: rewardsPending ? 0 : marginTotalUsdc,
    demandUsdc: Number(cycle.demandUsdc) || 0,
    shortfallZar: cycle.shortfallZar == null ? null : Number(cycle.shortfallZar),
    usdZar: cycle.usdZarUsed == null ? null : Number(cycle.usdZarUsed),
    nowMs,
  })

  try {
    await writeGoalSnapshot({ nowMs, cycleDay })
  } catch (err) {
    functions.logger.warn('[capitalCycle] goal snapshot after settle failed', err)
  }

  functions.logger.info('[capitalCycle] settle', {
    marginUsdc: marginTotalUsdc,
    marginSource,
    booked,
    ...result,
  })

  return {
    ok: true,
    marginUsdc: marginTotalUsdc,
    marginSource,
    booked,
    ...result,
  }
}

/** 15:00 SAST — lock offers into today's cycle from desk shortfall. */
export const vault_commitCapitalFromDesk = functions
  .region('us-central1')
  .pubsub.schedule('0 15 * * *')
  .timeZone('Africa/Johannesburg')
  .onRun(async () => {
    const out = await runCapitalCommitFromDesk()
    functions.logger.info('[vault_commitCapitalFromDesk]', out)
    return null
  })

/** 09:35 SAST — settle after morning drain so reserve_instant spreads exist. */
export const vault_settleCapitalAtReturn = functions
  .region('us-central1')
  .pubsub.schedule('35 9 * * *')
  .timeZone('Africa/Johannesburg')
  .onRun(async () => {
    const out = await runCapitalSettleFromCycle()
    functions.logger.info('[vault_settleCapitalAtReturn]', out)
    return null
  })

/** Manual / smoke: commit from current desk plan. */
export const vault_runDeskCapitalCommit = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    return runCapitalCommitFromDesk()
  })

/** Manual / smoke: settle return cycle (default: yesterday). */
export const vault_runDeskCapitalSettle = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    const settledByUid = assertAdmin(context)
    return runCapitalSettleFromCycle({
      cycleDay: data?.cycleDay ? String(data.cycleDay) : undefined,
      marginUsdc: data?.marginUsdc != null ? Number(data.marginUsdc) : undefined,
      settledByUid: data?.marginUsdc != null ? settledByUid : null,
    })
  })

/** Manual / smoke: book corridor spread margin onto a cycle without settling. */
export const vault_bookCorridorMargin = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    const cycleDay = String(data?.cycleDay || cycleDayToSettleAt())
    const booked = await bookCorridorMarginForCycle({ cycleDay })
    return { ok: true, ...booked }
  })
