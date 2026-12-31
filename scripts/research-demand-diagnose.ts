/**
 * Diagnose the previous continuous-demand environment without changing it.
 *
 *   pnpm exec tsx scripts/research-demand-diagnose.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type CapacityObservation, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'
import { defaultAccounts, type SimPath } from '../functions/src/engine/simulator/corridorSim'
import { policyBayesianUnrestricted } from '../functions/src/engine/control/policies'

const START = '2026-12-13'
const CYCLES = 8
const DEADLINE = 18

type Invoice = {
  id: string
  amount: number
  arriveHour: number
  deadlineHour: number
  accepted: boolean
  funded: number
  settled: number
  declinedCapacity: number
  breached: boolean
  pathId: string | null
  fundedHour: number | null
  customerHours: number | null
  recoveryHours: number | null
  pendingHour: number | null
  immediateBreach: boolean
  lostPending: boolean
}

function mulberry32(seed: number) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}
function mixSeed(seed: number, cycle: number, channel: number, extra = 0) {
  return (Math.imul(seed ^ (cycle + 1) * 0x9e3779b1, 0x85ebca6b) ^ Math.imul(channel + 1, 0xc2b2ae35) ^ extra) >>> 0
}
function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function conflictBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 16, typicalCustomerHours: 6, spreadHours: 1.5 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 3 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, typicalCustomerHours: 10, spreadHours: 2.5 },
  ]
}

function invoicesForDay(seed: number, cycle: number): Invoice[] {
  const rng = mulberry32(mixSeed(seed, cycle, 3))
  const count = 6 + Math.floor(rng() * 4)
  const invoices: Invoice[] = []
  for (let i = 0; i < count; i++) {
    const amount = 4 + Math.round(rng() * 8)
    const arriveHour = Math.floor(rng() * 8)
    const deadlineHour = Math.min(DEADLINE, arriveHour + 8 + Math.floor(rng() * 8))
    invoices.push({
      id: `c${cycle}-i${i}`,
      amount,
      arriveHour,
      deadlineHour,
      accepted: false,
      funded: 0,
      settled: 0,
      declinedCapacity: 0,
      breached: false,
      pathId: null,
      fundedHour: null,
      customerHours: null,
      recoveryHours: null,
      pendingHour: null,
      immediateBreach: false,
      lostPending: false,
    })
  }
  return invoices
}

type Mode = 'fixed' | 'queued' | 'arriving'

function diagnose(seed: number, mode: Mode, recoveryAware: boolean) {
  const paths = conflictBanks()
  const accounts = defaultAccounts('tight')
  let liquid = accounts.find((account) => account.id === 'zar')!.opening
  const observations: CapacityObservation[] = []
  const returns: Array<{ cycle: number; hour: number; amount: number }> = []
  const pending: Array<{ cycle: number; hour: number; invoiceId: string; amount: number }> = []
  const allInvoices: Invoice[] = []
  let presented = 0
  let accepted = 0
  let declinedCapacity = 0
  let onTime = 0
  let capitalHours = 0
  let acceptedInvoiceSum = 0
  let unacceptedInvoiceSum = 0
  const xi = paths.map((path) => path.mu)
  let regime = 0
  const traces: string[] = []

  for (let cycle = 0; cycle < CYCLES; cycle++) {
    const date = new Date(Date.parse(START + 'T00:00:00.000Z') + cycle * 86400000)
    const weekday = date.getUTCDay()
    const bankingDay = weekday !== 0 && weekday !== 6
    const regimeRng = mulberry32(mixSeed(seed, cycle, 1))
    const capacityRng = mulberry32(mixSeed(seed, cycle, 2))
    regime = regimeRng() < 0.9 ? regime : regimeRng() < 0.8 ? 1 : 2
    for (let i = 0; i < paths.length; i++) {
      xi[i] = paths[i]!.mu + paths[i]!.rho * (xi[i]! - paths[i]!.mu) + paths[i]!.zeta[regime]! + paths[i]!.sigma * (capacityRng() * 2 - 1)
    }
    const remainingCap = paths.map((_, index) => Math.exp(xi[index]!))
    for (const item of returns.filter((row) => row.cycle < cycle || (row.cycle === cycle && row.hour <= 0))) {
      if (item.amount > 0) {
        liquid += item.amount
        item.amount = 0
      }
    }
    if (!bankingDay) continue
    const invoices = invoicesForDay(seed, cycle)
    allInvoices.push(...invoices)
    const dayPresented = invoices.reduce((sum, invoice) => sum + invoice.amount, 0)
    const acceptedBudget = 18 + mulberry32(mixSeed(seed, cycle, 9))() * 16
    if (mode === 'fixed') presented += Math.min(dayPresented, acceptedBudget)
    else presented += dayPresented

    const belief = filterCapacityBelief(paths, observations, cycle, { ...defaultBeliefConfig(seed + cycle), particleCount: 120 })
    const routerPaths: RouterPath[] = paths.map((path) => ({
      id: path.id,
      accountId: path.accountId,
      currency: 'ZAR',
      capGroup: path.capGroup,
      fee: 0,
    }))

    for (let hour = 0; hour <= DEADLINE; hour++) {
      for (const item of returns.filter((row) => row.cycle === cycle && row.hour <= hour && row.amount > 0)) {
        liquid += item.amount
        item.amount = 0
      }
      for (const item of pending.filter((row) => row.cycle < cycle || (row.cycle === cycle && row.hour <= hour))) {
        const invoice = invoices.find((row) => row.id === item.invoiceId)
        if (invoice && item.amount > 0) {
          invoice.settled += item.amount
          onTime += item.amount
          item.amount = 0
        } else if (!invoice && item.amount > 0) {
          const lost = allInvoices.find((row) => row.id === item.invoiceId)
          if (lost) lost.lostPending = true
        }
      }
      if (mode === 'fixed') {
        let taken = 0
        for (const invoice of invoices) {
          if (taken + invoice.amount <= acceptedBudget + 1e-9) {
            invoice.accepted = true
            taken += invoice.amount
          }
        }
      } else if (mode === 'queued') {
        for (const invoice of invoices) invoice.accepted = true
      } else {
        for (const invoice of invoices) {
          if (hour + 1e-9 >= invoice.arriveHour) invoice.accepted = true
        }
      }
      const visible = invoices.filter((invoice) => invoice.accepted)
      const open = visible.filter((invoice) => invoice.funded + 1e-9 < invoice.amount && hour <= invoice.deadlineHour)
      const remaining = open.reduce((sum, invoice) => sum + (invoice.amount - invoice.funded), 0)
      if (!(remaining > 1e-9) || !(liquid > 0)) continue
      const view = {
        cycle,
        date: START,
        bankingDay: true,
        weekday,
        hourSast: 9 + hour,
        books: { assets: [], obligations: [], restrictions: [] },
        belief,
        observationsKnown: observations,
        demand: remaining,
        obligationsDue: remaining,
        freeZar: liquid,
        hoursLeft: Math.max(0, DEADLINE - hour),
      }
      const action = policyBayesianUnrestricted(view as Parameters<typeof policyBayesianUnrestricted>[0])
      const deployable = Math.max(0, Math.min(remaining, liquid - (action.reserve.zar || 0)))
      if (!(deployable > 0)) continue
      const allocated = allocateObligation({
        obligation: deployable,
        paths: routerPaths,
        freeByAccount: { zar: deployable },
        caps: {
          'bank-b': action.budgets['bank-b'] ?? 60,
          ...Object.fromEntries(paths.map((path) => [path.id, Math.max(0, action.budgets[path.id] ?? deployable)])),
        },
        belief: belief as typeof belief & { particles: Array<{ regime: number; xi: number[]; weight: number }> },
        pathSpecs: paths as PathSpec[],
        grid: 5,
        residualMode: 'hybrid',
        recoveryHoursByPath: recoveryAware
          ? Object.fromEntries(paths.map((path) => [path.id, path.typicalHours]))
          : undefined,
        recoveryWeight: recoveryAware ? Math.max(0.25, Math.min(2, remaining / Math.max(1, liquid))) : undefined,
        rng: () => 0.3,
      })
      let slice = 0
      for (const row of allocated.amounts) {
        const pathIndex = paths.findIndex((path) => path.id === row.pathId)
        let left = row.amount
        while (left > 1e-9 && slice < open.length) {
          const invoice = open[slice]!
          const need = invoice.amount - invoice.funded
          const take = Math.min(left, need, liquid)
          if (!(take > 0)) {
            slice += 1
            continue
          }
          const authorised = take <= remainingCap[pathIndex]!
          liquid -= take
          if (!authorised) {
            liquid += take
            observations.push({
              kind: 'declined',
              pathId: row.pathId,
              amount: take,
              cause: 'liquidity',
              executionCycle: cycle,
              arrivedCycle: cycle,
            })
            break
          }
          remainingCap[pathIndex] = Math.max(0, remainingCap[pathIndex]! - take)
          invoice.funded += take
          accepted += take
          left -= take
          const recovery = Math.max(1, paths[pathIndex]!.typicalHours)
          const customer = Math.max(1, paths[pathIndex]!.typicalCustomerHours ?? recovery)
          capitalHours += take * recovery
          invoice.pathId = row.pathId
          invoice.fundedHour = hour
          invoice.customerHours = customer
          invoice.recoveryHours = recovery
          returns.push({ cycle: cycle + Math.floor((hour + recovery) / 24), hour: (hour + recovery) % 24, amount: take })
          if (hour + customer <= invoice.deadlineHour) {
            pending.push({ cycle, hour: hour + customer, invoiceId: invoice.id, amount: take })
            invoice.pendingHour = hour + customer
            if (hour + customer > DEADLINE) invoice.lostPending = true
          } else {
            invoice.breached = true
            invoice.immediateBreach = true
          }
          observations.push({
            kind: 'authorised',
            pathId: row.pathId,
            amount: take,
            executionCycle: cycle,
            arrivedCycle: cycle,
          })
          if (invoice.funded + 1e-9 >= invoice.amount) slice += 1
        }
      }
    }

    for (const invoice of invoices) {
      if (mode === 'fixed' && !invoice.accepted) {
        unacceptedInvoiceSum += invoice.amount
        continue
      }
      if (!invoice.accepted && mode === 'arriving') invoice.accepted = true
      if (invoice.accepted) acceptedInvoiceSum += invoice.amount
      const unfunded = Math.max(0, invoice.amount - invoice.funded)
      if (unfunded > 1e-9) {
        invoice.declinedCapacity = unfunded
        declinedCapacity += unfunded
        invoice.breached = true
      }
    }
  }

  const leftoverPending = pending.filter((row) => row.amount > 0)
  const leftoverReturns = returns.filter((row) => row.amount > 0)
  return {
    presented,
    accepted,
    declinedCapacity,
    onTime,
    capitalHours,
    acceptedInvoiceSum,
    unacceptedInvoiceSum,
    leftoverPending,
    leftoverReturns,
    invoices: allInvoices,
    traces,
  }
}

write('Old demand environment diagnosis. Historical script left unchanged.')

const seed = 1000
const recoveryAware = process.argv.includes('--bayesian') ? false : true
const arriving = diagnose(seed, 'arriving', recoveryAware)
write(`\nSeed ${seed} arriving Bayesian${recoveryAware ? ' recovery' : ''}`)
write(`presented=${arriving.presented.toFixed(1)} funded-as-accepted=${arriving.accepted.toFixed(1)} declined=${arriving.declinedCapacity.toFixed(1)} onTime=${arriving.onTime.toFixed(1)} capitalHours=${arriving.capitalHours.toFixed(1)}`)
write(`accepted+declined=${(arriving.accepted + arriving.declinedCapacity).toFixed(1)} gap=${(arriving.presented - arriving.accepted - arriving.declinedCapacity).toFixed(3)}`)
write(`leftover pending payments=${arriving.leftoverPending.length} leftover returns=${arriving.leftoverReturns.length}`)

const banking = arriving.invoices
write(`\nRepresentative invoices, seed 1000 arriving Bayesian${recoveryAware ? ' recovery' : ''}:`)
write('id | amt | arrive | deadline | path | fundHour | custH | recH | pendingHour | funded | settled | immediateBreach | lostPending')
for (const invoice of banking.slice(0, 12)) {
  write(
    `${invoice.id} | ${invoice.amount} | ${invoice.arriveHour} | ${invoice.deadlineHour} | ${invoice.pathId ?? '-'} | ${invoice.fundedHour ?? '-'} | ${invoice.customerHours ?? '-'} | ${invoice.recoveryHours ?? '-'} | ${invoice.pendingHour ?? '-'} | ${invoice.funded.toFixed(1)} | ${invoice.settled.toFixed(1)} | ${invoice.immediateBreach} | ${invoice.lostPending}`
  )
}

const funded = banking.filter((invoice) => invoice.funded > 0)
const byPath: Record<string, { n: number; funded: number; onTime: number; immediate: number; lost: number }> = {}
for (const invoice of funded) {
  const key = invoice.pathId || 'none'
  byPath[key] ||= { n: 0, funded: 0, onTime: 0, immediate: 0, lost: 0 }
  byPath[key]!.n += 1
  byPath[key]!.funded += invoice.funded
  byPath[key]!.onTime += invoice.settled
  if (invoice.immediateBreach) byPath[key]!.immediate += invoice.funded
  if (invoice.lostPending) byPath[key]!.lost += invoice.funded
}
write('\nFunded volume by path:')
for (const [path, row] of Object.entries(byPath)) {
  write(`${path} invoices=${row.n} funded=${row.funded.toFixed(1)} settled=${row.onTime.toFixed(1)} immediateBreach=${row.immediate.toFixed(1)} lostPending=${row.lost.toFixed(1)}`)
}

write('\nDeadline structure: each invoice has its own deadlineHour = min(18, arrive+8+0..7). Policy hoursLeft uses shared 18-hour.')
write('Simulation stops at hour 18 of each cycle. No drain after the last arrival. Customer pending is not wrapped past 24 and is looked up only in the current cycle.')

write('\nFixed-demand reconciliation, seeds 1000-1004, Bayesian recovery:')
let presented = 0
let accepted = 0
let declined = 0
let acceptedInvoices = 0
let unaccepted = 0
for (const s of [1000, 1001, 1002, 1003, 1004]) {
  const row = diagnose(s, 'fixed', true)
  presented += row.presented
  accepted += row.accepted
  declined += row.declinedCapacity
  acceptedInvoices += row.acceptedInvoiceSum
  unaccepted += row.unacceptedInvoiceSum
}
write(`presented(budget)=${(presented / 5).toFixed(2)} funded=${(accepted / 5).toFixed(2)} declined=${(declined / 5).toFixed(2)} acceptedInvoiceSum=${(acceptedInvoices / 5).toFixed(2)} unacceptedInvoiceSum=${(unaccepted / 5).toFixed(2)}`)
write(`presented - funded - declined = ${((presented - accepted - declined) / 5).toFixed(2)}`)
write(`presented - acceptedInvoiceSum = ${((presented - acceptedInvoices) / 5).toFixed(2)}`)

write('\nQueued/arriving identity, seed 1000:')
for (const mode of ['queued', 'arriving'] as Mode[]) {
  const row = diagnose(1000, mode, true)
  write(`${mode} presented=${row.presented.toFixed(1)} funded=${row.accepted.toFixed(1)} declined=${row.declinedCapacity.toFixed(1)} sum=${(row.accepted + row.declinedCapacity).toFixed(1)}`)
}
