import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { estimatePaths } from './withinBankLearn'
import { runWithinBankEpisode } from './withinBankEpisode'
import { matchedClockWorld, worldFor } from './withinBankWorld'

describe('phase 1 identification repairs', () => {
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

  it('gives bank and path learners the same shared capacity estimates', () => {
    const world = worldFor('strong-heterogeneity')
    const observations = [
      { pathId: 'a1', bankId: 'bank-a', amount: 8, declined: false, customerHours: 6, recoveryHours: 14 },
      { pathId: 'a2', bankId: 'bank-a', amount: 10, declined: false, customerHours: 16, recoveryHours: 6 },
    ]
    const bank = estimatePaths({ mode: 'bank', paths: world.paths, observations, capacityEstimator: 'shared' })
    const path = estimatePaths({ mode: 'path', paths: world.paths, observations, capacityEstimator: 'shared' })
    for (const row of bank) {
      const other = path.find((item) => item.pathId === row.pathId)!
      assert.equal(row.access, other.access)
      assert.equal(row.bankPool, other.bankPool)
    }
    const legacyPath = estimatePaths({ mode: 'path', paths: world.paths, observations })
    assert.equal(legacyPath.find((row) => row.pathId === 'a1')!.bankPool, 60)
  })

  it('lets the path-mean oracle see declared path clocks and the bank-mean oracle see bank averages', () => {
    const world = matchedClockWorld('opposing')
    const pathOracle = estimatePaths({ mode: 'oracle-path-mean', paths: world.paths, observations: [] })
    const bankOracle = estimatePaths({ mode: 'oracle-bank-mean', paths: world.paths, observations: [] })
    const a1 = world.paths.find((row) => row.id === 'a1')!
    const bankA = world.paths.filter((row) => row.bankId === a1.bankId)
    assert.equal(pathOracle.find((row) => row.pathId === 'a1')!.customerHours, a1.customerHours)
    assert.equal(pathOracle.find((row) => row.pathId === 'a1')!.recoveryHours, a1.recoveryHours)
    const bankCustomer = bankA.reduce((sum, row) => sum + row.customerHours, 0) / bankA.length
    assert.equal(bankOracle.find((row) => row.pathId === 'a1')!.customerHours, bankCustomer)
  })

  it('repeats a decision-random episode when the tie seed is fixed', () => {
    const input = {
      seed: 1000,
      condition: 'strong-heterogeneity' as const,
      mode: 'path' as const,
      allocator: 'recovery-aware' as const,
      explore: false,
      spec: 'manuscript-v2-ledger' as const,
      tieBreak: 'decision-random' as const,
      tieSeed: 18000,
      capacityEstimator: 'shared' as const,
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
          mode: 'path',
        }),
      /evaluation seeds stay closed/
    )
  })
})
