import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  exactSafetyCapital,
  expectedThroughput,
  expectedThroughputExactRatio,
  fluidValue,
  fullFulfilmentProbability,
  peakNormalisedPremium,
  threeWindowFluidClosed,
} from './many-window-fluid'

describe('many-window fluid extension', () => {
  it('rejects R10 on the small exact counterexample', () => {
    const premium = (capital: number) =>
      expectedThroughputExactRatio(3, 2, capital, 1, 4).toNumber() -
      expectedThroughputExactRatio(3, 2, capital, 1, 8).toNumber()
    assert.equal(premium(2), 0.09375)
    assert.equal(premium(3), 0.136474609375)
    assert.equal(premium(4), 0)
    assert.ok(premium(3) > premium(2))
  })

  it('matches the three-window fluid closed form and peak premium', () => {
    for (const q of [0, 0.4, 0.7, 1]) {
      for (const k of [0.5, 1, 1.2, 1.6, 2]) {
        assert.ok(Math.abs(fluidValue(3, k, q) - threeWindowFluidClosed(k, q)) < 1e-12)
      }
    }
    assert.ok(Math.abs(peakNormalisedPremium(3, 0.4, 0.7) - 0.42) < 1e-12)
    assert.ok(Math.abs(peakNormalisedPremium(4, 0.4, 0.7) - 0.3 * (2 + 0.4 ** 2)) < 1e-12)
  })

  it('represents full fulfilment by the maximum slow cohort', () => {
    assert.equal(fullFulfilmentProbability(3, 4, 3, 0.4), 0)
    assert.equal(fullFulfilmentProbability(3, 4, 8, 0.4), 1)
    assert.equal(exactSafetyCapital(3, 4, 0.4, 1), 8)
    assert.equal(exactSafetyCapital(3, 4, 1, 1), 4)
    assert.equal(exactSafetyCapital(3, 4, 0, 0.9), 8)
  })

  it('keeps two-window finite premium peaked at window demand on a small grid', () => {
    const prem = [9, 10, 11].map(
      (capital) => expectedThroughput(2, 10, capital, 0.7) - expectedThroughput(2, 10, capital, 0.4),
    )
    assert.ok(prem[1] > prem[0])
    assert.ok(prem[1] > prem[2])
  })
})
