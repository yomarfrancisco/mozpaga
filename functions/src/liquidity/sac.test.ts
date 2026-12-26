import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { defaultBeliefConfig, filterCapacityBelief } from './capacityBelief'
import { defaultPaths, type ObservableCycle } from './corridorSim'
import { emptyBooks } from './ledgers'
import {
  AMOUNT_SCALE,
  PENALTY_WEIGHTS,
  SETTLEMENT_INCOME_RATE,
  createWeights,
  projectAction,
  proposeMeanAction,
  rewardFromCycle,
  safeAction,
  trainSac,
} from './sac'

function view(partial: Partial<ObservableCycle> = {}): ObservableCycle {
  const paths = defaultPaths()
  return {
    cycle: 0,
    date: '2026-12-01',
    bankingDay: true,
    weekday: 2,
    hourSast: 9,
    books: {
      ...emptyBooks(),
      assets: [
        { id: 'zar', accountId: 'zar', currency: 'ZAR', amount: 40, stage: 'liquid' },
        { id: 'hold', accountId: 'zar-hold', currency: 'ZAR', amount: 25, stage: 'liquid' },
        { id: 'usdc', accountId: 'usdc', currency: 'USDC', amount: 10, stage: 'liquid' },
      ],
    },
    belief: filterCapacityBelief(paths, [], 0, { ...defaultBeliefConfig(1), particleCount: 40 }),
    observationsKnown: [],
    demand: 30,
    obligationsDue: 30,
    freeZar: 40,
    ...partial,
  }
}

describe('SAC projection and learning', () => {
  it('never lets random or extreme proposals spend past free float', () => {
    const state = view()
    for (let i = 0; i < 1000000; i++) {
      const proposed = [
        Math.random() * 4 - 1,
        Math.random() * 4 - 1,
        Math.random() * 4 - 1,
        Math.random() * 4 - 1,
        Math.random() * 4 - 1,
        Math.random() * 4 - 1,
      ]
      const projected = projectAction(proposed, state)
      const budgets = projected.corrected[1] + projected.corrected[2] + projected.corrected[3]
      assert.ok(projected.corrected[0] <= state.freeZar + 1e-9)
      assert.ok(budgets <= state.freeZar + 1e-9)
      assert.ok(projected.corrected[4] <= 25 + 1e-9)
      assert.ok(projected.corrected.every((amount) => amount >= -1e-9))
    }
    const extreme = projectAction([9, 9, 9, 9, 9, 9], state)
    assert.ok(extreme.corrected[1] + extreme.corrected[2] + extreme.corrected[3] <= 40 + 1e-9)
  })

  it('cuts yesterday budgets when free float falls, and uses zero budgets as the safe action', () => {
    const tighter = view({ freeZar: 5 })
    const projected = projectAction([0.2, 0.8, 0.8, 0.8, 0, 0], tighter)
    assert.ok(projected.corrected[1] + projected.corrected[2] + projected.corrected[3] <= 5 + 1e-9)
    assert.deepEqual(safeAction(), [0, 0, 0, 0, 0, 0])
  })

  it('blocks vault use after the 15:00 cutoff', () => {
    const late = projectAction([0, 0, 0, 0, 0, 1], view({ hourSast: 16 }))
    assert.equal(late.corrected[5], 0)
  })

  it('scores settlement income and the chosen penalty weights', () => {
    assert.equal(SETTLEMENT_INCOME_RATE, 0.03)
    assert.deepEqual(PENALTY_WEIGHTS, { undelivered: 0.03, missed: 0.25, projection: 0.05 })
    const reward = rewardFromCycle({
      settledOnTime: 100,
      refunds: 50,
      missedDeadlines: 2,
      projectionDistance: 4,
      replenishCost: 0.2,
    })
    assert.equal(Number(reward.toFixed(2)), 0.6)
  })

  it('starts with a reserve below free float so settlement can still run', () => {
    const weights = createWeights(17)
    const drawn = proposeMeanAction(weights, Array(16).fill(0))
    const projected = projectAction(drawn.proposed, view())
    assert.ok(projected.corrected[0] < 40)
    assert.ok(projected.corrected[1] + projected.corrected[2] + projected.corrected[3] > 0)
  })

  it('learns to replenish when the calculable problem needs more operating float', () => {
    const report = trainSac({
      steps: 40,
      seed: 5,
      rollout: (weights, rng) => {
        const need = rng() > 0.5
        const state = Array(16).fill(0)
        state[9] = need ? 0.05 : 0.6
        const proposed = [0.1, 0.2, 0.2, 0.2, need ? 0.8 : 0.05, 0]
        const reward = need ? proposed[4] : 1 - proposed[4]
        void weights
        return [{
          state,
          proposed,
          corrected: proposed.map((value) => value * AMOUNT_SCALE),
          reward,
          nextState: state,
          done: true,
        }]
      },
    })
    assert.ok(report.weights.version)
    assert.ok(Number.isFinite(report.proposedEntropy))
    assert.ok(Number.isFinite(report.correctedVariety))
    const start = createWeights(5)
    assert.notEqual(report.weights.bMean[4], start.bMean[4])
  })
})
