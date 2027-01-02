/**
 * Phase D — book vault-cycle margin from recorded bank and USDC evidence.
 * Quoted ticket rates and the hourly mid are not used.
 */
import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { FALLBACK_USD_ZAR } from './capitalDeskBridge'
import {
  marginFromEvidence,
  missingEvidenceRows,
  realisedRatesFromEvidence,
  type CycleEvidence,
} from './cycleEvidence'
import { attributeCycleMarginFromLegs, type TaggedSettlementLeg } from './settlementFunding'

function db() {
  return admin.firestore()
}

/** Cycle D commits ~15:00 SAST D → settle ~09:xx SAST D+1. */
export function cycleMarginWindowMs(cycleDay: string): { fromMs: number; toMs: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cycleDay)
  if (!m) {
    const now = Date.now()
    return { fromMs: now - 24 * 3600_000, toMs: now }
  }
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  // Same-day vault can fund from 09:30 SAST; cycle commit is 15:00 SAST.
  const fromMs = Date.UTC(y, mo - 1, d, 7, 30, 0)
  // Next cycle starts at 09:30 SAST. The end of this window is exclusive.
  const toMs = Date.UTC(y, mo - 1, d + 1, 7, 30, 0)
  return { fromMs, toMs }
}

const QUERY_LIMIT = 500

async function loadSettledPath(
  settlementPath: string,
  fromMs: number,
  toMs: number
): Promise<{ legs: TaggedSettlementLeg[]; truncated: boolean }> {
  let snap: FirebaseFirestore.QuerySnapshot
  try {
    snap = await db()
      .collection('transactions')
      .where('settlementPath', '==', settlementPath)
      .where('settledAt', '>=', admin.firestore.Timestamp.fromMillis(fromMs))
      .where('settledAt', '<', admin.firestore.Timestamp.fromMillis(toMs))
      .limit(QUERY_LIMIT)
      .get()
  } catch (err) {
    functions.logger.warn('[capitalMargin] settledAt query failed; trying createdAt', err)
    snap = await db()
      .collection('transactions')
      .where('settlementPath', '==', settlementPath)
      .where('createdAt', '>=', admin.firestore.Timestamp.fromMillis(fromMs))
      .where('createdAt', '<', admin.firestore.Timestamp.fromMillis(toMs))
      .limit(QUERY_LIMIT)
      .get()
  }
  return {
    legs: snap.docs.map((d) => d.data() as TaggedSettlementLeg),
    truncated: snap.size >= QUERY_LIMIT,
  }
}

export async function loadReserveInstantTxs(fromMs: number, toMs: number) {
  const [instant, early] = await Promise.all([
    loadSettledPath('reserve_instant', fromMs, toMs),
    loadSettledPath('reserve_early_clear', fromMs, toMs),
  ])
  return {
    legs: [...instant.legs, ...early.legs],
    truncated: instant.truncated || early.truncated,
  }
}

export async function bookCorridorMarginForCycle(params: {
  cycleDay: string
  nowMs?: number
}): Promise<{
  cycleDay: string
  spreadMzn: number
  marginUsdc: number
  marginVaultUsdc: number
  marginDeskUsdc: number
  txCount: number
  taggedCount: number
  vaultLegCount: number
  vaultFundedZar: number
  evidenceComplete: boolean
  missingReason: 'untagged_legs' | 'incomplete_rates' | 'query_truncated' | 'attribution_mismatch' | null
  usdMzn: number
  fromMs: number
  toMs: number
  source: 'realised_evidence' | 'pending'
  realisedLoss: boolean
}> {
  const nowMs = params.nowMs ?? Date.now()
  const window = cycleMarginWindowMs(params.cycleDay)
  const toMs = Math.min(window.toMs, nowMs)
  const loaded = await loadReserveInstantTxs(window.fromMs, toMs)
  const evidenceSnap = await db().collection('vaultCycleEvidence').doc(params.cycleDay).get()
  const evidence = evidenceSnap.exists ? (evidenceSnap.data() as CycleEvidence) : null
  const realised = realisedRatesFromEvidence(evidence)
  const fromEvidence = marginFromEvidence(evidence)
  const missingRows = missingEvidenceRows(evidence, 1)

  const usdMzn = realised?.usdMzn || 0
  const legs = realised
    ? loaded.legs.map((leg) => ({
        ...leg,
        sellRateMZNperZAR: realised.sellMznPerZar,
        costRateMZNperZAR: realised.costMznPerZar,
      }))
    : []
  const attributed = attributeCycleMarginFromLegs({
    legs,
    usdMzn: usdMzn || 1,
    cycleDay: params.cycleDay,
    queryTruncated: loaded.truncated,
  })

  const evidenceComplete = Boolean(fromEvidence) && missingRows.length === 0 && !loaded.truncated
  const marginVaultUsdc = evidenceComplete ? fromEvidence!.marginVaultUsdc : 0
  const marginDeskUsdc = evidenceComplete ? attributed.marginDeskUsdc : 0
  const marginTotalUsdc = evidenceComplete
    ? Math.round((marginVaultUsdc + Math.max(0, marginDeskUsdc)) * 1e6) / 1e6
    : 0
  const vaultFundedZar = evidenceComplete
    ? Number(evidence?.payment?.amountZar) || attributed.vaultFundedZar
    : 0
  const missingReason = loaded.truncated
    ? 'query_truncated'
    : missingRows.length || !fromEvidence
      ? 'incomplete_rates'
      : attributed.missingReason

  await db()
    .collection('vaultCycles')
    .doc(params.cycleDay)
    .set(
      {
        marginUsdc: marginTotalUsdc,
        marginTotalUsdc,
        marginVaultUsdc,
        marginDeskUsdc,
        corridorSpreadMzn: evidenceComplete ? attributed.spreadMzn : 0,
        corridorMarginTxCount: attributed.txCount,
        corridorMarginTaggedCount: attributed.taggedCount,
        corridorVaultLegCount: evidenceComplete ? Math.max(1, attributed.vaultLegCount) : 0,
        corridorVaultFundedZar: vaultFundedZar,
        corridorMarginUsdMzn: usdMzn,
        corridorMarginFromMs: window.fromMs,
        corridorMarginToMs: toMs,
        evidenceComplete,
        evidenceMissingReason: evidenceComplete ? null : missingReason,
        evidenceMissing: missingRows,
        realisedLoss: evidenceComplete ? fromEvidence!.realisedLoss : false,
        marginSource: evidenceComplete ? 'realised_evidence' : 'pending',
        usdZarUsed: realised?.usdcZarRate || null,
        marginBookedAtMs: nowMs,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )

  return {
    cycleDay: params.cycleDay,
    spreadMzn: evidenceComplete ? attributed.spreadMzn : 0,
    marginUsdc: marginTotalUsdc,
    marginVaultUsdc,
    marginDeskUsdc,
    txCount: attributed.txCount,
    taggedCount: attributed.taggedCount,
    vaultLegCount: evidenceComplete ? Math.max(1, attributed.vaultLegCount) : 0,
    vaultFundedZar,
    evidenceComplete,
    missingReason: evidenceComplete ? null : missingReason,
    usdMzn,
    fromMs: window.fromMs,
    toMs,
    source: evidenceComplete ? 'realised_evidence' : 'pending',
    realisedLoss: evidenceComplete ? fromEvidence!.realisedLoss : false,
  }
}

/** Kept for typing consumers that still import FALLBACK_USD_ZAR via this module. */
export { FALLBACK_USD_ZAR }
