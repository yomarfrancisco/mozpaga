import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  aggregateCountInformation,
  clusteredMismatchCrossed,
  commonFormulaWindow2,
  commonInformedWindow2,
  commonUninformedWindow2,
  concordanceBayesError,
  concentrationPreferred,
  denominatorTable,
  hedgeGamma,
  independentWindow2,
  meanAbsRandomWalk,
  pairedInvoiceInformation,
  posteriorThreshold,
  rateCases,
  regimeFlipValuation,
} from './two-clock-learnability'

describe('two-clock learnability checkpoint', () => {
  it('corrects the rate arithmetic and separates the five information cases', () => {
    const rates = rateCases()
    assert.ok(Math.abs(rates.incrementalKnownVersusRenewed - 2 / 21) < 1e-15)
    assert.ok(Math.abs(rates.improvementOverRenewed - 1 / 6) < 1e-15)
    assert.ok(Math.abs(rates.persistentUnknownPathNoLearning - 7 / 12) < 1e-15)
    assert.ok(Math.abs(rates.hiddenRenewedEachDeployment - 4 / 7) < 1e-15)
    assert.ok(Math.abs(rates.persistentUniformSelectionNoLearning - 4 / 7) < 1e-15)
    assert.ok(Math.abs(rates.persistentRevealingLearningLongRun - 2 / 3) < 1e-15)
  })

  it('matches the overlapping common-shock formula and the 0.11n premium', () => {
    for (const n of [2, 3, 4, 8, 9]) {
      for (let x = 0; x <= n; x++) {
        assert.ok(Math.abs(commonInformedWindow2(x, n, 0.4, 0.1) - commonFormulaWindow2(x, n, 0.4, 0.1)) < 1e-12)
      }
      const informed = commonInformedWindow2(n, n, 0.4, 0.1)
      let uninformed = -Infinity
      for (let x = 0; x <= n; x++) uninformed = Math.max(uninformed, commonUninformedWindow2(x, n, 0.4, 0.1))
      const predicted = n % 2 === 0 ? 0.11 * n : 0.11 * n + 0.04
      assert.ok(Math.abs(informed - 0.4 * n) < 1e-12)
      assert.ok(Math.abs(informed - uninformed - predicted) < 1e-9)
    }
  })

  it('does not assume that the informed common-shock optimum always concentrates', () => {
    assert.equal(concentrationPreferred(0.4, 0.1), true)
    assert.equal(concentrationPreferred(0.3, 0.2), false)
    assert.ok(commonInformedWindow2(4, 8, 0.3, 0.2) > commonInformedWindow2(8, 8, 0.3, 0.2))
    assert.ok(Math.abs(commonUninformedWindow2(4, 8, 0.3, 0.2) - commonInformedWindow2(4, 8, 0.3, 0.2)) < 1e-12)
    assert.ok(posteriorThreshold(0.4, 0.1) > 0.63 && posteriorThreshold(0.4, 0.1) < 0.64)
    assert.ok(Math.abs(hedgeGamma(0.4, 0.1) - 0.08) < 1e-15)
  })

  it('recovers the aligned-crossed independent premium (1/4) E|S_n|', () => {
    for (const n of [2, 4, 6]) {
      const informed = independentWindow2(n, n, 0.5, 0)
      let uninformed = -Infinity
      for (let x = 0; x <= n; x++) {
        uninformed = Math.max(uninformed, 0.5 * independentWindow2(x, n, 0.5, 0) + 0.5 * independentWindow2(x, n, 0, 0.5))
      }
      assert.ok(Math.abs(informed - uninformed - 0.25 * meanAbsRandomWalk(n)) < 1e-8)
    }
  })

  it('records the crossed common-shock shortfall against aligned window-2 throughput as 100 percent', () => {
    const row = denominatorTable(4, 0, 8)
    assert.equal(row.absoluteThroughputDifference, 4)
    assert.equal(row.differenceOverOpeningCapital, 0.5)
    assert.equal(row.differenceOverInformedSecondWindow, 1)
    assert.equal(row.differenceOverUninformedSecondWindow, null)
  })

  it('treats 0.30n as the asymptotic one-clock valuation error', () => {
    const small = regimeFlipValuation(4)
    const larger = regimeFlipValuation(8)
    assert.ok(small.valuationErrorOverN > 0.3)
    assert.ok(larger.valuationErrorOverN < small.valuationErrorOverN)
    assert.ok(Math.abs(larger.valuationErrorOverN - 0.30010998081454077) < 1e-9)
  })

  it('shows that paired observations identify type faster than one window of aggregate counts', () => {
    const paired = pairedInvoiceInformation()
    assert.ok(Math.abs(paired.likelihoodRatioAligned - 4) < 1e-12)
    assert.ok(Math.abs(paired.likelihoodRatioCrossed - 0.25) < 1e-12)
    assert.ok(concordanceBayesError(8) < 0.04)
    assert.ok(aggregateCountInformation(8).bayesError > 0.3)
    assert.equal(paired.customerOnlyMutualInformation, 0)
  })

  it('matches the clustered crossed mismatch scaling identity', () => {
    assert.ok(Math.abs(clusteredMismatchCrossed(16, 1) - meanAbsRandomWalk(16)) < 1e-9)
    assert.equal(clusteredMismatchCrossed(16, 16), 16)
  })
})
