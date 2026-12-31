import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../belief/capacityBelief'
import { allocateObligation, type RouterPath } from './correlatedRouter'

const specs: PathSpec[] = [
  { id: 'bank-a', groupId: 'bank-a', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
  { id: 'bank-b', groupId: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22] },
]
const paths: RouterPath[] = specs.map((spec) => ({
  id: spec.id,
  accountId: 'zar',
  currency: 'ZAR',
  capGroup: spec.id,
  fee: 0,
}))

describe('versioned allocation certificate', () => {
  it('keeps the existing numeric gap fields and adds a versioned object', () => {
    const belief = filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(3), particleCount: 40 })
    const result = allocateObligation({
      obligation: 22,
      paths,
      freeByAccount: { zar: 22 },
      caps: { 'bank-a': 22, 'bank-b': 22 },
      belief,
      pathSpecs: specs,
      grid: 5,
      residualMode: 'hybrid',
      rng: () => 0.2,
    })
    assert.equal(typeof result.optimalityGap, 'number')
    assert.equal(result.certificate.version, 1)
    assert.equal(result.certificate.kind, result.certificateKind)
    assert.equal(result.certificate.available, result.certificateAvailable)
    assert.equal(result.certificate.restrictedGap, result.reportedOptimalityGap)
    assert.equal(result.certificate.fullFeasibleUpperGap, result.fullFeasibleUpperGap)
    assert.ok(['unavailable', 'restricted-candidate-set', 'full-feasible-loose', 'proposition-2'].includes(result.certificate.kind))
  })

  it('marks fallback certificates unavailable without removing the live numeric gap', () => {
    const belief = filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(3), particleCount: 40 })
    const result = allocateObligation({
      obligation: 22,
      paths,
      freeByAccount: { zar: 22 },
      caps: { 'bank-a': 1, 'bank-b': 1 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
    })
    if (result.allocationSource === 'fallback') {
      assert.equal(result.certificate.kind, 'unavailable')
      assert.equal(result.certificate.available, false)
      assert.equal(result.certificate.gap, null)
      assert.equal(typeof result.optimalityGap, 'number')
    }
  })
})
