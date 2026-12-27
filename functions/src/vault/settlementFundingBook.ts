/**
 * Read cycle + user desk usage and tag a settlement leg.
 * Firestore transactions require every read before any write.
 */
import * as admin from 'firebase-admin'
import { DAILY_LIQUID_ZAR_CAP, sastDayKey } from '../treasury/dailyLiquidZar'
import { FALLBACK_USD_ZAR } from './capitalDeskBridge'
import {
  allocateLegFunding,
  cycleDayForSettlementLeg,
  remainingVaultZar,
  tagSettlementFunding,
  type SettlementFundingTag,
} from './settlementFunding'

function db() {
  return admin.firestore()
}

function userZarAlreadySettled(data: Record<string, unknown> | undefined, nowMs: number): number {
  const dayKey = sastDayKey(nowMs)
  const dailyKey = String(data?.dailyLiquidKey || '')
  if (dailyKey === dayKey) return Math.max(0, Number(data?.dailyLiquidUsedZar) || 0)
  const windowKey = String(data?.liquidityWindowKey || '')
  if (windowKey === dayKey) return Math.max(0, Number(data?.liquidityWindowUsedZar) || 0)
  return 0
}

export async function readCycleForFunding(
  tx: FirebaseFirestore.Transaction,
  nowMs: number
): Promise<{ cycleDay: string; cycle: Record<string, unknown> }> {
  const cycleDay = cycleDayForSettlementLeg(nowMs)
  const snap = await tx.get(db().collection('vaultCycles').doc(cycleDay))
  return { cycleDay, cycle: (snap.data() || {}) as Record<string, unknown> }
}

export function fundingTagFromCycle(params: {
  destCurrency: string
  destZar: number
  nowMs: number
  zarWalletData?: Record<string, unknown>
  cycleDay: string
  cycle: Record<string, unknown>
}): SettlementFundingTag {
  if (params.destCurrency !== 'ZAR' || !(params.destZar > 0)) {
    return tagSettlementFunding({ destZar: 0, vaultFundedZar: 0, vaultCycleDay: null })
  }

  const status = String(params.cycle.status || '')
  const filledUsdc = Math.max(0, Number(params.cycle.filledUsdc) || 0)
  const usdZar = Number(params.cycle.usdZarUsed) > 0 ? Number(params.cycle.usdZarUsed) : FALLBACK_USD_ZAR
  const attributed = Math.max(0, Number(params.cycle.vaultZarAttributedZar) || 0)
  const remaining =
    status === 'committed' || filledUsdc > 0
      ? remainingVaultZar({
          filledUsdc,
          usdZar,
          vaultZarAttributedZar: attributed,
        })
      : 0

  return allocateLegFunding({
    destZar: params.destZar,
    userZarAlreadySettled: userZarAlreadySettled(params.zarWalletData, params.nowMs),
    remainingVaultZar: remaining,
    vaultCycleDay: params.cycleDay,
    deskCeilingZar: DAILY_LIQUID_ZAR_CAP,
  })
}

export function writeVaultAttribution(
  tx: FirebaseFirestore.Transaction,
  tag: SettlementFundingTag
): void {
  if (!(tag.vaultFundedZar > 0) || !tag.vaultCycleDay) return
  tx.set(
    db().collection('vaultCycles').doc(tag.vaultCycleDay),
    {
      vaultZarAttributedZar: admin.firestore.FieldValue.increment(tag.vaultFundedZar),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  )
}
