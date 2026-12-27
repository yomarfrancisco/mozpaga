/**
 * Phase D — load reserve_instant spreads for a vault cycle window and book realised margin.
 */
import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { FX_HOURLY_COLLECTION } from '../fx/mznZarRepricingRisk'
import { FALLBACK_USD_ZAR } from './capitalDeskBridge'
import { attributeCycleMarginFromLegs, type TaggedSettlementLeg } from './settlementFunding'

function db() {
  return admin.firestore()
}

const FALLBACK_USD_MZN = 64

async function readUsdMzn(): Promise<number> {
  try {
    const hourly = await db()
      .collection(FX_HOURLY_COLLECTION)
      .orderBy('providerUpdatedAt', 'desc')
      .limit(1)
      .get()
    const v = Number(hourly.docs[0]?.data()?.usdMzn)
    if (Number.isFinite(v) && v > 0) return v
  } catch (err) {
    functions.logger.warn('[capitalMargin] usdMzn read failed', err)
  }
  return FALLBACK_USD_MZN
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
  source: 'corridor_spread' | 'pending'
  realisedLoss: boolean
}> {
  const nowMs = params.nowMs ?? Date.now()
  const window = cycleMarginWindowMs(params.cycleDay)
  const toMs = Math.min(window.toMs, nowMs)
  const loaded = await loadReserveInstantTxs(window.fromMs, toMs)
  const usdMzn = await readUsdMzn()
  const attributed = attributeCycleMarginFromLegs({
    legs: loaded.legs,
    usdMzn,
    cycleDay: params.cycleDay,
    queryTruncated: loaded.truncated,
  })

  await db()
    .collection('vaultCycles')
    .doc(params.cycleDay)
    .set(
      {
        marginUsdc: attributed.marginTotalUsdc,
        marginTotalUsdc: attributed.marginTotalUsdc,
        marginVaultUsdc: attributed.marginVaultUsdc,
        marginDeskUsdc: attributed.marginDeskUsdc,
        corridorSpreadMzn: attributed.spreadMzn,
        corridorMarginTxCount: attributed.txCount,
        corridorMarginTaggedCount: attributed.taggedCount,
        corridorVaultLegCount: attributed.vaultLegCount,
        corridorVaultFundedZar: attributed.vaultFundedZar,
        corridorMarginUsdMzn: usdMzn,
        corridorMarginFromMs: window.fromMs,
        corridorMarginToMs: toMs,
        evidenceComplete: attributed.evidenceComplete,
        evidenceMissingReason: attributed.missingReason,
        realisedLoss: attributed.realisedLoss,
        marginSource: attributed.evidenceComplete ? 'corridor_spread' : 'pending',
        marginBookedAtMs: nowMs,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )

  return {
    cycleDay: params.cycleDay,
    spreadMzn: attributed.spreadMzn,
    marginUsdc: attributed.marginTotalUsdc,
    marginVaultUsdc: attributed.marginVaultUsdc,
    marginDeskUsdc: attributed.marginDeskUsdc,
    txCount: attributed.txCount,
    taggedCount: attributed.taggedCount,
    vaultLegCount: attributed.vaultLegCount,
    vaultFundedZar: attributed.vaultFundedZar,
    evidenceComplete: attributed.evidenceComplete,
    missingReason: attributed.missingReason,
    usdMzn,
    fromMs: window.fromMs,
    toMs,
    source: attributed.evidenceComplete ? 'corridor_spread' : 'pending',
    realisedLoss: attributed.realisedLoss,
  }
}

/** Kept for typing consumers that still import FALLBACK_USD_ZAR via this module. */
export { FALLBACK_USD_ZAR }
