import assert from 'node:assert/strict'
import test from 'node:test'
import { estimatePaths } from './withinBankLearn'
import { runWithinBankEpisode } from './withinBankEpisode'
import { conservativeReliableDayBound, exactReliableDay, relaxedUpperBound } from './withinBankFeasibility'
import {
  dayRemaining,
  executableAmount,
  solveExactDay,
  worldFor,
} from './withinBankWorld'

test('two paths cannot spend more than the shared bank pool', () => {
  const world = worldFor('homogeneous')
  const remaining = dayRemaining({ world, cycle: 0, contractedBanks: new Set() })
  const a1 = world.paths.find((path) => path.id === 'a1')!
  const a2 = world.paths.find((path) => path.id === 'a2')!
  assert.equal(remaining['bank:bank-a'], 80)
  assert.equal(executableAmount(a1, remaining, 100), 50)
  remaining['bank:bank-a'] -= 50
  remaining['path:a1'] -= 50
  remaining['origin:a-orig-1'] -= 50
  remaining['recvBank:za-1'] -= 50
  remaining['recvAcct:za-acct-shared'] -= 50
  remaining['rail:eft'] -= 50
  assert.equal(executableAmount(a2, remaining, 100), 30)
  assert.ok(executableAmount(a1, remaining, 100) + executableAmount(a2, remaining, 100) <= 30 + 1e-9)
})

test('bank executable liquidity can exceed the largest individual path cap', () => {
  const world = worldFor('homogeneous')
  const remaining = dayRemaining({ world, cycle: 0, contractedBanks: new Set() })
  const maxPath = Math.max(...world.paths.filter((path) => path.bankId === 'bank-a').map((path) => path.accessNominal))
  assert.ok(remaining['bank:bank-a'] > maxPath)
})

test('exact two-invoice day reuses recovered capital and respects the bank pool', () => {
  const solved = solveExactDay({
    invoices: [
      { id: 'i1', amount: 6, arriveAt: 0, deadlineAt: 18 },
      { id: 'i2', amount: 6, arriveAt: 5, deadlineAt: 23 },
    ],
    paths: [
      { id: 'a1', bankId: 'bank-a', access: 8, customerHours: 6, recoveryHours: 4 },
      { id: 'a2', bankId: 'bank-a', access: 8, customerHours: 7, recoveryHours: 5 },
    ],
    bankPool: { 'bank-a': 12 },
    openingLiquid: 6,
  })
  assert.equal(solved.onTime, 12)
  const blocked = solveExactDay({
    invoices: [
      { id: 'i1', amount: 6, arriveAt: 0, deadlineAt: 18 },
      { id: 'i2', amount: 6, arriveAt: 5, deadlineAt: 23 },
    ],
    paths: [
      { id: 'a1', bankId: 'bank-a', access: 8, customerHours: 6, recoveryHours: 4 },
      { id: 'a2', bankId: 'bank-a', access: 8, customerHours: 7, recoveryHours: 5 },
    ],
    bankPool: { 'bank-a': 6 },
    openingLiquid: 12,
  })
  assert.equal(blocked.onTime, 6)
})

test('path learning keeps direct and borrowed evidence distinct', () => {
  const world = worldFor('strong-heterogeneity')
  const hierarchical = estimatePaths({
    mode: 'hierarchical',
    paths: world.paths,
    observations: [
      { pathId: 'a1', bankId: 'bank-a', amount: 8, declined: false, customerHours: 6, recoveryHours: 14 },
      { pathId: 'a2', bankId: 'bank-a', amount: 8, declined: false, customerHours: 16, recoveryHours: 6 },
    ],
  })
  const cold = hierarchical.find((row) => row.pathId === 'b1')!
  const seen = hierarchical.find((row) => row.pathId === 'a1')!
  assert.equal(seen.directCount, 1)
  assert.equal(seen.borrowedFrom, 'path')
  assert.equal(cold.directCount, 0)
  assert.equal(cold.borrowedFrom, 'prior')
  const bank = estimatePaths({
    mode: 'bank',
    paths: world.paths,
    observations: [
      { pathId: 'a1', bankId: 'bank-a', amount: 8, declined: false, customerHours: 6, recoveryHours: 14 },
      { pathId: 'a2', bankId: 'bank-a', amount: 8, declined: false, customerHours: 16, recoveryHours: 6 },
    ],
  })
  assert.equal(bank.find((row) => row.pathId === 'a1')!.customerHours, bank.find((row) => row.pathId === 'a2')!.customerHours)
})

