import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  LIMIT,
  X,
  boundaryProbabilities,
  checkAlgebra,
  checkBoundariesAndMargins,
  checkExplicitActions,
  checkReduction,
  eq,
  finiteDeploymentRegret,
  finiteOptimum,
  num,
  rat,
  snum,
  sscale,
  stageCost,
} from './two-clock-two-unit'

describe('two-clock two-unit checkpoint', () => {
  it('recovers the closed form and the earlier numerical interval', () => {
    checkAlgebra()
    const limit = sscale(X, rat(5, 32))
    assert.equal(snum(limit), snum(LIMIT))
    assert.ok(snum(limit) > 0.149936158926)
    assert.ok(snum(limit) < 0.149936182311)
  })

  it('separates joint concordance from both paths releasing early', () => {
    const boundary = boundaryProbabilities()
    assert.equal(boundary.bothConc.n, 4n)
    assert.equal(boundary.bothConc.d, 25n)
    assert.equal(boundary.bothEarly.n, 1n)
    assert.equal(boundary.bothEarly.d, 25n)
    assert.equal(boundary.predictiveConc.n, 1n)
    assert.equal(boundary.predictiveConc.d, 4n)
    assert.equal(boundary.predictiveEarly.n, 1n)
    assert.equal(boundary.predictiveEarly.d, 16n)
    assert.equal(boundary.full0.n, 4n)
    assert.equal(boundary.one2.n, 17n)
    assert.equal(boundary.one2.d, 50n)
  })

  it('checks the named margins on fixed path labels', () => {
    checkBoundariesAndMargins()
    assert.equal(stageCost(2, 1, 1, 0).n, 11n)
    assert.equal(stageCost(2, 1, 1, 4).d, 50n)
  })

  it('matches the candidate value on separate cash and exposure balances', () => {
    const checked = checkExplicitActions(3)
    assert.ok(checked > 0)
    const reduction = checkReduction(4)
    assert.equal(reduction.mismatches, 0)
    assert.ok(reduction.unequal > 0)
  })

  it('keeps finite-horizon values below the infinite limit', () => {
    const unweighted = finiteOptimum(6, false)
    const weighted = finiteOptimum(6, true)
    const regret = finiteDeploymentRegret(12)
    assert.equal(unweighted.deviations.length, 0)
    assert.equal(weighted.deviations.length, 0)
    assert.ok(num(unweighted.cost) / 2 < snum(sscale(X, rat(1, 4))))
    assert.ok(num(regret) < snum(LIMIT))
    assert.ok(eq(regret, rat(1365660334830861479n, 9765625000000000000n)))
  })
})
