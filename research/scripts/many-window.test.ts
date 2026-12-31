import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { capitalForTarget, slidingWindowCapital, solveExact, twoWindowFormula } from './many-window'

describe('many-window exact solver', () => {
  it('reproduces the two-window Proposition 2 formula at the Table 1 point', () => {
    const formula = twoWindowFormula(4, 4, 8, 0.5)
    const solved = solveExact({
      windows: 2,
      demand: [4, 4],
      capital: 4,
      bankCap: 8,
      exposureCap: 8,
      exposureRule: 'cumulative',
      lags: [
        { lag: 1, p: 0.5 },
        { lag: 2, p: 0.5 },
      ],
    })
    assert.equal(formula, 6)
    assert.equal(solved.value, 6)
    assert.equal(twoWindowFormula(4, 4, 8, 1), 8)
  })

  it('records bank capital 8, path capital 4 and capital equivalent 4 for target 8', () => {
    const bank = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => twoWindowFormula(4, k, 8, 0.5))
    const path = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => twoWindowFormula(4, k, 8, 1))
    assert.equal(bank[4], 6)
    assert.equal(bank[7], 7.9375)
    assert.equal(capitalForTarget(bank, 8), 8)
    assert.equal(capitalForTarget(path, 8), 4)
    assert.equal((capitalForTarget(bank, 8) ?? 0) - (capitalForTarget(path, 8) ?? 0), 4)
  })

  it('releases recovery-linked exposure when capital returns', () => {
    const solved = solveExact({
      windows: 3,
      demand: [1, 1, 1],
      capital: 1,
      bankCap: 1_000_000,
      exposureCap: 1,
      exposureRule: 'recovery',
      lags: [{ lag: 2, p: 1 }],
    })
    assert.equal(solved.value, 2)
  })

  it('separates payment-linked, recovery-linked and cumulative exposure', () => {
    const base = {
      windows: 3,
      demand: [1, 1, 1],
      capital: 2,
      bankCap: 1_000_000,
      exposureCap: 1,
      lags: [{ lag: 2, p: 1 }],
    }
    const payment = solveExact({ ...base, exposureRule: 'payment' })
    const recovery = solveExact({ ...base, exposureRule: 'recovery' })
    const cumulative = solveExact({ ...base, exposureRule: 'cumulative' })
    assert.equal(payment.value, 3)
    assert.equal(recovery.value, 2)
    assert.equal(cumulative.value, 1)
  })

  it('matches the sliding-window capital formula on irregular demand', () => {
    const demand = [3, 3, 1, 1]
    assert.equal(slidingWindowCapital(demand, 1), 3)
    assert.equal(slidingWindowCapital(demand, 2), 6)
    const bank = solveExact({
      windows: 4,
      demand,
      capital: 6,
      bankCap: 1_000_000,
      exposureCap: 1_000_000,
      exposureRule: 'none',
      lags: [{ lag: 2, p: 1 }],
    })
    const short = solveExact({
      windows: 4,
      demand,
      capital: 5,
      bankCap: 1_000_000,
      exposureCap: 1_000_000,
      exposureRule: 'none',
      lags: [{ lag: 2, p: 1 }],
    })
    assert.equal(bank.value, 8)
    assert.ok(short.value < 8)
  })

  it('finds the non-unimodal premium path on demand (3,3,1,1)', () => {
    const prem = [1, 2, 3].map((capital) => {
      const bank = solveExact({
        windows: 4,
        demand: [3, 3, 1, 1],
        capital,
        bankCap: 1_000_000,
        exposureCap: 1_000_000,
        exposureRule: 'none',
        lags: [
          { lag: 1, p: 0.5 },
          { lag: 2, p: 0.5 },
        ],
      })
      const path = solveExact({
        windows: 4,
        demand: [3, 3, 1, 1],
        capital,
        bankCap: 1_000_000,
        exposureCap: 1_000_000,
        exposureRule: 'none',
        lags: [{ lag: 1, p: 1 }],
      })
      return path.value - bank.value
    })
    assert.ok(prem[1] < prem[0])
    assert.ok(prem[2] > prem[1])
  })

  it('treats an unattainable target as missing capital', () => {
    assert.equal(capitalForTarget([0, 1, 2], 3), null)
  })
})
