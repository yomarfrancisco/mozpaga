import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { defaultBeliefConfig, filterCapacityBelief } from '../belief/capacityBelief'
import { defaultPaths, type ObservableCycle } from '../simulator/corridorSim'
import { emptyBooks } from './ledgers'
import {
  AMOUNT_SCALE,
  PENALTY_WEIGHTS,
  SETTLEMENT_INCOME_RATE,
  SAC_LIVE_STATE_DIM,
  SAC_STATE_DIM,
  createWeights,
  encodeState,
  projectAction,
  projectOntoCappedSimplex,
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
      assert.ok(projected.corrected[0] + budgets <= state.freeZar + 1e-9)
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

  it('projects an infeasible reserve and budget proposal onto the Euclidean feasible set', () => {
    const projected = projectOntoCappedSimplex([40, 40, 1, 1], 40)
    assert.deepEqual(
      projected.map((value) => Number(value.toFixed(6))),
      [20, 20, 0, 0]
    )
    const action = projectAction([0.4, 0.4, 0.01, 0.01, 0, 0], view())
    const used = action.corrected[0] + action.corrected[1] + action.corrected[2] + action.corrected[3]
    assert.ok(used <= 40 + 1e-9)
    assert.ok(action.corrected[0] > 0)
    const feasible = projectAction([0.05, 0.1, 0.1, 0.1, 0, 0], view())
    assert.deepEqual(
      feasible.corrected.slice(0, 4).map((value) => Number(value.toFixed(6))),
      [5, 10, 10, 10]
    )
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

  it('encodes the paper compressed belief without changing the frozen live prefix', () => {
    const state = encodeState(view())
    assert.equal(state.length, SAC_STATE_DIM)
    assert.equal(SAC_LIVE_STATE_DIM, 16)
    const belief = view().belief
    assert.equal(state[0], belief.regime[0])
    assert.ok(Math.abs(state[3] - belief.paths[0].meanCapacity / 100) < 1e-9)
    assert.ok(state.slice(16).some((value) => value !== 0))
    assert.ok(state[16] === belief.paths[0].meanLogCapacity)
    assert.ok(state[18] === belief.paths[0].epsilon)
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
