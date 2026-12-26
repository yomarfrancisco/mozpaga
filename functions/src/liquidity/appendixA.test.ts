import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  bestSplit,
  deliveryProbability,
  independentObjective,
  pickhardtRichterCost,
  sameSplit,
  uniformSuccess,
  type Split,
} from './appendixA'

function close(actual: number, expected: number, digits = 3): void {
  assert.equal(Number(actual.toFixed(digits)), expected)
}

describe('Appendix A worked example', () => {
  const illustrated: Split = [25, 30, 15, 30]

  it('scores the illustrated split at 0.653, 0.248 and 0.400', () => {
    close(deliveryProbability(illustrated, 0), 0.653)
    close(deliveryProbability(illustrated, 1), 0.248)
    close(deliveryProbability(illustrated, 0.625), 0.4)
  })

  it('finds the best split at 0%, 40%, 42.5% and 62.5% tightening', () => {
    assert.equal(sameSplit(bestSplit(0).split, [60, 40, 0, 0]), true)
    assert.equal(sameSplit(bestSplit(0.4).split, [52.5, 47.5, 0, 0]), true)
    assert.equal(sameSplit(bestSplit(0.425).split, [32.5, 35, 15, 17.5]), true)
    assert.equal(sameSplit(bestSplit(0.625).split, illustrated), true)
  })

  it('loses at most 3.8 percentage points when paths are treated as independent, at 37.5%', () => {
    let worst = 0
    let worstAt = 0
    for (let step = 0; step <= 40; step++) {
      const tightening = step * 0.025
      const aware = bestSplit(tightening)
      const independent = bestSplit(tightening, independentObjective)
      const gap = aware.value - deliveryProbability(independent.split, tightening)
      if (gap > worst) {
        worst = gap
        worstAt = tightening
      }
    }
    assert.equal(Number((worst * 100).toFixed(1)), 3.8)
    assert.equal(worstAt, 0.375)
  })

  it('matches Pickhardt and Richter when there is one regime and delivery is certain', () => {
    const capacities = [8, 5, 3]
    const amount = 6
    let bestProduct = -1
    let bestCost = Number.POSITIVE_INFINITY
    for (let a = 0; a <= amount; a++) {
      for (let b = 0; b <= amount - a; b++) {
        const c = amount - a - b
        const parts = [a, b, c]
        let product = 1
        let cost = 0
        for (let i = 0; i < parts.length; i++) {
          product *= uniformSuccess(parts[i], capacities[i])
          cost += pickhardtRichterCost(parts[i], capacities[i])
        }
        if (product > bestProduct) bestProduct = product
        if (cost < bestCost) bestCost = cost
      }
    }
    assert.ok(bestProduct > 0)
    assert.equal(Number((-Math.log(bestProduct)).toFixed(10)), Number(bestCost.toFixed(10)))
  })
})
