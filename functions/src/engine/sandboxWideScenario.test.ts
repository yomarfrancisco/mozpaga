import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildSandboxWideScenario, compareWidePathSelection } from './sandboxWideScenario'
import { sandboxWideScenario } from '../../../src/lib/sandbox/wideScenario'

const BANK_TOKENS = [
  'bci',
  'bim',
  'fnb_mz',
  'standard_mz',
  'moza',
  'absa_mz',
  'vista_mz',
  'fnb_za',
  'capitec',
  'absa_za',
  'standard_za',
  'nedbank',
  'investec',
  'discovery',
  'tyme',
  'BCI',
  'Capitec',
]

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
    for (const token of BANK_TOKENS) {
      assert.equal(published.includes(token), false, token)
    }
    assert.deepEqual(first.first.shortBins, [0, 0, 0, 0, 0, 0, 0, 8])
  })

  it('compares path selection on a held-out synthetic decline without SAC', () => {
    const study = compareWidePathSelection()
    assert.equal(study.heldOut, true)
    assert.equal(study.first.length, 4)
    assert.equal(study.afterDecline.length, 4)
    const diversified = study.first.find((row) => row.policy === 'diversified_shortlist')
    assert.ok(diversified)
    assert.equal(diversified?.shortlisted, 8)
    assert.ok((diversified?.deliveryProbability || 0) > 0)
  })
})
