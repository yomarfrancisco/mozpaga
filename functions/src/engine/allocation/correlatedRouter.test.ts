import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../belief/capacityBelief'
import {
  allocateObligation,
  concentrateOnBestPath,
  shadowCompare,
  smallestResidual,
  type RouterPath,
} from './correlatedRouter'
import type { LedgerBooks } from '../control/ledgers'

const pathSpecs: PathSpec[] = [
  { id: 'a', groupId: 'bank-a', mu: Math.log(200), rho: 0.8, sigma: 0.05, zeta: [0, -0.12, -0.3] },
  { id: 'b', groupId: 'bank-b', mu: Math.log(160), rho: 0.8, sigma: 0.05, zeta: [0, -0.12, -0.3] },
  { id: 'c', groupId: 'bank-b', mu: Math.log(90), rho: 0.8, sigma: 0.05, zeta: [0, -0.08, -0.25] },
  { id: 'd', groupId: 'rail', mu: Math.log(70), rho: 0.8, sigma: 0.05, zeta: [0, -0.02, -0.05] },
]

const paths: RouterPath[] = [
  { id: 'a', accountId: 'desk', currency: 'USD', capGroup: null, fee: 0 },
  { id: 'b', accountId: 'desk', currency: 'USD', capGroup: 'bank-b', fee: 0 },
  { id: 'c', accountId: 'desk', currency: 'USD', capGroup: 'bank-b', fee: 0 },
  { id: 'd', accountId: 'desk', currency: 'USD', capGroup: null, fee: 0 },
]

function beliefAfterSqueeze() {
  const observations = []
  for (let cycle = 0; cycle < 6; cycle++) {
    for (const path of pathSpecs) {
      const tight = path.id === 'd' ? 68 : path.id === 'a' ? 42 : 38
      observations.push({
        kind: 'authorised' as const,
        pathId: path.id,
        amount: tight * 0.9,
        executionCycle: cycle,
        arrivedCycle: cycle,
      })
      observations.push({
        kind: 'declined' as const,
        pathId: path.id,
        amount: tight * 1.15,
        cause: 'liquidity' as const,
        executionCycle: cycle,
        arrivedCycle: cycle,
      })
    }
  }
  return filterCapacityBelief(pathSpecs, observations, 5, { ...defaultBeliefConfig(11), particleCount: 400 })
}

