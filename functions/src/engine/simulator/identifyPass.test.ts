import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { estimatePaths, bankClockAggregate } from './withinBankLearn'
import { runWithinBankEpisode } from './withinBankEpisode'
import { expectedClocksAfterTake, matchedClockWorld } from './withinBankWorld'

describe('identification pass repairs', () => {
  it('keeps the archived seed 1000 path recovery-first outcome', () => {
    const archived = runWithinBankEpisode({
      seed: 1000,
      condition: 'strong-heterogeneity',
      mode: 'path',
      allocator: 'recovery-aware',
      explore: false,
    })
    assert.equal(archived.onTime, 170)
  })

  it('defines the bank aggregate before comparison and hides path identity', () => {
    const world = matchedClockWorld('opposing')
    const aggregate = bankClockAggregate(world.paths, 'bank-a')
    assert.equal(aggregate.customerHours, 11)
    assert.equal(aggregate.recoveryHours, 10)
    const estimates = estimatePaths({ mode: 'oracle-conditional-bank', paths: world.paths, observations: [], capacityEstimator: 'shared' })
    const clocks = estimates.map((row) => `${row.customerHours}:${row.recoveryHours}`)
    assert.equal(new Set(clocks).size, 1)
  })

  it('evaluates conditional clocks after the proposed take', () => {
    const world = matchedClockWorld('opposing')
    const remaining = Object.fromEntries(world.resources.map((resource) => [resource.id, resource.dailyCap]))
    const path = world.paths[0]!
    const bank = world.banks[0]!
    const before = expectedClocksAfterTake({ path, bank, remaining, take: 0, contracted: false })
    const after = expectedClocksAfterTake({ path, bank, remaining, take: 20, contracted: false })
    assert.ok(after.congestion > before.congestion)
    assert.ok(after.customer > before.customer)
    assert.ok(after.recovery > before.recovery)
  })

  it('repeats a conditional-oracle episode when the tie seed is fixed', () => {
    const input = {
      seed: 1000,
      condition: 'strong-heterogeneity' as const,
      mode: 'oracle-conditional-path' as const,
      allocator: 'recovery-aware' as const,
      explore: false,
      spec: 'manuscript-v2-ledger' as const,
      tieBreak: 'decision-random' as const,
      tieSeed: 18000,
      capacityEstimator: 'shared' as const,
      clockSchedule: 'opposing' as const,
    }
    const first = runWithinBankEpisode(input)
    const second = runWithinBankEpisode(input)
    assert.equal(first.onTime, second.onTime)
    assert.deepEqual(first.pathFunded, second.pathFunded)
  })

  it('still refuses evaluation seeds', () => {
    assert.throws(
      () =>
        runWithinBankEpisode({
          seed: 7000,
          condition: 'strong-heterogeneity',
          mode: 'oracle-conditional-path',
        }),
      /evaluation seeds stay closed/
    )
  })
})
