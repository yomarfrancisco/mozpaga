/**
 * Observed operational indicators for capital providers.
 * Missing values stay null. Stale observations are marked stale.
 * These are not risk scores, probabilities or ratings.
 */

export const MIN_DEPLOYED_USDC = 5_000
export const FLOAT_STALE_MS = 45 * 60_000
export const PEG_STALE_MS = 3 * 60 * 60_000
export const EUROBOND_STALE_MS = 4 * 24 * 60 * 60_000

export type IndicatorStatus = 'observed' | 'configured' | 'unavailable' | 'stale'
export type IndicatorKind = 'observed' | 'configured' | 'unavailable'

export type ObservedIndicator = {
  id: string
  value: number | null
  unit: string
  observedAtMs: number | null
  status: IndicatorStatus
  kind: IndicatorKind
  definition: string
}

export type CycleRiskIndicators = {
  vaultUtilisationPct: ObservedIndicator
  suppliedUsdc: ObservedIndicator
  usedUsdc: ObservedIndicator
  idleUsdc: ObservedIndicator
  offeredUsdc: ObservedIndicator
  demandUsdc: ObservedIndicator
  filledUsdc: ObservedIndicator
  remainingDemandUsdc: ObservedIndicator
  fillUtilisationPct: ObservedIndicator
  settledCycleCount: ObservedIndicator
  cyclesWithDeployedCapital: ObservedIndicator
  routeBeliefCount: ObservedIndicator
  eurobondSpreadBps: ObservedIndicator
  usdcPegPrice: ObservedIndicator
  usdcPegDeviationBps: ObservedIndicator
}

