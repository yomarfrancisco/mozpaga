/**
 * Feasibility references for small within-bank networks.
 * Upper bounds are relaxations. Feasible policies are lower bounds.
 * A greedy clairvoyant runner is not an upper bound.
 */

import { invoicesForDay, runWithinBankEpisode } from './withinBankEpisode'
import {
  CUSTOMER_DEADLINE_HOURS,
  WITHIN_BANK_CYCLES,
  WITHIN_BANK_START,
  applyCycleMutations,
  applyFavouritismSwitch,
  contractedBanksFor,
  dayRemaining,
  realisedClocks,
  worldFor,
  type WithinBankCondition,
} from './withinBankWorld'

export type FeasibilityReference = {
  seed: number
  condition: WithinBankCondition
  presented: number
  clockFeasible: number
  relaxedUpper: number
  feasibleLower: number
  oneReuseReference: number
}

function bankingCycles(): number[] {
  const cycles: number[] = []
  for (let cycle = 0; cycle < WITHIN_BANK_CYCLES; cycle++) {
    const date = new Date(Date.parse(WITHIN_BANK_START + 'T00:00:00.000Z') + cycle * 86400000)
    const weekday = date.getUTCDay()
    if (weekday !== 0 && weekday !== 6) cycles.push(cycle)
  }
  return cycles
}

export function relaxedUpperBound(seed: number, condition: WithinBankCondition, openingZar = 30): FeasibilityReference {
  let world = worldFor(condition)
  let presented = 0
  let clockFeasible = 0
  let relaxedUpper = 0
  let liquid = openingZar
  for (let cycle = 0; cycle < WITHIN_BANK_CYCLES; cycle++) {
    if (world.favouritismSwitchAt != null && cycle === world.favouritismSwitchAt) {
      world = { ...world, paths: applyFavouritismSwitch(world.paths) }
    }
    world = applyCycleMutations(world, cycle)
    if (!bankingCycles().includes(cycle)) continue
    const remaining = dayRemaining({ world, cycle, contractedBanks: contractedBanksFor(world, cycle) })
    const invoices = invoicesForDay(seed, cycle)
    const dayPresented = invoices.reduce((sum, invoice) => sum + invoice.amount, 0)
    presented += dayPresented
    const clocks = world.paths.map((path) => {
      const bank = world.banks.find((row) => row.id === path.bankId)!
      return realisedClocks({
        path,
        congestion: 0,
        seed,
        invoiceId: 'truth',
        stochastic: false,
      })
    })
    const fastestCustomer = Math.min(...clocks.map((row) => row.customer))
    const fastestRecovery = Math.max(1, Math.min(...clocks.map((row) => row.recovery)))
    const dayClockFeasible = fastestCustomer <= CUSTOMER_DEADLINE_HOURS + 1e-9 ? dayPresented : 0
    clockFeasible += dayClockFeasible
    const bank = world.banks.reduce((sum, row) => sum + (remaining[`bank:${row.id}`] ?? 0), 0)
    const paths = world.paths.reduce((sum, path) => sum + (remaining[`path:${path.id}`] ?? 0), 0)
    const receiving = world.resources
      .filter((row) => row.kind === 'receivingAccount')
      .reduce((sum, row) => sum + row.dailyCap, 0)
    const turns = 1 + Math.floor(18 / fastestRecovery)
    const capital = liquid * turns
    const dayUpper = Math.max(0, Math.min(dayClockFeasible, bank, paths, receiving, capital))
    relaxedUpper += dayUpper
    liquid = Math.max(openingZar, liquid)
  }
  const feasible = runWithinBankEpisode({
    seed,
    condition,
    mode: 'clairvoyant-current',
    admission: 'reliable-safe',
    allocator: 'customer-first',
    explore: false,
    openingZar,
    clockBufferHours: 0,
    patienceHours: 6,
  })
  return {
    seed,
    condition,
    presented,
    clockFeasible,
    relaxedUpper,
    feasibleLower: feasible.onTime,
    oneReuseReference: 0,
  }
}

