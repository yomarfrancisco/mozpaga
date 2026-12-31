import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  affinityAfter,
  beta,
  expectedErrors,
  learnerLoss,
  num,
  rat,
  show,
  smallDesk,
  symmetricLimit,
} from './two-clock-learning-limit'

describe('two-clock learning-limit checkpoint', () => {
  it('keeps the 40/10 learner and separates the asymmetric vote rule', () => {
    const a = rat(2, 5)
    const b = rat(1, 10)
    for (const T of [2, 8, 40]) {
      assert.equal(num(learnerLoss(a, b, T, 'bayes')), num(learnerLoss(a, b, T, 'votes')))
    }
    assert.equal(show(learnerLoss(a, b, 2, 'bayes')), '3/20')
    assert.equal(show(learnerLoss(a, b, 8, 'bayes')), '4082853/20000000')

    const a2 = rat(9, 20)
    const b2 = rat(1, 5)
    assert.equal(show(learnerLoss(a2, b2, 8, 'bayes')), '94949017/512000000')
    assert.equal(show(learnerLoss(a2, b2, 8, 'votes')), '100663117/512000000')
    assert.ok(num(learnerLoss(a2, b2, 40, 'votes')) > num(learnerLoss(a2, b2, 40, 'bayes')))
  })

  it('matches adaptive history affinity to the Bhattacharyya power', () => {
    const a = rat(9, 20)
    const b = rat(1, 5)
    const coefficient = beta(0.45, 0.2)
    for (let k = 0; k <= 4; k++) {
      const got = affinityAfter(a, b, k)
      assert.ok(Math.abs(got.affinity - coefficient ** k) < 1e-9)
      assert.ok(got.error <= 0.5 * coefficient ** k + 1e-12)
    }
  })

  it('recovers the 40/10 limit and the symmetric family formula', () => {
    const forty = symmetricLimit(rat(2, 5), rat(1, 10))
    assert.equal(forty.errors.n, 25n)
    assert.equal(forty.errors.d, 18n)
    assert.equal(forty.limit.n, 25n)
    assert.equal(forty.limit.d, 96n)
    const other = symmetricLimit(rat(9, 20), rat(1, 20))
    assert.equal(other.limit.n, 25n)
    assert.equal(other.limit.d, 124n)
    const errors = expectedErrors(rat(2, 5), rat(1, 10), 30)
    assert.ok(num(errors) < 25 / 18)
    assert.ok(num(errors) > 1.38)
  })

  it('separates information value from concentrating-learner regret', () => {
    const learner = smallDesk(1, 12, 'learner')
    const optimal = smallDesk(1, 12, 'optimal')
    assert.equal(learner.n, optimal.n)
    assert.equal(learner.d, optimal.d)
    const informed = smallDesk(2, 12, 'informed')
    const best = smallDesk(2, 12, 'optimal')
    const concentrated = smallDesk(2, 12, 'learner')
    assert.ok(num(informed) - num(best) < num(informed) - num(concentrated))
  })
})
