import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildSandboxRoutingScenario } from './sandboxRoutingScenario'
import { sandboxRoutingScenario } from '../../../src/lib/sandbox/scenario'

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
    assert.deepEqual(reallocation && 'allocation' in reallocation ? reallocation.allocation : null, [
      { route: 'ROUTE_NORTH', amountZar: 5000 },
      { route: 'ROUTE_SOUTH', amountZar: 7000 },
    ])
    assert.equal(first.liveExecution, false)
    assert.equal(JSON.stringify(first).includes('particle'), false)
    assert.equal(JSON.stringify(first).includes('deliveryProbability'), false)
  })
})