export function conservativeReliableDayBound(seed: number, condition: WithinBankCondition, openingZar = 30): {
  presented: number
  conservativeExact: number
  congestedClockFeasible: number
} {
  let world = worldFor(condition)
  let presented = 0
  let conservativeExact = 0
  let congestedClockFeasible = 0
  for (let cycle = 0; cycle < WITHIN_BANK_CYCLES; cycle++) {
    if (world.favouritismSwitchAt != null && cycle === world.favouritismSwitchAt) {
      world = { ...world, paths: applyFavouritismSwitch(world.paths) }
    }
    world = applyCycleMutations(world, cycle)
    if (!bankingCycles().includes(cycle)) continue
    const remaining = dayRemaining({ world, cycle, contractedBanks: contractedBanksFor(world, cycle) })
    const invoices = invoicesForDay(seed, cycle)
    presented += invoices.reduce((sum, invoice) => sum + invoice.amount, 0)
    const paths = world.paths.map((path) => ({
      id: path.id,
      bankId: path.bankId,
      access: remaining[`path:${path.id}`] ?? path.accessNominal,
      customerHours: path.customerHours + path.queueCongested,
      recoveryHours: path.recoveryHours + path.queueCongested * 0.5,
    }))
    const fastest = Math.min(...paths.map((path) => path.customerHours))
    if (fastest <= CUSTOMER_DEADLINE_HOURS + 1e-9) {
      congestedClockFeasible += invoices.reduce((sum, invoice) => sum + invoice.amount, 0)
    }
    const solved = exactReliableDay({
      invoices: invoices.map((invoice) => ({ id: invoice.id, amount: invoice.amount, arriveAt: invoice.arriveAt % 24 })),
      paths,
      bankPool: Object.fromEntries(world.banks.map((bank) => [bank.id, remaining[`bank:${bank.id}`] ?? 0])),
      openingLiquid: openingZar,
    })
    conservativeExact += solved.accepted
  }
  return { presented, conservativeExact, congestedClockFeasible }
}

export function exactReliableDay(input: {
  invoices: Array<{ id: string; amount: number; arriveAt: number }>
  paths: Array<{ id: string; bankId: string; access: number; customerHours: number; recoveryHours: number }>
  bankPool: Record<string, number>
  openingLiquid: number
}): { accepted: number; onTime: number; assignment: Record<string, string | null> } {
  const invoices = [...input.invoices].sort((a, b) => a.arriveAt - b.arriveAt || (a.id < b.id ? -1 : 1))
  let best = { accepted: -1, onTime: -1, assignment: {} as Record<string, string | null> }

  const search = (
    index: number,
    liquid: number,
    bankLeft: Record<string, number>,
    pathLeft: Record<string, number>,
    recoveries: Array<{ at: number; amount: number }>,
    accepted: number,
    assignment: Record<string, string | null>
  ) => {
    if (index === invoices.length) {
      if (accepted > best.accepted + 1e-9) best = { accepted, onTime: accepted, assignment: { ...assignment } }
      return
    }
    const invoice = invoices[index]!
    let cash = liquid
    const due = recoveries.filter((row) => row.at <= invoice.arriveAt + 1e-9)
    for (const row of due) cash += row.amount
    const later = recoveries.filter((row) => row.at > invoice.arriveAt + 1e-9)

    assignment[invoice.id] = null
    search(index + 1, cash, bankLeft, pathLeft, later, accepted, assignment)

    for (const path of input.paths) {
      if (invoice.arriveAt + path.customerHours > invoice.arriveAt + CUSTOMER_DEADLINE_HOURS + 1e-9) continue
      const take = Math.min(invoice.amount, cash, bankLeft[path.bankId] ?? 0, pathLeft[path.id] ?? 0)
      if (take + 1e-9 < invoice.amount) continue
      assignment[invoice.id] = path.id
      search(
        index + 1,
        cash - take,
        { ...bankLeft, [path.bankId]: (bankLeft[path.bankId] ?? 0) - take },
        { ...pathLeft, [path.id]: (pathLeft[path.id] ?? 0) - take },
        [...later, { at: invoice.arriveAt + path.recoveryHours, amount: take }],
        accepted + take,
        assignment
      )
    }
  }

  search(
    0,
    input.openingLiquid,
    { ...input.bankPool },
    Object.fromEntries(input.paths.map((path) => [path.id, path.access])),
    [],
    0,
    {}
  )
  return best.accepted < 0 ? { accepted: 0, onTime: 0, assignment: {} } : best
}