test('shared receiving account cannot be spent twice', () => {
  const world = worldFor('homogeneous')
  const remaining = dayRemaining({ world, cycle: 0, contractedBanks: new Set() })
  const a1 = world.paths.find((path) => path.id === 'a1')!
  const b1 = world.paths.find((path) => path.id === 'b1')!
  remaining['recvAcct:za-acct-shared'] = 20
  assert.equal(executableAmount(a1, remaining, 100), 20)
  remaining['recvAcct:za-acct-shared'] -= 20
  remaining['path:a1'] -= 20
  remaining['bank:bank-a'] -= 20
  remaining['origin:a-orig-1'] -= 20
  remaining['recvBank:za-1'] -= 20
  remaining['rail:eft'] -= 20
  assert.equal(executableAmount(b1, remaining, 100), 0)
})

test('path diversity keeps the same bank pools as strong heterogeneity', () => {
  const strong = worldFor('strong-heterogeneity')
  const diverse = worldFor('path-diversity-3')
  assert.deepEqual(
    diverse.banks.map((bank) => bank.poolNominal),
    strong.banks.map((bank) => bank.poolNominal)
  )
  assert.equal(diverse.paths.find((path) => path.id === 'a1')!.customerHours, strong.paths.find((path) => path.id === 'a1')!.customerHours)
  assert.ok(diverse.paths.length > strong.paths.length)
})

test('path clone copies an existing path, while path diversity adds a distinct clock', () => {
  const strong = worldFor('strong-heterogeneity')
  const clone = worldFor('path-clone-3')
  const diverse = worldFor('path-diversity-3')
  const banks = worldFor('bank-diversity-3')
  assert.deepEqual(
    clone.banks.map((bank) => bank.poolNominal),
    strong.banks.map((bank) => bank.poolNominal)
  )
  assert.equal(clone.paths.find((path) => path.id === 'a3')!.customerHours, strong.paths.find((path) => path.id === 'a1')!.customerHours)
  assert.equal(clone.paths.find((path) => path.id === 'a3')!.recoveryHours, strong.paths.find((path) => path.id === 'a1')!.recoveryHours)
  assert.equal(diverse.paths.find((path) => path.id === 'a3')!.customerHours, 9)
  assert.equal(diverse.paths.find((path) => path.id === 'a3')!.recoveryHours, 9)
  assert.equal(banks.banks.length, strong.banks.length + 1)
})

test('learned policies do not need hidden remaining to run', () => {
  const row = runWithinBankEpisode({ seed: 1000, condition: 'weak-heterogeneity', mode: 'path', admission: 'accept-all' })
  assert.equal(row.reconOk, true)
  assert.ok(row.accepted > 0)
})

test('adaptive hierarchical borrowing stays between path and bank when siblings differ', () => {
  const world = worldFor('strong-heterogeneity')
  const observations = [
    { pathId: 'a1', bankId: 'bank-a', amount: 8, declined: false, customerHours: 6, recoveryHours: 14 },
    { pathId: 'a1', bankId: 'bank-a', amount: 8, declined: false, customerHours: 6.2, recoveryHours: 13.8 },
    { pathId: 'a2', bankId: 'bank-a', amount: 8, declined: false, customerHours: 16, recoveryHours: 6 },
    { pathId: 'a2', bankId: 'bank-a', amount: 8, declined: false, customerHours: 15.8, recoveryHours: 6.2 },
  ]
  const adaptive = estimatePaths({ mode: 'hierarchical-adaptive', paths: world.paths, observations })
  const path = estimatePaths({ mode: 'path', paths: world.paths, observations })
  const bank = estimatePaths({ mode: 'bank', paths: world.paths, observations })
  const a1 = adaptive.find((row) => row.pathId === 'a1')!
  assert.ok(a1.customerHours > path.find((row) => row.pathId === 'a1')!.customerHours - 1e-9)
  assert.ok(a1.customerHours < bank.find((row) => row.pathId === 'a1')!.customerHours + 1e-9)
  assert.equal(a1.directCount, 2)
  assert.ok(a1.borrowedCount > 0)
})

