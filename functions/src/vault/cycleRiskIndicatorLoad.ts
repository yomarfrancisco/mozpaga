/**
 * Read-only loader for observed cycle-risk indicators.
 * Missing sources stay null. This does not write settlement state.
 */

import * as admin from 'firebase-admin'
import { buildLiveOpportunity } from './capitalOpportunityStore'
import {
  buildCycleRiskIndicators,
  MIN_DEPLOYED_USDC,
  type CycleRiskIndicators,
} from './cycleRiskIndicators'
import { loadLatestFloatSnapshot } from './vaultFloatSnapshot'

function db() {
  return admin.firestore()
}

export async function loadObservedCycleRiskIndicators(
  nowMs: number = Date.now()
): Promise<CycleRiskIndicators> {
  const [cyclesSnap, floatLatest, opportunity, eurobond, peg, beliefs] =
    await Promise.all([
      db()
        .collection('vaultCycles')
        .orderBy('committedAtMs', 'desc')
        .limit(60)
        .get()
        .catch(() => null),
      loadLatestFloatSnapshot().catch(() => null),
      buildLiveOpportunity(nowMs).catch(() => null),
      db().collection('marketRisk').doc('eurobond_mz').get().catch(() => null),
      db().collection('marketRisk').doc('usdc_peg').get().catch(() => null),
      db().collection('routeBeliefs').limit(200).get().catch(() => null),
    ])

  const cycleRows = cyclesSnap
    ? cyclesSnap.docs.map((d) => {
        const x = d.data() || {}
        return {
          status: String(x.status || ''),
          filledUsdc: Number(x.filledUsdc),
        }
      })
    : null
  const settled = cycleRows?.filter((c) => c.status === 'settled') ?? null
  const bond = eurobond?.exists ? eurobond.data() || {} : null
  const pegData = peg?.exists ? peg.data() || {} : null
  const floatAt = floatLatest && floatLatest.atMs > 0 ? floatLatest.atMs : null

  return buildCycleRiskIndicators({
    nowMs,
    float:
      floatLatest && floatAt
        ? {
            atMs: floatAt,
            suppliedUsdc: floatLatest.suppliedUsdc,
            usedUsdc: floatLatest.usedUsdc,
            idleUsdc: floatLatest.idleUsdc,
            offeredUsdc: floatLatest.offeredUsdc,
          }
        : null,
    opportunity: opportunity
      ? {
          atMs: nowMs,
          demandUsdc: opportunity.demandUsdc,
          filledUsdc: opportunity.filledUsdc,
        }
      : null,
    settledCycleCount: settled ? settled.length : null,
    cyclesWithDeployedCapital: settled
      ? settled.filter((c) => Number.isFinite(c.filledUsdc) && c.filledUsdc >= MIN_DEPLOYED_USDC)
          .length
      : null,
    routeBeliefCount: beliefs ? beliefs.size : null,
    routeBeliefObservedAtMs: beliefs ? nowMs : null,
    eurobond: bond
      ? {
          spreadBps: bond.spreadBps == null ? null : Number(bond.spreadBps),
          priceDate: bond.priceDate == null ? null : String(bond.priceDate),
          stale: bond.stale === true,
          atMs: Number(bond.atMs) || null,
        }
      : null,
    peg: pegData
      ? {
          price: pegData.price == null ? null : Number(pegData.price),
          atMs: Number(pegData.atMs) || null,
        }
      : null,
  })
}
