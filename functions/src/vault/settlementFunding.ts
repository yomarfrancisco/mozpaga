/**
 * Tag settlement legs as desk float or vault USDC, then measure realised margin.
 * No cycle-return formula stands in for realised margin.
 */
import { DESK_FLOAT_CEILING_ZAR } from './vaultFloatPolicy'
import {
  marginUsdcFromSpreadMzn,
  spreadMznFromReserveTx,
  type ReserveInstantLike,
} from './capitalMargin'
import { FALLBACK_USD_ZAR } from './capitalDeskBridge'

export type FloatSource = 'desk' | 'vault' | 'mixed'

export type SettlementFundingTag = {
  floatSource: FloatSource
  deskFundedZar: number
  vaultFundedZar: number
  vaultCycleDay: string | null
}

export type TaggedSettlementLeg = ReserveInstantLike & {
  floatSource?: string | null
  deskFundedZar?: number | null
  vaultFundedZar?: number | null
  vaultCycleDay?: string | null
  amountZar?: number
}

function roundZar(n: number): number {
  return Math.round(Math.max(0, n) * 100) / 100
}

function roundUsdc(n: number): number {
  return Math.round(Math.max(0, n) * 1e6) / 1e6
}

/** SAST clock parts for a UTC millis instant. */
export function sastClock(atMs: number): { dayKey: string; hour: number; minute: number } {
  const sast = new Date(atMs + 2 * 3600_000)
  const y = sast.getUTCFullYear()
  const m = String(sast.getUTCMonth() + 1).padStart(2, '0')
  const d = String(sast.getUTCDate()).padStart(2, '0')
  return {
    dayKey: `${y}-${m}-${d}`,
    hour: sast.getUTCHours(),
    minute: sast.getUTCMinutes(),
  }
}

