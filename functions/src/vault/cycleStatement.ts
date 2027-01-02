/**
 * Build a provider cycle statement from the existing capital ledger.
 * Does not introduce new economic rules. Fees and deductions are zero because
 * the vault ledger has no such provider charge.
 */
import {
  providerRewardFromMargin,
  type CapitalBuckets,
} from './capitalLedger'
import { VAULT_PROVIDER_SHARE_PCT } from './vaultFloatPolicy'
import {
  buildCycleStatement,
  unitsString,
  type CycleStatement,
} from './cycleCommitment'

export type ProviderCycleInputs = {
  uid: string
  opening: CapitalBuckets
  /** USDC offered into this cycle after deposit auto-commit / offer. */
  committedUsdc: number
  /** USDC actually filled into the cycle (used). Idle capital earns nothing. */
  deployedUsdc: number
  closing: CapitalBuckets
  withdrawalsUsdc: number
  outstandingUsdc: number
  adjustmentsUsdc?: number
  /** Principal released back to the provider at settle. Required for a sealed snapshot. */
  capitalReturnedUsdc: number
  /** Cycle-scoped commitment to the provider-retained binding secret. */
  providerBindingCommitment: string
  bindingScheme?: 'cycle-secret-v1' | 'standing-key-v1'
}

export type CycleWithdrawalRow = {
  status: string
  amountUsdc: number
  createdAtMs?: number
  paidAtMs?: number | null
}

/** SAST midnight for a cycle day. Vault cycle keys are SAST calendar days. */
export function cycleStartMsSast(cycleDay: string): number {
  return Date.parse(`${cycleDay}T00:00:00.000+02:00`)
}

/**
 * Count only withdrawals that belong to this cycle window.
 * Historical paid withdrawals from earlier cycles are excluded.
 */
export function withdrawalTotalsForCycle(
  rows: CycleWithdrawalRow[],
  cycleStartMs: number,
  snapshotAtMs: number
): { withdrawalsUsdc: number; outstandingUsdc: number } {
  let withdrawalsUsdc = 0
  let outstandingUsdc = 0
  for (const row of rows) {
    const amount = Math.max(0, Number(row.amountUsdc) || 0)
    const created = Number(row.createdAtMs) || 0
    const paidAt = Number(row.paidAtMs) || created
    if (row.status === 'paid') {
      if (paidAt >= cycleStartMs && paidAt <= snapshotAtMs) withdrawalsUsdc += amount
    } else if (!created || (created >= cycleStartMs && created <= snapshotAtMs)) {
      outstandingUsdc += amount
    }
  }
  return {
    withdrawalsUsdc: Math.round(withdrawalsUsdc * 1e6) / 1e6,
    outstandingUsdc: Math.round(outstandingUsdc * 1e6) / 1e6,
  }
}

export type ClosedCycleAccounting = {
  cycleDay: string
  revision: number
  marginVaultUsdc: number
  providerSharePct?: number
  totalDeployedUsdc: number
  providers: ProviderCycleInputs[]
}

function roundUsdc(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

function supplied(b: CapitalBuckets): number {
  return roundUsdc(b.suppliedUsdc)
}

/**
 * Vault-attributable realised margin for one provider, pro-rata to deployed
 * capital. Same weight as providerRewardFromMargin; idle / undeployed gets 0.
 */
export function realisedMarginForDeployed(params: {
  marginVaultUsdc: number
  deployedUsdc: number
  totalDeployedUsdc: number
}): number {
  if (!(params.totalDeployedUsdc > 0) || !(params.deployedUsdc > 0)) return 0
  return roundUsdc((params.marginVaultUsdc * params.deployedUsdc) / params.totalDeployedUsdc)
}

export function contractualShareForDeployed(params: {
  marginVaultUsdc: number
  deployedUsdc: number
  totalDeployedUsdc: number
  providerSharePct?: number
}): number {
  return providerRewardFromMargin({
    marginUsdc: params.marginVaultUsdc,
    providerSharePct: params.providerSharePct ?? VAULT_PROVIDER_SHARE_PCT,
    usedUsdc: params.deployedUsdc,
    totalUsedUsdc: params.totalDeployedUsdc,
  })
}

export function statementFromLedger(params: {
  cycleDay: string
  revision: number
  provider: ProviderCycleInputs
  marginVaultUsdc: number
  totalDeployedUsdc: number
  providerSharePct?: number
}): CycleStatement {
  const realised = realisedMarginForDeployed({
    marginVaultUsdc: params.marginVaultUsdc,
    deployedUsdc: params.provider.deployedUsdc,
    totalDeployedUsdc: params.totalDeployedUsdc,
  })
  const share = contractualShareForDeployed({
    marginVaultUsdc: params.marginVaultUsdc,
    deployedUsdc: params.provider.deployedUsdc,
    totalDeployedUsdc: params.totalDeployedUsdc,
    providerSharePct: params.providerSharePct,
  })
  return buildCycleStatement({
    cycleDay: params.cycleDay,
    revision: params.revision,
    amounts: {
      openingCapitalUnits: unitsString(supplied(params.provider.opening)),
      committedUnits: unitsString(params.provider.committedUsdc),
      deployedUnits: unitsString(params.provider.deployedUsdc),
      capitalReturnedUnits: unitsString(params.provider.capitalReturnedUsdc),
      realisedMarginUnits: unitsString(realised),
      contractualShareUnits: unitsString(share),
      feesAndDeductionsUnits: unitsString(0),
      withdrawalsUnits: unitsString(params.provider.withdrawalsUsdc),
      closingCapitalUnits: unitsString(supplied(params.provider.closing)),
      outstandingUnits: unitsString(params.provider.outstandingUsdc),
      adjustmentsUnits: unitsString(params.provider.adjustmentsUsdc || 0),
    },
    providerBindingCommitment: params.provider.providerBindingCommitment,
  })
}

export function statementsFromClosedCycle(cycle: ClosedCycleAccounting): Array<{
  uid: string
  statement: CycleStatement
  bindingScheme?: 'cycle-secret-v1' | 'standing-key-v1'
}> {
  return cycle.providers.map((provider) => ({
    uid: provider.uid,
    bindingScheme: provider.bindingScheme,
    statement: statementFromLedger({
      cycleDay: cycle.cycleDay,
      revision: cycle.revision,
      provider,
      marginVaultUsdc: cycle.marginVaultUsdc,
      totalDeployedUsdc: cycle.totalDeployedUsdc,
      providerSharePct: cycle.providerSharePct,
    }),
  }))
}
