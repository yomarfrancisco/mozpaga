import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../belief/capacityBelief'
import { fitIfrTails, surrogateJt, weibullSurvival } from './surrogate'

const paths: PathSpec[] = [
  { id: 'a', groupId: 'bank-a', mu: Math.log(200), rho: 0.8, sigma: 0.05, zeta: [0, -0.12, -0.3] },
  { id: 'b', groupId: 'bank-b', mu: Math.log(160), rho: 0.8, sigma: 0.05, zeta: [0, -0.12, -0.3] },
]

describe('concave surrogate', () => {
  it('fits increasing-failure-rate tails and scores equation 7', () => {
    const belief = filterCapacityBelief(paths, [], 0, { ...defaultBeliefConfig(1), particleCount: 80 })
    const fitted = fitIfrTails(belief, paths)
    assert.equal(fitted.length, 6)
    assert.ok(weibullSurvival(10, 40) > weibullSurvival(30, 40))
    const value = surrogateJt(belief, fitted, { a: 25, b: 30 })
    assert.ok(Number.isFinite(value))
    assert.ok(value < 0)
  })
})
