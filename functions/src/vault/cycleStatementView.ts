/**
 * Presentation of a committed cycle statement.
 * Does not change the published statement bytes.
 *
 * adjustmentsUnits is the committed compatibility field for the earnings
 * change from the previous revision. That change is already included in
 * contractualShareUnits and closingCapitalUnits.
 */
import type { CycleStatement } from './cycleCommitment'

export type StatementPresentation = {
  openingCapitalUnits: string
  committedUnits: string
  deployedUnits: string
  unusedUnits: string
  capitalReturnedUnits: string
  realisedMarginUnits: string
  contractualShareUnits: string
  withdrawalsUnits: string
  closingCapitalUnits: string
  outstandingUnits: string
  changeFromPreviousStatement: null | {
    previousEarningsUnits: string
    revisedEarningsUnits: string
    changeUnits: string
    label: 'Change from previous statement'
  }
  reconciles: boolean
  reconciliation: {
    unusedEqualsCommittedMinusDeployed: boolean
    closingEqualsOpeningPlusEarningsMinusWithdrawals: boolean
    earningsIncludeChangeFromPrevious: boolean
  }
}

function bi(value: string | number | undefined): bigint {
  return BigInt(String(value || '0'))
}

export function unusedUnits(statement: Pick<CycleStatement, 'committedUnits' | 'deployedUnits'>): string {
  return (bi(statement.committedUnits) - bi(statement.deployedUnits)).toString()
}

export function previousEarningsUnits(statement: CycleStatement): string | null {
  if (statement.revision <= 1) return null
  return (bi(statement.contractualShareUnits) - bi(statement.adjustmentsUnits)).toString()
}

export function statementReconciles(statement: CycleStatement): StatementPresentation['reconciliation'] {
  const unusedOk = unusedUnits(statement) === (bi(statement.committedUnits) - bi(statement.deployedUnits)).toString()
  const closingOk =
    bi(statement.closingCapitalUnits) ===
    bi(statement.openingCapitalUnits) + bi(statement.contractualShareUnits) - bi(statement.withdrawalsUnits)
  const previous = previousEarningsUnits(statement)
  const earningsIncludeChange =
    statement.revision <= 1
      ? bi(statement.adjustmentsUnits) === 0n
      : previous != null && bi(previous) + bi(statement.adjustmentsUnits) === bi(statement.contractualShareUnits)
  return {
    unusedEqualsCommittedMinusDeployed: unusedOk,
    closingEqualsOpeningPlusEarningsMinusWithdrawals: closingOk,
    earningsIncludeChangeFromPrevious: earningsIncludeChange,
  }
}

export function statementPresentation(statement: CycleStatement): StatementPresentation {
  const reconciliation = statementReconciles(statement)
  const previous = previousEarningsUnits(statement)
  return {
    openingCapitalUnits: statement.openingCapitalUnits,
    committedUnits: statement.committedUnits,
    deployedUnits: statement.deployedUnits,
    unusedUnits: unusedUnits(statement),
    capitalReturnedUnits: statement.capitalReturnedUnits,
    realisedMarginUnits: statement.realisedMarginUnits,
    contractualShareUnits: statement.contractualShareUnits,
    withdrawalsUnits: statement.withdrawalsUnits,
    closingCapitalUnits: statement.closingCapitalUnits,
    outstandingUnits: statement.outstandingUnits,
    changeFromPreviousStatement:
      statement.revision > 1 && previous != null
        ? {
            previousEarningsUnits: previous,
            revisedEarningsUnits: statement.contractualShareUnits,
            changeUnits: statement.adjustmentsUnits,
            label: 'Change from previous statement',
          }
        : null,
    reconciles:
      reconciliation.unusedEqualsCommittedMinusDeployed &&
      reconciliation.closingEqualsOpeningPlusEarningsMinusWithdrawals &&
      reconciliation.earningsIncludeChangeFromPrevious,
    reconciliation,
  }
}
