import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  alignedLaw,
  crossedLaw,
  expectedMinBinomialHalf,
  meanMax,
  singleUnitRate,
  twoWindowThroughput,
} from './two-clock-exact'

describe('two-clock exact checkpoint', () => {
  it('reproduces the single-unit dependence rates', () => {
    assert.equal(meanMax(alignedLaw), 1.5)
    assert.equal(meanMax(crossedLaw), 2)
    assert.equal(singleUnitRate(alignedLaw), 2 / 3)
    assert.equal(singleUnitRate(crossedLaw), 0.5)
    assert.ok(Math.abs((singleUnitRate(alignedLaw) - singleUnitRate(crossedLaw)) / singleUnitRate(crossedLaw) - 1 / 3) < 1e-12)
  })

  it('matches the two-window mismatch identity and closed form', () => {
    const crossed = twoWindowThroughput(8, 8, 8, { name: 'crossed', atoms: crossedLaw, shock: 'independent' })
    const identity =
      0.5 * (crossed.expectedCustomerReleases + crossed.expectedCapitalReleases - crossed.expectedMismatch)
    assert.ok(Math.abs(crossed.expectedWindow2 - identity) < 1e-12)
    assert.ok(Math.abs(crossed.expectedWindow2 - expectedMinBinomialHalf(8)) < 1e-12)
    const aligned = twoWindowThroughput(8, 8, 8, { name: 'aligned', atoms: alignedLaw, shock: 'independent' })
    assert.equal(aligned.expectedWindow2, 4)
  })

  it('keeps a first-order common-shock gap and a vanishing independent gap', () => {
    const crossedCommon = twoWindowThroughput(16, 16, 16, { name: 'crossed-common', atoms: crossedLaw, shock: 'common' })
    const alignedCommon = twoWindowThroughput(16, 16, 16, { name: 'aligned-common', atoms: alignedLaw, shock: 'common' })
    assert.equal(crossedCommon.expectedWindow2, 0)
    assert.equal(alignedCommon.expectedWindow2, 8)
    const small = twoWindowThroughput(4, 4, 4, { name: 'crossed', atoms: crossedLaw, shock: 'independent' })
    const large = twoWindowThroughput(64, 64, 64, { name: 'crossed', atoms: crossedLaw, shock: 'independent' })
    assert.ok(4 - small.expectedWindow2 > 0)
    assert.ok((32 - large.expectedWindow2) / 64 < (2 - small.expectedWindow2) / 4)
  })

  it('gives joint-clock information a strict rate advantage and a slack-capital zero', () => {
    const unknownHolding = 0.5 * meanMax(alignedLaw) + 0.5 * meanMax(crossedLaw)
    assert.ok(singleUnitRate(alignedLaw) > 1 / unknownHolding)
    const alignedSlack = twoWindowThroughput(6, 12, 6, { name: 'aligned', atoms: alignedLaw, shock: 'independent' })
    const crossedSlack = twoWindowThroughput(6, 12, 6, { name: 'crossed', atoms: crossedLaw, shock: 'independent' })
    assert.equal(alignedSlack.expectedTotal, crossedSlack.expectedTotal)
  })
})
