import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { capitalForTarget, solveExact, twoWindowFormula } from './many-window'

describe('many-window exact solver', () => {
  it('reproduces the two-window Proposition 2 formula at the Table 1 point', () => {
    const formula = twoWindowFormula(4, 4, 8, 0.5)
    const solved = solveExact({
      windows: 2,
      demand: [4, 4],
      capital: 4,
      bankCap: 8,
      exposureCap: 8,
      recovery: { q1: 0.5, q2: 0 },
      exposureReleasesOnPayment: false,
    })
    assert.equal(formula, 6)
    assert.equal(solved.value, 6)
    assert.equal(twoWindowFormula(4, 4, 8, 1), 8)
  })

  it('matches the published capital-equivalent example', () => {
    const bank = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => twoWindowFormula(4, k, 8, 0.5))
    assert.equal(bank[4], 6)
    assert.equal(bank[7], 7.9375)
    assert.equal(capitalForTarget(bank, 8), 8)
    assert.equal(capitalForTarget(bank, 7.9375), 7)
  })

  it('lets idle capital carry forward when the current window has no demand', () => {
    const solved = solveExact({
      windows: 2,
      demand: [0, 3],
      capital: 2,
      bankCap: 10,
      exposureCap: 10,
      recovery: { q1: 1, q2: 0 },
      exposureReleasesOnPayment: false,
    })
    assert.equal(solved.value, 2)
  })

  it('finds the non-unimodal premium path on demand (3,3,1,1)', () => {
    const prem = [1, 2, 3].map((capital) => {
      const bank = solveExact({
        windows: 4,
        demand: [3, 3, 1, 1],
        capital,
        bankCap: 1_000_000,
        exposureCap: 1_000_000,
        recovery: { q1: 0.5, q2: 0.5 },
        exposureReleasesOnPayment: false,
      })
      const path = solveExact({
        windows: 4,
        demand: [3, 3, 1, 1],
        capital,
        bankCap: 1_000_000,
        exposureCap: 1_000_000,
        recovery: { q1: 1, q2: 0 },
        exposureReleasesOnPayment: false,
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
