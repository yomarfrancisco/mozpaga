/**
 * Tag settlement legs as desk float or vault USDC, then measure realised margin.
 * No cycle-return formula stands in for realised margin.
 */
import { DESK_FLOAT_CEILING_ZAR } from './vaultFloatPolicy'
import {
  signedMarginUsdcFromSpreadMzn,
  signedSpreadMznFromReserveTx,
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
  settledAt?: unknown
  createdAt?: unknown
}

function roundZar(n: number): number {
  return Math.round(Math.max(0, n) * 100) / 100
}

function roundUsdc(n: number): number {
  return Math.round(Math.max(0, n) * 1e6) / 1e6
}

function roundSignedUsdc(n: number): number {
  return Math.round(n * 1e6) / 1e6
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

export function legTimeMs(leg: TaggedSettlementLeg): number | null {
  for (const raw of [leg.settledAt, leg.createdAt]) {
    if (raw == null) continue
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw
    if (raw instanceof Date && Number.isFinite(raw.getTime())) return raw.getTime()
    if (typeof raw === 'object' && typeof (raw as { toMillis?: unknown }).toMillis === 'function') {
      const ms = Number((raw as { toMillis: () => number }).toMillis())
      if (Number.isFinite(ms)) return ms
    }
  }
  return null
}

/** True when sell and cost (or buy) rates are both present and positive. */
export function legRatesComplete(leg: TaggedSettlementLeg): boolean {
  const zar = Math.max(0, Number(leg.amountZar) || 0)
  const sell = Number(leg.sellRateMZNperZAR) || 0
  const cost = Number(leg.costRateMZNperZAR) || Number(leg.buyRateMZNperZAR) || 0
  return zar > 0 && sell > 0 && cost > 0
}

export function legRealisedLoss(leg: TaggedSettlementLeg): boolean {
  if (!legRatesComplete(leg)) return false
  const sell = Number(leg.sellRateMZNperZAR) || 0
  const cost = Number(leg.costRateMZNperZAR) || Number(leg.buyRateMZNperZAR) || 0
  return sell < cost
}

/**
 * Cycle membership is established before margin is counted.
 * Vault legs use the tag written at settlement. Desk legs use the tag when
 * present, otherwise the settlement clock.
 */
export function legBelongsToCycle(leg: TaggedSettlementLeg, cycleDay: string): boolean {
  const taggedCycle = String(leg.vaultCycleDay || '')
  if (taggedCycle) return taggedCycle === cycleDay
  const atMs = legTimeMs(leg)
  if (atMs != null) return cycleDayForSettlementLeg(atMs) === cycleDay
  return true
}

function signedLegMarginUsdc(leg: TaggedSettlementLeg, usdMzn: number): number {
  if (!legIsTagged(leg) || !legRatesComplete(leg)) return 0
  return signedMarginUsdcFromSpreadMzn(signedSpreadMznFromReserveTx(leg), usdMzn)
}

export function vaultShareOfLegMarginUsdc(leg: TaggedSettlementLeg, usdMzn: number): number {
  const margin = signedLegMarginUsdc(leg, usdMzn)
  if (margin === 0) return 0
  const zar = Math.max(0, Number(leg.amountZar) || 0)
  const vaultZar = Math.max(0, Number(leg.vaultFundedZar) || 0)
  if (String(leg.floatSource) === 'vault') return margin
  if (String(leg.floatSource) === 'desk' || !(zar > 0) || !(vaultZar > 0)) return 0
  return roundSignedUsdc(margin * Math.min(1, vaultZar / zar))
}

export function deskShareOfLegMarginUsdc(leg: TaggedSettlementLeg, usdMzn: number): number {
  const margin = signedLegMarginUsdc(leg, usdMzn)
  return roundSignedUsdc(margin - vaultShareOfLegMarginUsdc(leg, usdMzn))
}

export type CycleMarginEvidence = {
  evidenceComplete: boolean
  missingReason: 'untagged_legs' | 'incomplete_rates' | 'query_truncated' | 'attribution_mismatch' | null
  txCount: number
  taggedCount: number
  vaultLegCount: number
  marginTotalUsdc: number
  marginVaultUsdc: number
  marginDeskUsdc: number
  vaultFundedZar: number
  spreadMzn: number
  realisedLoss: boolean
}

/**
 * Measure realised margin from tagged settlement legs that belong to this cycle.
 * Cycle membership is applied before any margin is accumulated.
 * Untagged legs or missing rates mean evidence is incomplete — do not invent a return.
 */
export function attributeCycleMarginFromLegs(params: {
  legs: TaggedSettlementLeg[]
  usdMzn: number
  cycleDay: string
  queryTruncated?: boolean
}): CycleMarginEvidence {
  let taggedCount = 0
  let vaultLegCount = 0
  let marginVaultUsdc = 0
  let marginDeskUsdc = 0
  let vaultFundedZar = 0
  let spreadMzn = 0
  let untagged = 0
  let incompleteRates = 0
  let realisedLoss = false
  let cycleTxCount = 0

  for (const leg of params.legs) {
    if (!legBelongsToCycle(leg, params.cycleDay)) continue
    cycleTxCount += 1
    if (!legIsTagged(leg)) {
      untagged += 1
      continue
    }
    taggedCount += 1
    const vaultZar = Math.max(0, Number(leg.vaultFundedZar) || 0)
    if (vaultZar > 0 && !leg.vaultCycleDay) {
      untagged += 1
      continue
    }
    if (!legRatesComplete(leg)) {
      incompleteRates += 1
      continue
    }
    if (legRealisedLoss(leg)) realisedLoss = true
    spreadMzn += signedSpreadMznFromReserveTx(leg)
    const vaultMargin = vaultShareOfLegMarginUsdc(leg, params.usdMzn)
    const deskMargin = deskShareOfLegMarginUsdc(leg, params.usdMzn)
    marginVaultUsdc += vaultMargin
    marginDeskUsdc += deskMargin
    if (vaultZar > 0 && String(leg.vaultCycleDay || '') === params.cycleDay) {
      vaultLegCount += 1
      vaultFundedZar += vaultZar
    }
  }

  spreadMzn = Math.round(spreadMzn * 100) / 100
  marginVaultUsdc = roundSignedUsdc(marginVaultUsdc)
  marginDeskUsdc = roundSignedUsdc(marginDeskUsdc)
  const truncated = params.queryTruncated === true
  const evidenceComplete = untagged === 0 && incompleteRates === 0 && !truncated
  const missingReason = truncated
    ? 'query_truncated'
    : untagged > 0
      ? 'untagged_legs'
      : incompleteRates > 0
        ? 'incomplete_rates'
        : null
  return {
    evidenceComplete,
    missingReason,
    txCount: cycleTxCount,
    taggedCount,
    vaultLegCount,
    marginTotalUsdc: evidenceComplete ? roundSignedUsdc(marginVaultUsdc + marginDeskUsdc) : 0,
    marginVaultUsdc: evidenceComplete ? marginVaultUsdc : 0,
    marginDeskUsdc: evidenceComplete ? marginDeskUsdc : 0,
    vaultFundedZar: roundZar(vaultFundedZar),
    spreadMzn: evidenceComplete ? spreadMzn : 0,
    realisedLoss: evidenceComplete ? realisedLoss : false,
  }
}

export type SettleRewardDecision = {
  rewardsPending: boolean
  marginVaultUsdc: number
  marginDeskUsdc: number
  marginTotalUsdc: number
  deployedVaultUsdc: number
  reason:
    | 'evidence_missing'
    | 'zero_margin'
    | 'undeployed'
    | 'realised'
    | 'realised_loss'
}

/**
 * Decide provider rewards from realised vault-leg margin only.
 * Missing evidence → pending. Zero margin, realised loss, or undeployed USDC → zero reward.
 * Committed capital whose deployment cannot be confirmed stays pending.
 */
export function decideCycleRewards(params: {
  evidence: CycleMarginEvidence | null
  bookFailed?: boolean
  filledUsdc: number
  usdZar: number
  vaultZarAttributedZar?: number | null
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
  const attributedZar = Math.max(0, Number(params.vaultZarAttributedZar) || 0)
  const evidencedZar = Math.max(0, Number(params.evidence.vaultFundedZar) || 0)
  if (attributedZar > 0 && Math.abs(attributedZar - evidencedZar) > 0.01) {
    return {
      rewardsPending: filled > 0,
      marginVaultUsdc: 0,
      marginDeskUsdc: 0,
      marginTotalUsdc: 0,
      deployedVaultUsdc: 0,
      reason: 'evidence_missing',
    }
  }
  if (!(filled > 0) || !(deployedVaultUsdc > 0) || !(params.evidence.vaultLegCount > 0)) {
    if (filled > 0 && attributedZar > 0) {
      return {
        rewardsPending: true,
        marginVaultUsdc: 0,
        marginDeskUsdc: 0,
        marginTotalUsdc: 0,
        deployedVaultUsdc: 0,
        reason: 'evidence_missing',
      }
    }
    return {
      rewardsPending: false,
      marginVaultUsdc: 0,
      marginDeskUsdc: params.evidence.marginDeskUsdc,
      marginTotalUsdc: params.evidence.marginTotalUsdc,
      deployedVaultUsdc: 0,
      reason: filled > 0 ? 'undeployed' : 'zero_margin',
    }
  }
  const netVaultUsdc = Number(params.evidence.marginVaultUsdc) || 0
  if (!(netVaultUsdc > 0)) {
    return {
      rewardsPending: false,
      marginVaultUsdc: netVaultUsdc,
      marginDeskUsdc: Number(params.evidence.marginDeskUsdc) || 0,
      marginTotalUsdc: Number(params.evidence.marginTotalUsdc) || 0,
      deployedVaultUsdc,
      reason: netVaultUsdc < 0 || params.evidence.realisedLoss ? 'realised_loss' : 'zero_margin',
    }
  }
  return {
    rewardsPending: false,
    marginVaultUsdc: netVaultUsdc,
    marginDeskUsdc: params.evidence.marginDeskUsdc,
    marginTotalUsdc: params.evidence.marginTotalUsdc,
    deployedVaultUsdc,
    reason: 'realised',
  }
}
