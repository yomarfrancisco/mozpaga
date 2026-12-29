/**
 * Deterministic synthetic routing replay for the public sandbox.
 * Uses the live belief filter and allocator on synthetic bank routes.
 * Publishes public-safe stage outcomes and the allocator odds for those synthetic splits.
 * Does not write balances or settle live payments.
 */

import {
  defaultBeliefConfig,
  filterCapacityBelief,
  regimeAwareDelivery,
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
const GRID = 1000

export type SandboxRouteAmount = { route: string; amountZar: number }
export type SandboxConsideredSplit = {
  allocation: SandboxRouteAmount[]
  chance: number
}

const round4 = (value: number) => Math.round(value * 10000) / 10000

function allocationOf(amounts: Array<{ pathId: string; amount: number }>): SandboxRouteAmount[] {
  return amounts.map((row) => ({ route: row.pathId, amountZar: row.amount }))
}

function consideredSplits(
  obligation: number,
  belief: ReturnType<typeof filterCapacityBelief>,
): SandboxConsideredSplit[] {
  const splits: SandboxConsideredSplit[] = []
  for (let north = 0; north <= obligation; north += GRID) {
    const south = obligation - north
    const amounts: Record<string, number> = {}
    if (north) amounts.ROUTE_NORTH = north
    if (south) amounts.ROUTE_SOUTH = south
    const allocation: SandboxRouteAmount[] = []
    if (north) allocation.push({ route: 'ROUTE_NORTH', amountZar: north })
    if (south) allocation.push({ route: 'ROUTE_SOUTH', amountZar: south })
    splits.push({
      allocation,
      chance: round4(regimeAwareDelivery(belief, PATHS, amounts)),
    })
  }
  return splits
}

function allocate(obligation: number, observations: CapacityObservation[], cycle: number) {
  const belief = filterCapacityBelief(PATHS, observations, cycle, CONFIG)
  const result = allocateObligation({
    obligation,
    paths: ROUTER_PATHS,
    freeByAccount: FREE,
    caps: CAPS,
    belief,
    pathSpecs: PATHS,
    grid: GRID,
    rng: () => 0.5,
  })
  const allocation = allocationOf(result.amounts)
  return {
    allocation,
    consideredSplits: consideredSplits(obligation, belief),
    chosenSplit: { allocation, chance: round4(result.deliveryProbability) },
  }
}

export function buildSandboxRoutingScenario() {
  const initial = allocate(22000, [], 0)
  const evidence: CapacityObservation[] = [
    { kind: 'delivered', pathId: 'ROUTE_NORTH', amount: 10000, executionCycle: 0, arrivedCycle: 1 },
    { kind: 'declined', pathId: 'ROUTE_NORTH', amount: 7000, cause: 'liquidity', executionCycle: 0, arrivedCycle: 1 },
    { kind: 'declined', pathId: 'ROUTE_NORTH', amount: 5000, cause: 'liquidity', executionCycle: 0, arrivedCycle: 1 },
  ]
  const withoutEvidence = allocate(12000, [], 1)
  const reallocation = allocate(12000, evidence, 1)

  return {
    ok: true,
    sandbox: true,
    kind: 'simulated_replay',
    paymentReference: 'SANDBOX-REF',
    liveExecution: false,
    note:
      'Deterministic synthetic replay. The live belief filter and allocator ran on synthetic bank routes. This is not live settlement, not a live path score, and not a production bank instruction.',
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
        allocation: initial.allocation,
        consideredSplits: initial.consideredSplits,
        chosenSplit: initial.chosenSplit,
        simulatedDecision: true,
        recordedOutcome: 'The allocator split the obligation across the two synthetic bank routes.',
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
          'ROUTE_NORTH delivered the first part, then later attempts on that route declined for liquidity. Delivery records that the route completed a payment. A liquidity decline says the route could not take that later amount in the same cycle. The R7 000 decline is the observation that changes the capacity belief. The later R5 000 decline does not move the next allocation further.',
      },
      {
        id: 'reallocation',
        title: 'Outstanding amount reallocated',
        paymentReference: 'SANDBOX-REF',
        previousAllocation: initial.allocation,
        allocationWithoutNewEvidence: withoutEvidence.allocation,
        consideredSplitsWithoutNewEvidence: withoutEvidence.consideredSplits,
        chosenSplitWithoutNewEvidence: withoutEvidence.chosenSplit,
        allocation: reallocation.allocation,
        consideredSplits: reallocation.consideredSplits,
        chosenSplit: reallocation.chosenSplit,
        simulatedDecision: true,
        recordedOutcome:
          'The outstanding R12 000 is allocated again. It is not the unused remainder of the first split. Without the new evidence, the allocator would place all R12 000 on ROUTE_NORTH. After the liquidity evidence, it redistributes the outstanding R12 000 across eligible routes: R5 000 on ROUTE_NORTH and R7 000 on ROUTE_SOUTH. The next allocation uses the updated belief after capacity is predicted forward one cycle. A decline lowers the amount a route can still carry. It does not remove the route.',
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
