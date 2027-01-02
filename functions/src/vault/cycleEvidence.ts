/**
 * Evidence required before a vault cycle can close or publish a statement.
 * A missing row leaves the cycle open. Nothing here invents a rate or a balance.
 */

export const CYCLE_EVIDENCE_ROWS = [
  'commit',
  'sale',
  'payment',
  'return',
  'rates',
] as const

export type CycleEvidenceRow = (typeof CYCLE_EVIDENCE_ROWS)[number]

export type CycleEvidence = {
  cycleDay?: string
  commit?: {
    atMs?: number
    committedUsdc?: number
    shortfallZar?: number
  } | null
  sale?: {
    atMs?: number
    usdcSold?: number
    zarReceived?: number
    rate?: number
    costZar?: number
    confirmation?: string
    orderId?: string
    fee?: number
    feeCurrency?: string
  } | null
  payment?: {
    atMs?: number
    txId?: string
    bankConfirmation?: string
    amountZar?: number
  } | null
  return?: {
    atMs?: number
    bankConfirmation?: string
    usdcReturned?: number
    usdcSignature?: string
    orderId?: string
    rate?: number
    fee?: number
    feeCurrency?: string
  } | null
  rates?: {
    sellMznPerZar?: number
    costMznPerZar?: number
    usdMzn?: number
    usdcZarRate?: number
    usdcCostZar?: number
  } | null
}

function positive(value: unknown): boolean {
  return Number.isFinite(Number(value)) && Number(value) > 0
}

function present(value: unknown): boolean {
  return String(value || '').trim().length > 0
}

function roundUsdc(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

export function missingEvidenceRows(
  evidence: CycleEvidence | null | undefined,
  filledUsdc: number
): CycleEvidenceRow[] {
  if (!(filledUsdc > 0)) return []
  const missing: CycleEvidenceRow[] = []
  const row = evidence || {}
  if (!positive(row.commit?.atMs) || !positive(row.commit?.committedUsdc) || row.commit?.shortfallZar == null) {
    missing.push('commit')
  }
  if (
    !positive(row.sale?.atMs) ||
    !positive(row.sale?.usdcSold) ||
    !positive(row.sale?.zarReceived) ||
    !positive(row.sale?.rate) ||
    row.sale?.costZar == null ||
    !present(row.sale?.confirmation)
  ) {
    missing.push('sale')
  }
  if (
    !positive(row.payment?.atMs) ||
    !present(row.payment?.txId) ||
    !present(row.payment?.bankConfirmation) ||
    !positive(row.payment?.amountZar)
  ) {
    missing.push('payment')
  }
  if (
    !positive(row.return?.atMs) ||
    !present(row.return?.bankConfirmation) ||
    !positive(row.return?.usdcReturned) ||
    !(present(row.return?.usdcSignature) || present(row.return?.orderId))
  ) {
    missing.push('return')
  }
  if (
    !positive(row.rates?.sellMznPerZar) ||
    !positive(row.rates?.costMznPerZar) ||
    !positive(row.rates?.usdMzn) ||
    !positive(row.rates?.usdcZarRate)
  ) {
    missing.push('rates')
  }
  return missing
}

export function realisedRatesFromEvidence(evidence: CycleEvidence | null | undefined): {
  sellMznPerZar: number
  costMznPerZar: number
  usdMzn: number
  usdcZarRate: number
} | null {
  const rates = evidence?.rates
  if (
    !positive(rates?.sellMznPerZar) ||
    !positive(rates?.costMznPerZar) ||
    !positive(rates?.usdMzn) ||
    !positive(rates?.usdcZarRate)
  ) {
    return null
  }
  return {
    sellMznPerZar: Number(rates!.sellMznPerZar),
    costMznPerZar: Number(rates!.costMznPerZar),
    usdMzn: Number(rates!.usdMzn),
    usdcZarRate: Number(rates!.usdcZarRate),
  }
}

/**
 * Vault margin from the USDC that actually left and came back.
 * Sale and return amounts are the net bank and Solana figures. Costs already
 * sit inside those nets, so they are not subtracted again.
 */
export function marginFromEvidence(evidence: CycleEvidence | null | undefined): {
  marginVaultUsdc: number
  usdcSold: number
  usdcReturned: number
  realisedLoss: boolean
  usdcZarRate: number
  usdMzn: number
} | null {
  const rates = realisedRatesFromEvidence(evidence)
  if (!rates) return null
  if (!positive(evidence?.sale?.usdcSold) || !positive(evidence?.return?.usdcReturned)) {
    return null
  }
  const usdcSold = Number(evidence!.sale!.usdcSold)
  const usdcReturned = Number(evidence!.return!.usdcReturned)
  const marginVaultUsdc = roundUsdc(usdcReturned - usdcSold)
  return {
    marginVaultUsdc,
    usdcSold,
    usdcReturned,
    realisedLoss: marginVaultUsdc < 0,
    usdcZarRate: rates.usdcZarRate,
    usdMzn: rates.usdMzn,
  }
}
