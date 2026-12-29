import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { defaultBeliefConfig, filterCapacityBelief, type CapacityObservation, type PathSpec } from './belief/capacityBelief'
import { allocateObligation, type RouterPath } from './allocation/correlatedRouter'
import { buildSandboxRoutingScenario } from './sandboxRoutingScenario'
import { sandboxRoutingScenario } from '../../../src/lib/sandbox/scenario'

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

function allocate(obligation: number, observations: CapacityObservation[], cycle: number) {
  const belief = filterCapacityBelief(PATHS, observations, cycle, { ...defaultBeliefConfig(7), particleCount: 200 })
  return allocateObligation({
    obligation,
    paths: ROUTER_PATHS,
    freeByAccount: { ROUTE_NORTH: 30000, ROUTE_SOUTH: 30000 },
    caps: { NORTH: 30000, SOUTH: 30000 },
    belief,
    pathSpecs: PATHS,
    grid: 1000,
    rng: () => 0.5,
  }).amounts.map((row) => ({ route: row.pathId, amountZar: row.amount }))
}

describe('sandbox routing scenario', () => {
  it('replays the same public stages and changes the outstanding allocation after new evidence', () => {
    const first = buildSandboxRoutingScenario()
    const second = buildSandboxRoutingScenario()
    assert.deepEqual(first, second)
    assert.deepEqual(first, sandboxRoutingScenario)

    const initial = first.stages.find((stage) => stage.id === 'initial_allocation')
    const reallocation = first.stages.find((stage) => stage.id === 'reallocation')
    assert.deepEqual(initial && 'allocation' in initial ? initial.allocation : null, [
      { route: 'ROUTE_NORTH', amountZar: 14000 },
      { route: 'ROUTE_SOUTH', amountZar: 8000 },
    ])
    assert.deepEqual(
      reallocation && 'allocationWithoutNewEvidence' in reallocation
        ? reallocation.allocationWithoutNewEvidence
        : null,
      [{ route: 'ROUTE_NORTH', amountZar: 12000 }],
    )
    assert.deepEqual(reallocation && 'allocation' in reallocation ? reallocation.allocation : null, [
      { route: 'ROUTE_NORTH', amountZar: 5000 },
      { route: 'ROUTE_SOUTH', amountZar: 7000 },
    ])
    assert.equal(first.liveExecution, false)
    assert.equal(JSON.stringify(first).includes('particle'), false)
    assert.equal(JSON.stringify(first).includes('meanCapacity'), false)
    const initialOdds = initial && 'consideredSplits' in initial ? initial.consideredSplits : []
    const chosen = initial && 'chosenSplit' in initial ? initial.chosenSplit : null
    assert.equal(Array.isArray(initialOdds) && initialOdds.length === 23, true)
    assert.equal(chosen && 'chance' in chosen ? chosen.chance : null, 0.3688)
    const beforeOdds =
      reallocation && 'consideredSplitsWithoutNewEvidence' in reallocation
        ? reallocation.consideredSplitsWithoutNewEvidence
        : []
    const afterOdds = reallocation && 'consideredSplits' in reallocation ? reallocation.consideredSplits : []
    assert.equal(Array.isArray(beforeOdds) && beforeOdds.length === 13, true)
    assert.equal(Array.isArray(afterOdds) && afterOdds.length === 13, true)
    assert.equal(
      reallocation && 'chosenSplitWithoutNewEvidence' in reallocation
        ? reallocation.chosenSplitWithoutNewEvidence.chance
        : null,
      0.6048,
    )
    assert.equal(reallocation && 'chosenSplit' in reallocation ? reallocation.chosenSplit.chance : null, 0.5147)
  })

  it('keeps the published reallocation when the later R5 000 decline is omitted', () => {
    const withBoth: CapacityObservation[] = [
      { kind: 'delivered', pathId: 'ROUTE_NORTH', amount: 10000, executionCycle: 0, arrivedCycle: 1 },
      { kind: 'declined', pathId: 'ROUTE_NORTH', amount: 7000, cause: 'liquidity', executionCycle: 0, arrivedCycle: 1 },
      { kind: 'declined', pathId: 'ROUTE_NORTH', amount: 5000, cause: 'liquidity', executionCycle: 0, arrivedCycle: 1 },
    ]
    const withoutLaterDecline = withBoth.slice(0, 2)
    assert.deepEqual(allocate(12000, withBoth, 1), allocate(12000, withoutLaterDecline, 1))
    assert.deepEqual(allocate(12000, [], 1), [{ route: 'ROUTE_NORTH', amountZar: 12000 }])
  })
})
