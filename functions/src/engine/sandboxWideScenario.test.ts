import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildSandboxWideScenario } from './sandboxWideScenario'
import { sandboxWideScenario } from '../../../src/lib/sandbox/wideScenario'

describe('sandbox wide routing scenario', () => {
  it('rebuilds the recorded wide payment from the engine', () => {
    const first = buildSandboxWideScenario()
    const second = buildSandboxWideScenario()
    assert.deepEqual(first, second)
    assert.deepEqual(first, sandboxWideScenario)
    assert.equal(first.payment, 'SANDBOX-WIDE')
    assert.equal(first.first.scored, 22400)
    assert.equal(first.first.distinct, 11282)
    assert.equal(first.first.short.length, 8)
    assert.equal(first.liveExecution, false)
    const published = JSON.stringify(first)
    assert.equal(published.includes('particle'), false)
    assert.equal(published.includes('meanCapacity'), false)
    assert.equal(published.includes('BCI'), false)
    assert.equal(published.includes('Capitec'), false)
  })
})
