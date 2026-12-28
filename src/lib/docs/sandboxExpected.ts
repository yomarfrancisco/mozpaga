import {
  SANDBOX_PAYMENT_REFERENCE,
  SANDBOX_PROOF_ID,
  sandboxPartialJourney,
} from '../sandbox/fixtures'
import { sandboxRoutingScenario } from '../sandbox/scenario'

function stage(id: string) {
  const row = sandboxRoutingScenario.stages.find((item) => item.id === id)
  if (!row) throw new Error(`sandbox scenario missing stage ${id}`)
  return row
}

function amountOn(
  rows: ReadonlyArray<{ route: string; amountZar: number }> | undefined,
  route: string,
): number {
  return rows?.find((row) => row.route === route)?.amountZar || 0
}

export function sandboxExpectedResults() {
  const reallocation = stage('reallocation')
  const allocation =
    'allocation' in reallocation
      ? (reallocation.allocation as ReadonlyArray<{ route: string; amountZar: number }>)
      : []
  const without =
    'allocationWithoutNewEvidence' in reallocation
      ? (reallocation.allocationWithoutNewEvidence as ReadonlyArray<{
          route: string
          amountZar: number
        }>)
      : []
  const remainingZar = sandboxPartialJourney.remainingZar
  const redirectedZar = amountOn(allocation, 'ROUTE_SOUTH')
  const redirectedPct =
    remainingZar > 0 ? Math.round((redirectedZar / remainingZar) * 1000) / 10 : 0

  return {
    paymentReference: SANDBOX_PAYMENT_REFERENCE,
    fundedZar: sandboxPartialJourney.totalZar,
    settledZar: sandboxPartialJourney.paidZar,
    outstandingZar: remainingZar,
    reallocatedZar: redirectedZar,
    publishedProof: SANDBOX_PROOF_ID,
    northAfterEvidenceZar: amountOn(allocation, 'ROUTE_NORTH'),
    southAfterEvidenceZar: redirectedZar,
    northWithoutEvidenceZar: amountOn(without, 'ROUTE_NORTH'),
    southWithoutEvidenceZar: amountOn(without, 'ROUTE_SOUTH'),
    redirectedPct,
  }
}

export function formatZar(amount: number): string {
  const sign = amount < 0 ? '−' : ''
  const abs = Math.abs(amount)
  return `${sign}R${String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`
}