describe('correlated router', () => {
  it('leaves the smallest residual when free float cannot fund the obligation', () => {
    const residual = smallestResidual(100, paths, { desk: 40 }, { 'bank-b': 60 })
    assert.equal(residual, 60)
  })

  it('counts a shared bank cap once', () => {
    const residual = smallestResidual(100, paths, { desk: 100 }, { 'bank-b': 60 })
    assert.equal(residual, 0)
    const tight = smallestResidual(100, paths, { desk: 100 }, { 'bank-b': 10 })
    assert.equal(tight, 0)
    const onlyBankB: RouterPath[] = paths.filter((path) => path.capGroup === 'bank-b')
    assert.equal(smallestResidual(100, onlyBankB, { desk: 100 }, { 'bank-b': 10 }), 90)
  })

  it('does not count the same issuer liquidity twice across overlapping caps', () => {
    const overlapping: RouterPath[] = [
      { id: 'a', accountId: 'desk', currency: 'USD', capGroup: 'bank-a', capGroups: ['issuer:fnb'], fee: 0 },
      { id: 'b', accountId: 'desk', currency: 'USD', capGroup: 'bank-b', capGroups: ['issuer:fnb'], fee: 0 },
      { id: 'c', accountId: 'desk', currency: 'USD', capGroup: null, capGroups: ['issuer:bci'], fee: 0 },
    ]
    assert.equal(
      smallestResidual(100, overlapping, { desk: 100 }, { 'bank-a': 80, 'bank-b': 80, 'issuer:fnb': 30, 'issuer:bci': 80 }),
      0
    )
    const onlyShared: RouterPath[] = overlapping.filter((path) => path.capGroups?.includes('issuer:fnb'))
    assert.equal(
      smallestResidual(100, onlyShared, { desk: 100 }, { 'bank-a': 80, 'bank-b': 80, 'issuer:fnb': 30 }),
      70
    )
  })

  it('does not allocate owed money', () => {
    const books: LedgerBooks = {
      assets: [{ id: 'cash', accountId: 'desk', currency: 'USD', amount: 100, stage: 'liquid' }],
      obligations: [{
        id: 'owed',
        accountId: 'desk',
        currency: 'USD',
        amount: 70,
        dueAtMs: Date.parse('2026-12-26T16:00:00.000Z'),
        kind: 'operator_prefund',
      }],
      restrictions: [],
    }
    const belief = beliefAfterSqueeze()
    const compared = shadowCompare({
      books,
      currency: 'USD',
      obligation: 100,
      paths,
      caps: { 'bank-b': 60 },
      belief,
      pathSpecs,
      grid: 10,
      current: [{ pathId: 'a', amount: 100 }],
    })
    assert.equal(compared.proposed.placed, 30)
    assert.equal(compared.proposed.residual, 70)
    assert.ok(compared.proposed.amounts.every((row) => row.amount <= 30))
  })

  it('spreads a squeeze differently from filling the strongest path first', () => {
    const belief = beliefAfterSqueeze()
    const free = { desk: 100 }
    const caps = { 'bank-b': 60 }
    const proposed = allocateObligation({
      obligation: 100,
      paths,
      freeByAccount: free,
      caps,
      belief,
      pathSpecs,
      grid: 10,
      rng: () => 0.2,
    })
    const current = concentrateOnBestPath({
      obligation: 100,
      paths,
      freeByAccount: free,
      caps,
      belief,
      pathSpecs,
    })
    const proposedUsed = proposed.amounts.filter((row) => row.amount > 0).length
    const currentUsed = current.filter((row) => row.amount > 0).length
    assert.ok(proposed.residual === 0)
    assert.ok(proposed.optimalityGap >= 0)
    assert.ok(proposed.probe)
    assert.ok(proposedUsed >= 1)
    assert.notDeepEqual(
      proposed.amounts.map((row) => `${row.pathId}:${row.amount}`).sort(),
      current.map((row) => `${row.pathId}:${row.amount}`).sort()
    )
    assert.ok(currentUsed >= 1)
  })

  it('lets a non-grid obligation sit on the first path only after the experimental symmetric correction', () => {
    const belief = beliefAfterSqueeze()
    const last = allocateObligation({
      obligation: 22,
      paths,
      freeByAccount: { desk: 22 },
      caps: { 'bank-b': 60 },
      belief,
      pathSpecs,
      grid: 5,
      rng: () => 0.2,
    })
    const symmetric = allocateObligation({
      obligation: 22,
      paths,
      freeByAccount: { desk: 22 },
      caps: { 'bank-b': 60 },
      belief,
      pathSpecs,
      grid: 5,
      rng: () => 0.2,
      residualMode: 'symmetric',
    })
    assert.equal(last.amounts.length, 1)
    assert.equal(last.amounts[0]?.amount, 22)
    assert.equal(symmetric.amounts.reduce((sum, row) => sum + row.amount, 0), 22)
    assert.ok(symmetric.deliveryProbability + 1e-12 >= last.deliveryProbability)
    const reversedSymmetric = allocateObligation({
      obligation: 22,
      paths: [...paths].reverse(),
      freeByAccount: { desk: 22 },
      caps: { 'bank-b': 60 },
      belief,
      pathSpecs,
      grid: 5,
      rng: () => 0.2,
      residualMode: 'symmetric',
    })
    assert.deepEqual(
      symmetric.amounts.map((row) => `${row.pathId}:${row.amount}`).sort(),
      reversedSymmetric.amounts.map((row) => `${row.pathId}:${row.amount}`).sort()
    )
  })

  it('keeps a single feasible non-grid path available after the experimental symmetric correction', () => {
    const belief = beliefAfterSqueeze()
    const last = allocateObligation({
      obligation: 22,
      paths: paths.map((path) => (path.id === 'd' ? { ...path, capGroup: 'rail' } : path)),
      freeByAccount: { desk: 22 },
      caps: { 'bank-b': 0, rail: 0 },
      belief,
      pathSpecs,
      grid: 5,
      rng: () => 0.2,
    })
    const symmetric = allocateObligation({
      obligation: 22,
      paths: paths.map((path) => (path.id === 'd' ? { ...path, capGroup: 'rail' } : path)),
      freeByAccount: { desk: 22 },
      caps: { 'bank-b': 0, rail: 0 },
      belief,
      pathSpecs,
      grid: 5,
      rng: () => 0.2,
      residualMode: 'symmetric',
    })
    assert.equal(symmetric.amounts.length, 1)
    assert.equal(symmetric.amounts[0]?.pathId, 'a')
    assert.equal(symmetric.amounts[0]?.amount, 22)
    assert.ok(symmetric.residual <= last.residual + 1e-9)
  })

  it('finds a dual non-grid remainder by enumeration rather than fallback', () => {
    const belief = beliefAfterSqueeze()
    const capped: RouterPath[] = [
      { id: 'a', accountId: 'desk', currency: 'USD', capGroup: 'a', fee: 0 },
      { id: 'd', accountId: 'desk', currency: 'USD', capGroup: 'd', fee: 0 },
    ]
    const specs = pathSpecs.filter((path) => path.id === 'a' || path.id === 'd')
    const last = allocateObligation({
      obligation: 22,
      paths: capped,
      freeByAccount: { desk: 22 },
      caps: { a: 11, d: 11 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
    })
    const split = allocateObligation({
      obligation: 22,
      paths: capped,
      freeByAccount: { desk: 22 },
      caps: { a: 11, d: 11 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
      residualMode: 'split',
    })
    assert.equal(last.allocationSource, 'fallback')
    assert.equal(split.allocationSource, 'enumeration')
    assert.deepEqual(
      split.amounts.map((row) => `${row.pathId}:${row.amount}`).sort(),
      ['a:11', 'd:11']
    )
    const reversed = allocateObligation({
      obligation: 22,
      paths: [...capped].reverse(),
      freeByAccount: { desk: 22 },
      caps: { a: 11, d: 11 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
      residualMode: 'split',
    })
    assert.deepEqual(
      split.amounts.map((row) => `${row.pathId}:${row.amount}`).sort(),
      reversed.amounts.map((row) => `${row.pathId}:${row.amount}`).sort()
    )
    assert.equal(last.certificateAvailable, false)
    assert.equal(last.certificateScope, 'fallback-only')
    assert.equal(split.certificateScope, 'enumerated-split')
    assert.equal(split.certificateAvailable, true)
    assert.ok(split.fullFeasibleUpperGap + 1e-12 >= split.optimalityGap)
  })

  it('keeps a superior dual-cap split that last-path and symmetric remainder miss', () => {
    const belief = beliefAfterSqueeze()
    const capped: RouterPath[] = [
      { id: 'a', accountId: 'desk', currency: 'USD', capGroup: 'a', fee: 0 },
      { id: 'd', accountId: 'desk', currency: 'USD', capGroup: 'd', fee: 0 },
    ]
    const specs = pathSpecs.filter((path) => path.id === 'a' || path.id === 'd')
    const last = allocateObligation({
      obligation: 22,
      paths: capped,
      freeByAccount: { desk: 22 },
      caps: { a: 11, d: 20 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
    })
    const symmetric = allocateObligation({
      obligation: 22,
      paths: capped,
      freeByAccount: { desk: 22 },
      caps: { a: 11, d: 20 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
      residualMode: 'symmetric',
    })
    const split = allocateObligation({
      obligation: 22,
      paths: capped,
      freeByAccount: { desk: 22 },
      caps: { a: 11, d: 20 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
      residualMode: 'split',
    })
    assert.equal(last.allocationSource, 'enumeration')
    assert.equal(symmetric.allocationSource, 'enumeration')
    assert.ok(split.deliveryProbability + 1e-12 >= last.deliveryProbability)
    assert.ok(split.deliveryProbability + 1e-12 >= symmetric.deliveryProbability)
    assert.equal(split.amounts.reduce((sum, row) => sum + row.amount, 0), 22)
  })
})
