import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CALIBRATION_NOTES,
  DEFAULT_GUESSES,
  fixedPolicy,
  isBankingDay,
  runEpisode,
} from './corridorSim'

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
})