test('evaluation seeds stay closed and homogeneous policies stay close', () => {
  assert.throws(() => runWithinBankEpisode({ seed: 7000, condition: 'homogeneous', mode: 'path' }))
  const bank = runWithinBankEpisode({ seed: 1000, condition: 'homogeneous', mode: 'bank', admission: 'accept-all' })
  const path = runWithinBankEpisode({ seed: 1000, condition: 'homogeneous', mode: 'path', admission: 'accept-all' })
  assert.equal(bank.reconOk, true)
  assert.equal(path.reconOk, true)
  assert.equal(bank.accepted, path.accepted)
  assert.ok(Math.abs(bank.onTime - path.onTime) < 40)
})

test('reliable exact day refuses an invoice that cannot finish inside 18h', () => {
  const solved = exactReliableDay({
    invoices: [
      { id: 'i1', amount: 6, arriveAt: 0 },
      { id: 'i2', amount: 6, arriveAt: 4 },
    ],
    paths: [{ id: 'slow', bankId: 'bank-a', access: 12, customerHours: 20, recoveryHours: 6 }],
    bankPool: { 'bank-a': 12 },
    openingLiquid: 12,
  })
  assert.equal(solved.accepted, 0)
})

test('feasibility lower bound cannot exceed the relaxed upper bound', () => {
  const row = relaxedUpperBound(1000, 'strong-heterogeneity', 30)
  assert.ok(row.feasibleLower <= row.relaxedUpper + 1e-6)
  assert.ok(row.presented > 0)
})

test('conservative exact day bound stays below presented demand on strong heterogeneity', () => {
  const row = conservativeReliableDayBound(1000, 'strong-heterogeneity', 30)
  assert.ok(row.conservativeExact <= row.presented + 1e-6)
  assert.ok(row.conservativeExact > 0)
})

test('deferral does not start the customer clock before acceptance', () => {
  const row = runWithinBankEpisode({
    seed: 1000,
    condition: 'strong-heterogeneity',
    mode: 'path',
    admission: 'reliable-safe',
    allocator: 'customer-first',
    explore: false,
    patienceHours: 6,
  })
  assert.equal(row.reconOk, true)
  assert.ok(row.accepted + row.refused + row.deferred <= row.presented + 1e-6)
})

test('commitment-safe admission rejects on capital, not customer clocks', () => {
  const row = runWithinBankEpisode({
    seed: 1000,
    condition: 'strong-heterogeneity',
    mode: 'path',
    admission: 'commitment-safe',
    allocator: 'recovery-aware',
    explore: true,
  })
  assert.ok(row.admissionChecks > 0)
  assert.equal(row.rejectClock, 0)
  assert.equal(row.rejectCapacity, 0)
  assert.ok(row.rejectCapital > 0)
})

test('joint-book admission uses estimates, not hidden recovery events', () => {
  const row = runWithinBankEpisode({
    seed: 1000,
    condition: 'strong-heterogeneity',
    mode: 'path',
    admission: 'joint-book',
    allocator: 'customer-first',
    explore: false,
    clockMarginHours: 2,
    exposureCap: 80,
  })
  assert.equal(row.reconOk, true)
  assert.ok(row.accepted > 0)
  assert.ok(row.accepted + 1e-9 < row.presented)
})

test('historical recovery timing predicate never fails for already accepted invoices', () => {
  const row = runWithinBankEpisode({
    seed: 1000,
    condition: 'strong-heterogeneity',
    mode: 'path',
    admission: 'commitment-safe',
    allocator: 'recovery-aware',
    explore: true,
  })
  assert.ok(row.recoveryPredicateChecks > 0)
  assert.equal(row.recoveryPredicateFalse, 0)
  assert.equal(row.recoveredCountedAgain, 0)
})

test('a reserve of 10 does not bind while accepted demand is open', () => {
  const open = runWithinBankEpisode({
    seed: 1000,
    condition: 'homogeneous',
    mode: 'path',
    admission: 'commitment-safe',
    allocator: 'recovery-aware',
    explore: true,
    reserveZar: 0,
  })
  const reserved = runWithinBankEpisode({
    seed: 1000,
    condition: 'homogeneous',
    mode: 'path',
    admission: 'commitment-safe',
    allocator: 'recovery-aware',
    explore: true,
    reserveZar: 10,
  })
  assert.equal(reserved.accepted, open.accepted)
  assert.equal(reserved.onTime, open.onTime)
})
