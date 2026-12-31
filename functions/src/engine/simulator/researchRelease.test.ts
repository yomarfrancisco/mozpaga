import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { allocateObligation, type RouterPath } from '../allocation/correlatedRouter'
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../belief/capacityBelief'
import { aggregateRatioInterval, bootstrapInterval } from './researchStats'
import { runWithinBankEpisode } from './withinBankEpisode'

describe('research release boundaries', () => {
  it('keeps evaluation seeds closed', () => {
    assert.throws(() => runWithinBankEpisode({ seed: 7000, condition: 'homogeneous', mode: 'path' }))
  })

  it('keeps the historical recovery timing predicate non-binding for accepted invoices', () => {
    const episode = runWithinBankEpisode({
      seed: 1000,
      condition: 'homogeneous',
      mode: 'path',
      admission: 'commitment-safe',
      allocator: 'recovery-aware',
      trace: true,
    })
    assert.equal(episode.recoveryPredicateFalse, 0)
  })

  it('keeps the default allocator on last-path remainder', () => {
    const specs: PathSpec[] = [
      { id: 'p0', groupId: 'bank-a', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
      { id: 'p1', groupId: 'rail', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
    ]
    const paths: RouterPath[] = specs.map((spec) => ({
      id: spec.id,
      accountId: 'zar',
      currency: 'ZAR',
      capGroup: spec.id,
      fee: 0,
    }))
    const belief = filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(7), particleCount: 40 })
    const omitted = allocateObligation({
      obligation: 22,
      paths,
      freeByAccount: { zar: 22 },
      caps: { p0: 20, p1: 20 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.3,
    })
    const explicit = allocateObligation({
      obligation: 22,
      paths,
      freeByAccount: { zar: 22 },
      caps: { p0: 20, p1: 20 },
      belief,
      pathSpecs: specs,
      grid: 5,
      residualMode: 'last',
      rng: () => 0.3,
    })
    assert.deepEqual(omitted.amounts, explicit.amounts)
  })

  it('keeps the live desk caller from selecting an experimental residual mode', () => {
    const source = readFileSync(new URL('../../tx/adminConversionRouting.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('residualMode'), false)
  })

  it('keeps the live engine from accepting an experimental residual mode', () => {
    const source = readFileSync(new URL('../liveEngine.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('residualMode'), false)
  })

  it('bootstraps aggregate reliability from complete episodes rather than mean episode ratios', () => {
    const rows = [
      { numerator: 9, denominator: 10, ratio: 0.9 },
      { numerator: 100, denominator: 100, ratio: 1 },
    ]
    const aggregate = aggregateRatioInterval(
      rows.map((row) => ({ numerator: row.numerator, denominator: row.denominator })),
      200,
      17
    )
    const meanEpisode = bootstrapInterval(
      rows.map((row) => row.ratio),
      200,
      17
    )
    assert.equal(Number(aggregate.mean.toFixed(6)), Number((109 / 110).toFixed(6)))
    assert.notEqual(Number(aggregate.mean.toFixed(6)), Number(meanEpisode.mean.toFixed(6)))
    assert.equal(aggregate.zeroFailureSample, false)
  })
})
