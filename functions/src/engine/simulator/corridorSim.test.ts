import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CALIBRATION_NOTES,
  DEFAULT_GUESSES,
  defaultPaths,
  fixedPolicy,
  isBankingDay,
  runEpisode,
} from './corridorSim'
import type { CapacityObservation } from '../belief/capacityBelief'
import { policyB } from '../control/policies'

describe('corridor simulator', () => {
  it('treats weekends and the listed holidays as closed banking days', () => {
    assert.equal(isBankingDay('2026-12-25'), false)
    assert.equal(isBankingDay('2026-12-26'), false)
    assert.equal(isBankingDay('2026-12-27'), false)
    assert.equal(isBankingDay('2026-12-28'), true)
  })

  it('does not settle demand on a closed day and keeps ledger totals from rising', () => {
    const episode = runEpisode({
      seed: 4,
      startDate: '2026-12-25',
      cycles: 3,
      choose: fixedPolicy(),
    })
    assert.equal(episode.cycles[0].settledOnTime, 0)
    assert.equal(episode.cycles[1].settledOnTime, 0)
    assert.ok(episode.cycles.every((cycle) => cycle.conserved))
  })

  it('records the guesses that history cannot yet fix, and holds out the last days', () => {
    assert.ok(CALIBRATION_NOTES.stillGuesses.length >= 5)
    assert.equal(CALIBRATION_NOTES.holdOutFrom, '2026-12-13')
    assert.ok(DEFAULT_GUESSES.missingMessageRate > 0)
  })

  it('can run a freeze without the policy seeing true capacity', () => {
    const episode = runEpisode({
      seed: 9,
      startDate: '2026-12-01',
      cycles: 6,
      forceRegime: 2,
      choose: (view) => {
        assert.equal('capacity' in view, false)
        assert.equal('trueRegime' in view, false)
        assert.ok(view.belief.paths.length > 0)
        return fixedPolicy()(view)
      },
    })
    assert.equal(episode.cycles.length, 6)
    assert.ok(episode.committedCapital > 0)
    assert.ok(episode.cycles.every((cycle) => cycle.conserved))
  })

  it('reuses returned float on the same day when delivery is faster than the promise', () => {
    const episode = runEpisode({
      seed: 2,
      startDate: '2026-12-01',
      cycles: 2,
      deliveryHours: 4,
      guesses: {
        regimeTransition: [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        replenishDelayCycles: 2,
        replenishCost: 0,
        missingMessageRate: 0,
        lateMessageRate: 0,
        demandBurst: 1,
        mznCarryLoss: 0,
        theta: 1,
      },
      forceRegime: 0,
      choose: () => ({ replenish: [], reserve: {}, budgets: {}, vaultUse: 0 }),
    })
    assert.ok(episode.deliveredZar > 0)
    assert.ok(episode.cycles.every((cycle) => cycle.conserved))
  })

  it('can settle on a banking day inside the 18-hour deadline', () => {
    const episode = runEpisode({
      seed: 2,
      startDate: '2026-12-01',
      cycles: 4,
      guesses: {
        regimeTransition: [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        replenishDelayCycles: 2,
        replenishCost: 0,
        missingMessageRate: 0,
        lateMessageRate: 0,
        demandBurst: 1,
        mznCarryLoss: 0,
        theta: 1,
      },
      forceRegime: 0,
      choose: () => ({ replenish: [], reserve: {}, budgets: {}, vaultUse: 0 }),
    })
    assert.ok(episode.settledOnTime > 0)
    assert.ok(episode.cycles.every((cycle) => cycle.conserved))
  })

  it('gives each bank its own hidden speed and does not show true speeds to the engine', () => {
    const paths = defaultPaths()
    assert.notEqual(paths[0]?.typicalHours, paths[1]?.typicalHours)
    assert.ok((paths[0]?.spreadHours || 0) > 0)
    const seen: CapacityObservation[] = []
    runEpisode({
      seed: 3,
      startDate: '2026-12-01',
      cycles: 2,
      guesses: {
        regimeTransition: [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        replenishDelayCycles: 2,
        replenishCost: 0,
        missingMessageRate: 0,
        lateMessageRate: 0,
        demandBurst: 1,
        mznCarryLoss: 0,
        theta: 1,
      },
      forceRegime: 0,
      choose: (view) => {
        assert.equal('typicalHours' in view, false)
        assert.equal('trueSpeeds' in view, false)
        assert.ok((view.speedBeliefs || []).every((row) => row.sampleCount < 99))
        return { replenish: [], reserve: {}, budgets: {}, vaultUse: 0 }
      },
      onObservation: (observation) => seen.push(observation),
    })
    const authorisedAt = seen.findIndex((row) => row.kind === 'authorised')
    const deliveredAt = seen.findIndex((row) => row.kind === 'delivered')
    assert.ok(authorisedAt >= 0)
    assert.ok(deliveredAt > authorisedAt)
  })

  it('uses up a bank daily capacity as payments go through it', () => {
    const seen: CapacityObservation[] = []
    runEpisode({
      seed: 5,
      startDate: '2026-12-01',
      cycles: 1,
      paths: defaultPaths().map((path) => ({ ...path, mu: Math.log(5), sigma: 0.001 })),
      guesses: {
        regimeTransition: [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
        ],
        replenishDelayCycles: 2,
        replenishCost: 0,
        missingMessageRate: 0,
        lateMessageRate: 0,
        demandBurst: 1,
        mznCarryLoss: 0,
        theta: 1,
      },
      forceRegime: 0,
      deliveryHours: 4,
      choose: () => ({ replenish: [], reserve: {}, budgets: { 'bank-a': 4, 'bank-b': 4, rail: 4 }, vaultUse: 0 }),
      onObservation: (observation) => seen.push(observation),
    })
    const declined = seen.filter((row) => row.kind === 'declined')
    const authorised = seen.filter((row) => row.kind === 'authorised')
    assert.ok(authorised.length > 0)
    assert.ok(declined.length > 0)
  })

  it('lets the engine pay today with the cash on hand, without first subtracting today\'s demand', () => {
    let seen = false
    runEpisode({
      seed: 1000,
      startDate: '2026-12-13',
      cycles: 3,
      choose: (view) => {
        if (!view.bankingDay || seen) return fixedPolicy()(view)
        const liquid = view.books.assets
          .filter((asset) => asset.accountId === 'zar' && asset.stage === 'liquid')
          .reduce((sum, asset) => sum + asset.amount, 0)
        assert.equal(view.freeZar, liquid)
        assert.ok(view.demand > 0)
        assert.ok(view.freeZar > liquid - view.demand)
        seen = true
        return { replenish: [], reserve: {}, budgets: {}, vaultUse: 0 }
      },
    })
    assert.equal(seen, true)
  })

  it('keeps Policy B reserves inside cash on hand when operating float is scarce', () => {
    runEpisode({
      seed: 1000,
      startDate: '2026-12-13',
      cycles: 3,
      floatRegime: 'tight',
      choose: (view) => {
        const action = policyB(view)
        assert.ok((action.reserve.zar || 0) <= view.freeZar + 1e-9)
        return action
      },
    })
  })

  it('keeps every cycle balanced when float is topped up and reused the same day', () => {
    let toppedUp = 0
    const episode = runEpisode({
      seed: 11,
      startDate: '2026-12-01',
      cycles: 8,
      deliveryHours: 4,
      choose: (view) => ({
        replenish: view.bankingDay ? [{ from: 'zar-hold', to: 'zar', amount: 15 }] : [],
        reserve: {},
        budgets: {},
        vaultUse: 0,
      }),
      onCycle: (_view, action, result) => {
        if ((action.replenish || []).some((row) => row.amount > 0)) toppedUp += 1
        assert.equal(result.conserved, true)
      },
    })
    assert.ok(toppedUp > 0)
    assert.ok(episode.cycles.every((cycle) => cycle.conserved))
  })
})
