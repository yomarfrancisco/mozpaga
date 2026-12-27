/**
 * Deterministic synthetic routing replay for the public sandbox.
 * Uses the live belief filter and allocator on made-up routes.
 * Publishes only public-safe stage outcomes. Does not write balances or settle live payments.
 */

import {
  defaultBeliefConfig,
  filterCapacityBelief,
  type CapacityObservation,
  type PathSpec,
} from './belief/capacityBelief'
import { allocateObligation, type RouterPath } from './allocation/correlatedRouter'

const PATHS: PathSpec[] = [
  { id: 'ROUTE_NORTH', groupId: 'NORTH', mu: Math.log(22000), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
  { id: 'ROUTE_SOUTH', groupId: 'SOUTH', mu: Math.log(15000), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
]

const ROUTER_PATHS: RouterPath[] = PATHS.map((path) => ({
  id: path.id,
  accountId: path.id,
  currency: 'ZAR',
  capGroup: path.groupId,
  fee: 0,
}))

const FREE = { ROUTE_NORTH: 30000, ROUTE_SOUTH: 30000 }
const CAPS = { NORTH: 30000, SOUTH: 30000 }
const CONFIG = { ...defaultBeliefConfig(7), particleCount: 200 }

export type SandboxRouteAmount = { route: string; amountZar: number }

function allocate(obligation: number, observations: CapacityObservation[], cycle: number): SandboxRouteAmount[] {
  const belief = filterCapacityBelief(PATHS, observations, cycle, CONFIG)
  const result = allocateObligation({
    obligation,
    paths: ROUTER_PATHS,
    freeByAccount: FREE,
    caps: CAPS,
    belief,
    pathSpecs: PATHS,
    grid: 1000,
    rng: () => 0.5,
  })
  return result.amounts.map((row) => ({ route: row.pathId, amountZar: row.amount }))
}

export function buildSandboxRoutingScenario() {
  const initialAllocation = allocate(22000, [], 0)
  const evidence: CapacityObservation[] = [
    { kind: 'delivered', pathId: 'ROUTE_NORTH', amount: 10000, executionCycle: 0, arrivedCycle: 1 },
    { kind: 'declined', pathId: 'ROUTE_NORTH', amount: 7000, cause: 'liquidity', executionCycle: 0, arrivedCycle: 1 },
    { kind: 'declined', pathId: 'ROUTE_NORTH', amount: 5000, cause: 'liquidity', executionCycle: 0, arrivedCycle: 1 },
  ]
  const reallocation = allocate(12000, evidence, 1)

  return {
    ok: true,
    sandbox: true,
    kind: 'simulated_replay',
    paymentReference: 'SANDBOX-REF',
    liveExecution: false,
    note:
      'Deterministic synthetic replay. The live belief filter and allocator ran on made-up routes. This is not live settlement, not a live path score, and not a production bank instruction.',
    stages: [
      {
        id: 'accepted',
        title: 'Funded payment accepted',
        paymentReference: 'SANDBOX-REF',
        totalZar: 22000,
        recordedOutcome: 'The synthetic invoice is funded and accepted.',
      },
      {
        id: 'initial_allocation',
        title: 'Initial allocation across eligible routes',
        paymentReference: 'SANDBOX-REF',
        allocation: initialAllocation,
        simulatedDecision: true,
        recordedOutcome: 'The allocator split the obligation across the two synthetic routes.',
      },
      {
        id: 'partial_settlement',
        title: 'Partial settlement',
        paymentReference: 'SANDBOX-REF',
        paidZar: 10000,
        remainingZar: 12000,
        recordedOutcome: 'The first R10 000 landed. R12 000 remained outstanding.',
      },
      {
        id: 'new_evidence',
        title: 'New evidence updates available capacity',
        paymentReference: 'SANDBOX-REF',
        evidence: [
          { route: 'ROUTE_NORTH', outcome: 'delivered', amountZar: 10000 },
          { route: 'ROUTE_NORTH', outcome: 'declined', cause: 'liquidity', amountZar: 7000 },
          { route: 'ROUTE_NORTH', outcome: 'declined', cause: 'liquidity', amountZar: 5000 },
        ],
        recordedOutcome:
          'ROUTE_NORTH delivered the first part, then later attempts on that route declined for liquidity. That evidence updates the capacity belief used by the next allocation.',
      },
      {
        id: 'reallocation',
        title: 'Outstanding amount reallocated',
        paymentReference: 'SANDBOX-REF',
        previousAllocation: initialAllocation,
        allocation: reallocation,
        simulatedDecision: true,
        recordedOutcome: 'The allocator placed the outstanding R12 000 again after the new evidence.',
      },
      {
        id: 'completed',
        title: 'Completion and published proofs',
        paymentReference: 'SANDBOX-REF',
        complete: true,
        proofs: [
          { id: 'SANDBOX-PROOF-1', partNo: 1, partTotal: 3, amountZar: 10000 },
          { id: 'SANDBOX-PROOF-2', partNo: 2, partTotal: 3, amountZar: 7000 },
          { id: 'SANDBOX-PROOF-3', partNo: 3, partTotal: 3, amountZar: 5000 },
        ],
        recordedOutcome:
          'The recorded replay completes the remaining parts and publishes a proof for each paid part. The live sandbox snapshot in get_payments still shows SANDBOX-REF at the partial stage.',
      },
    ],
  }
}