function prevDayKey(dayKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey)
  if (!m) return dayKey
  const prev = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1))
  const yy = prev.getUTCFullYear()
  const mm = String(prev.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(prev.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

/**
 * Cycle whose vault capital can fund this settlement.
 * 15:00 D → 09:30 D+1 is cycle D; 09:30–15:00 is same-day vault on day D+1.
 */
export function cycleDayForSettlementLeg(atMs: number = Date.now()): string {
  const clock = sastClock(atMs)
  if (clock.hour < 9 || (clock.hour === 9 && clock.minute < 30)) {
    return prevDayKey(clock.dayKey)
  }
  return clock.dayKey
}

export function tagSettlementFunding(params: {
  destZar: number
  vaultFundedZar: number
  vaultCycleDay: string | null
}): SettlementFundingTag {
  const destZar = roundZar(params.destZar)
  const vaultFundedZar = roundZar(Math.min(destZar, Math.max(0, params.vaultFundedZar)))
  const deskFundedZar = roundZar(destZar - vaultFundedZar)
  if (!(vaultFundedZar > 0)) {
    return {
      floatSource: 'desk',
      deskFundedZar: destZar,
      vaultFundedZar: 0,
      vaultCycleDay: null,
    }
  }
  if (!(deskFundedZar > 0)) {
    return {
      floatSource: 'vault',
      deskFundedZar: 0,
      vaultFundedZar: destZar,
      vaultCycleDay: params.vaultCycleDay,
    }
  }
  return {
    floatSource: 'mixed',
    deskFundedZar,
    vaultFundedZar,
    vaultCycleDay: params.vaultCycleDay,
  }
}

/**
 * Desk float first up to the per-user daily ceiling; residual may draw vault.
 */
export function allocateLegFunding(params: {
  destZar: number
  userZarAlreadySettled: number
  remainingVaultZar: number
  vaultCycleDay: string | null
  deskCeilingZar?: number
}): SettlementFundingTag {
  const destZar = roundZar(params.destZar)
  const ceiling =
    params.deskCeilingZar != null && Number.isFinite(params.deskCeilingZar)
      ? Math.max(0, Number(params.deskCeilingZar))
      : DESK_FLOAT_CEILING_ZAR
  const already = roundZar(params.userZarAlreadySettled)
  const deskRemaining = roundZar(Math.max(0, ceiling - already))
  const deskFirst = roundZar(Math.min(destZar, deskRemaining))
  const vaultNeed = roundZar(destZar - deskFirst)
  const vaultFundedZar = roundZar(Math.min(vaultNeed, Math.max(0, params.remainingVaultZar)))
  return tagSettlementFunding({
    destZar,
    vaultFundedZar,
    vaultCycleDay: vaultFundedZar > 0 ? params.vaultCycleDay : null,
  })
}

export function remainingVaultZar(params: {
  filledUsdc: number
  usdZar: number
  vaultZarAttributedZar: number
}): number {
  const fx = Number(params.usdZar) > 0 ? Number(params.usdZar) : FALLBACK_USD_ZAR
  const committedZar = roundZar(Math.max(0, params.filledUsdc) * fx)
  return roundZar(Math.max(0, committedZar - Math.max(0, params.vaultZarAttributedZar)))
}

export function legIsTagged(leg: TaggedSettlementLeg): boolean {
  const src = String(leg.floatSource || '')
  return src === 'desk' || src === 'vault' || src === 'mixed'
}

export function vaultShareOfLegMarginUsdc(leg: TaggedSettlementLeg, usdMzn: number): number {
  if (!legIsTagged(leg)) return 0
  const spread = spreadMznFromReserveTx(leg)
  const margin = marginUsdcFromSpreadMzn(spread, usdMzn)
  if (!(margin > 0)) return 0
  const zar = Math.max(0, Number(leg.amountZar) || 0)
  const vaultZar = Math.max(0, Number(leg.vaultFundedZar) || 0)
  if (String(leg.floatSource) === 'vault') return margin
  if (String(leg.floatSource) === 'desk' || !(zar > 0) || !(vaultZar > 0)) return 0
  return roundUsdc(margin * Math.min(1, vaultZar / zar))
}

export function deskShareOfLegMarginUsdc(leg: TaggedSettlementLeg, usdMzn: number): number {
  if (!legIsTagged(leg)) return 0
  const spread = spreadMznFromReserveTx(leg)
  const margin = marginUsdcFromSpreadMzn(spread, usdMzn)
  return roundUsdc(Math.max(0, margin - vaultShareOfLegMarginUsdc(leg, usdMzn)))
}

export type CycleMarginEvidence = {
  evidenceComplete: boolean
  missingReason: 'untagged_legs' | null
  txCount: number
  taggedCount: number
  vaultLegCount: number
  marginTotalUsdc: number
  marginVaultUsdc: number
  marginDeskUsdc: number
  vaultFundedZar: number
  spreadMzn: number
}

/**
 * Measure realised margin from tagged settlement legs.
 * Untagged legs mean evidence is incomplete — do not invent a return.
 */
export function attributeCycleMarginFromLegs(params: {
  legs: TaggedSettlementLeg[]
  usdMzn: number
  cycleDay: string
}): CycleMarginEvidence {
  let taggedCount = 0
  let vaultLegCount = 0
  let marginVaultUsdc = 0
  let marginDeskUsdc = 0
  let vaultFundedZar = 0
  let spreadMzn = 0
  let untagged = 0

  for (const leg of params.legs) {
    const spread = spreadMznFromReserveTx(leg)
    if (spread > 0) spreadMzn += spread
    if (!legIsTagged(leg)) {
      untagged += 1
      continue
    }
    taggedCount += 1
    const vaultMargin = vaultShareOfLegMarginUsdc(leg, params.usdMzn)
    const deskMargin = deskShareOfLegMarginUsdc(leg, params.usdMzn)
    marginVaultUsdc += vaultMargin
    marginDeskUsdc += deskMargin
    const vaultZar = Math.max(0, Number(leg.vaultFundedZar) || 0)
    if (vaultZar > 0 && String(leg.vaultCycleDay || '') === params.cycleDay) {
      vaultLegCount += 1
      vaultFundedZar += vaultZar
    } else if (vaultZar > 0 && !leg.vaultCycleDay) {
      untagged += 1
    }
  }

  spreadMzn = Math.round(spreadMzn * 100) / 100
  marginVaultUsdc = roundUsdc(marginVaultUsdc)
  marginDeskUsdc = roundUsdc(marginDeskUsdc)
  const evidenceComplete = untagged === 0
  return {
    evidenceComplete,
    missingReason: evidenceComplete ? null : 'untagged_legs',
    txCount: params.legs.length,
    taggedCount,
    vaultLegCount,
    marginTotalUsdc: roundUsdc(marginVaultUsdc + marginDeskUsdc),
    marginVaultUsdc: evidenceComplete ? marginVaultUsdc : 0,
    marginDeskUsdc: evidenceComplete ? marginDeskUsdc : 0,
    vaultFundedZar: roundZar(vaultFundedZar),
    spreadMzn,
  }
}

export type SettleRewardDecision = {
  rewardsPending: boolean
  marginVaultUsdc: number
  marginDeskUsdc: number
  marginTotalUsdc: number
  deployedVaultUsdc: number
  reason: 'evidence_missing' | 'zero_margin' | 'undeployed' | 'realised'
}

/**
 * Decide provider rewards from realised vault-leg margin only.
 * Missing evidence → pending. Zero margin or undeployed USDC → zero reward.
 */
export function decideCycleRewards(params: {
  evidence: CycleMarginEvidence | null
  bookFailed?: boolean
  filledUsdc: number
  usdZar: number
}): SettleRewardDecision {
  const filled = Math.max(0, Number(params.filledUsdc) || 0)
  if (params.bookFailed || !params.evidence || !params.evidence.evidenceComplete) {
    return {
      rewardsPending: filled > 0,
      marginVaultUsdc: 0,
      marginDeskUsdc: 0,
      marginTotalUsdc: 0,
      deployedVaultUsdc: 0,
      reason: 'evidence_missing',
    }
  }
  const fx = Number(params.usdZar) > 0 ? Number(params.usdZar) : FALLBACK_USD_ZAR
  const deployedVaultUsdc = roundUsdc(params.evidence.vaultFundedZar / fx)
  if (!(filled > 0) || !(deployedVaultUsdc > 0) || !(params.evidence.vaultLegCount > 0)) {
    return {
      rewardsPending: false,
      marginVaultUsdc: 0,
      marginDeskUsdc: params.evidence.marginDeskUsdc,
      marginTotalUsdc: params.evidence.marginTotalUsdc,
      deployedVaultUsdc: 0,
      reason: filled > 0 ? 'undeployed' : 'zero_margin',
    }
  }
  if (!(params.evidence.marginVaultUsdc > 0)) {
    return {
      rewardsPending: false,
      marginVaultUsdc: 0,
      marginDeskUsdc: params.evidence.marginDeskUsdc,
      marginTotalUsdc: params.evidence.marginTotalUsdc,
      deployedVaultUsdc,
      reason: 'zero_margin',
    }
  }
  return {
    rewardsPending: false,
    marginVaultUsdc: params.evidence.marginVaultUsdc,
    marginDeskUsdc: params.evidence.marginDeskUsdc,
    marginTotalUsdc: params.evidence.marginTotalUsdc,
    deployedVaultUsdc,
    reason: 'realised',
  }
}