function finiteOrNull(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function freshness(
  observedAtMs: number | null,
  nowMs: number,
  staleAfterMs: number
): IndicatorStatus {
  if (observedAtMs == null || !(observedAtMs > 0)) return 'unavailable'
  return nowMs - observedAtMs > staleAfterMs ? 'stale' : 'observed'
}

function indicator(params: {
  id: string
  value: number | null
  unit: string
  observedAtMs: number | null
  status: IndicatorStatus
  kind: IndicatorKind
  definition: string
}): ObservedIndicator {
  return {
    id: params.id,
    value: params.value,
    unit: params.unit,
    observedAtMs: params.observedAtMs,
    status: params.status,
    kind: params.kind,
    definition: params.definition,
  }
}

export function buildCycleRiskIndicators(params: {
  nowMs: number
  float?: {
    atMs?: number | null
    suppliedUsdc?: number | null
    usedUsdc?: number | null
    idleUsdc?: number | null
    offeredUsdc?: number | null
  } | null
  opportunity?: {
    atMs?: number | null
    demandUsdc?: number | null
    filledUsdc?: number | null
  } | null
  settledCycleCount?: number | null
  cyclesWithDeployedCapital?: number | null
  routeBeliefCount?: number | null
  routeBeliefObservedAtMs?: number | null
  eurobond?: {
    spreadBps?: number | null
    priceDate?: string | null
    stale?: boolean | null
    atMs?: number | null
  } | null
  peg?: {
    price?: number | null
    atMs?: number | null
  } | null
}): CycleRiskIndicators {
  const nowMs = params.nowMs
  const floatAt = finiteOrNull(params.float?.atMs)
  const floatStatus = freshness(floatAt, nowMs, FLOAT_STALE_MS)
  const supplied = finiteOrNull(params.float?.suppliedUsdc)
  const used = finiteOrNull(params.float?.usedUsdc)
  const idle = finiteOrNull(params.float?.idleUsdc)
  const offered = finiteOrNull(params.float?.offeredUsdc)
  const utilisation =
    supplied != null && supplied > 0 && used != null
      ? Math.round((used / supplied) * 1000) / 10
      : null

  const oppAt = finiteOrNull(params.opportunity?.atMs) ?? nowMs
  const demand = finiteOrNull(params.opportunity?.demandUsdc)
  const filled = finiteOrNull(params.opportunity?.filledUsdc)
  const remaining =
    demand != null && filled != null ? Math.max(0, demand - filled) : null
  const fillUtil =
    demand != null && demand > 0 && filled != null
      ? Math.round((filled / demand) * 1000) / 10
      : null

  const settled = finiteOrNull(params.settledCycleCount)
  const deployed = finiteOrNull(params.cyclesWithDeployedCapital)
  const beliefCount = finiteOrNull(params.routeBeliefCount)
  const beliefAt = finiteOrNull(params.routeBeliefObservedAtMs)

  const bondAt =
    finiteOrNull(params.eurobond?.atMs) ??
    (params.eurobond?.priceDate
      ? Date.parse(`${params.eurobond.priceDate}T00:00:00.000Z`)
      : null)
  const bondSpread = finiteOrNull(params.eurobond?.spreadBps)
  const bondStatus =
    bondSpread == null
      ? 'unavailable'
      : params.eurobond?.stale
        ? 'stale'
        : freshness(bondAt, nowMs, EUROBOND_STALE_MS)

  const pegAt = finiteOrNull(params.peg?.atMs)
  const pegPrice = finiteOrNull(params.peg?.price)
  const pegStatus = pegPrice == null ? 'unavailable' : freshness(pegAt, nowMs, PEG_STALE_MS)
  const pegDeviation =
    pegPrice == null ? null : Math.round((pegPrice - 1) * 10_000 * 10) / 10

  const floatKind: IndicatorKind = floatStatus === 'unavailable' ? 'unavailable' : 'observed'
  const oppKind: IndicatorKind = 'observed'

  return {
    vaultUtilisationPct: indicator({
      id: 'vaultUtilisationPct',
      value: utilisation,
      unit: 'percent',
      observedAtMs: floatAt,
      status: utilisation == null ? 'unavailable' : floatStatus,
      kind: utilisation == null ? 'unavailable' : floatKind,
      definition: 'usedUsdc / suppliedUsdc × 100. Unavailable when supplied vault USDC is zero or missing.',
    }),
    suppliedUsdc: indicator({
      id: 'suppliedUsdc',
      value: supplied,
      unit: 'USDC',
      observedAtMs: floatAt,
      status: supplied == null ? 'unavailable' : floatStatus,
      kind: supplied == null ? 'unavailable' : 'observed',
      definition: 'Idle + offered + in-use vault USDC at the latest float snapshot.',
    }),
    usedUsdc: indicator({
      id: 'usedUsdc',
      value: used,
      unit: 'USDC',
      observedAtMs: floatAt,
      status: used == null ? 'unavailable' : floatStatus,
      kind: used == null ? 'unavailable' : 'observed',
      definition: 'Vault USDC currently funding deliveries.',
    }),
    idleUsdc: indicator({
      id: 'idleUsdc',
      value: idle,
      unit: 'USDC',
      observedAtMs: floatAt,
      status: idle == null ? 'unavailable' : floatStatus,
      kind: idle == null ? 'unavailable' : 'observed',
      definition: 'Vault USDC available and not offered.',
    }),
    offeredUsdc: indicator({
      id: 'offeredUsdc',
      value: offered,
      unit: 'USDC',
      observedAtMs: floatAt,
      status: offered == null ? 'unavailable' : floatStatus,
      kind: offered == null ? 'unavailable' : 'observed',
      definition: 'Vault USDC offered and not yet used.',
    }),
    demandUsdc: indicator({
      id: 'demandUsdc',
      value: demand,
      unit: 'USDC',
      observedAtMs: oppAt,
      status: demand == null ? 'unavailable' : 'observed',
      kind: demand == null ? 'unavailable' : oppKind,
      definition: 'Current cycle vault demand from the live opportunity.',
    }),
    filledUsdc: indicator({
      id: 'filledUsdc',
      value: filled,
      unit: 'USDC',
      observedAtMs: oppAt,
      status: filled == null ? 'unavailable' : 'observed',
      kind: filled == null ? 'unavailable' : oppKind,
      definition: 'Current cycle vault USDC filled against demand.',
    }),
    remainingDemandUsdc: indicator({
      id: 'remainingDemandUsdc',
      value: remaining,
      unit: 'USDC',
      observedAtMs: oppAt,
      status: remaining == null ? 'unavailable' : 'observed',
      kind: remaining == null ? 'unavailable' : oppKind,
      definition: 'demandUsdc − filledUsdc for the current cycle. Null when either input is missing.',
    }),
    fillUtilisationPct: indicator({
      id: 'fillUtilisationPct',
      value: fillUtil,
      unit: 'percent',
      observedAtMs: oppAt,
      status: fillUtil == null ? 'unavailable' : 'observed',
      kind: fillUtil == null ? 'unavailable' : oppKind,
      definition: 'filledUsdc / demandUsdc × 100. Unavailable when demand is zero or missing.',
    }),
    settledCycleCount: indicator({
      id: 'settledCycleCount',
      value: settled,
      unit: 'count',
      observedAtMs: nowMs,
      status: settled == null ? 'unavailable' : 'observed',
      kind: settled == null ? 'unavailable' : 'observed',
      definition: 'Count of vaultCycles records with status settled. This is an accounting count, not a capital-return sample.',
    }),
    cyclesWithDeployedCapital: indicator({
      id: 'cyclesWithDeployedCapital',
      value: deployed,
      unit: 'count',
      observedAtMs: nowMs,
      status: deployed == null ? 'unavailable' : 'observed',
      kind: deployed == null ? 'unavailable' : 'observed',
      definition: `Settled cycles whose filledUsdc is at least ${MIN_DEPLOYED_USDC} USDC.`,
    }),
    routeBeliefCount: indicator({
      id: 'routeBeliefCount',
      value: beliefCount,
      unit: 'count',
      observedAtMs: beliefAt,
      status: beliefCount == null ? 'unavailable' : beliefAt == null ? 'observed' : 'observed',
      kind: beliefCount == null ? 'unavailable' : 'observed',
      definition: 'Number of stored route beliefs. Path-level and bank-level detail is not included.',
    }),
    eurobondSpreadBps: indicator({
      id: 'eurobondSpreadBps',
      value: bondSpread,
      unit: 'bps',
      observedAtMs: Number.isFinite(bondAt) ? bondAt : null,
      status: bondStatus,
      kind: bondSpread == null ? 'unavailable' : 'observed',
      definition: 'Indicative Mozambique eurobond spread over the matching US Treasury yield. Not an executable quote.',
    }),
    usdcPegPrice: indicator({
      id: 'usdcPegPrice',
      value: pegPrice,
      unit: 'USD',
      observedAtMs: pegAt,
      status: pegStatus,
      kind: pegPrice == null ? 'unavailable' : 'observed',
      definition: 'Observed USDC price from the market collector.',
    }),
    usdcPegDeviationBps: indicator({
      id: 'usdcPegDeviationBps',
      value: pegDeviation,
      unit: 'bps',
      observedAtMs: pegAt,
      status: pegStatus,
      kind: pegDeviation == null ? 'unavailable' : 'observed',
      definition: '(USDC price − 1) × 10,000. Null when the peg price is missing.',
    }),
  }
}
