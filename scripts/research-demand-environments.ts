/**
 * Experimental demand environments beside the existing corridor simulator.
 * Existing runEpisode environments are unchanged.
 *
 *   pnpm exec tsx scripts/research-demand-environments.ts
 */
import { defaultBeliefConfig, filterCapacityBelief, type CapacityObservation, type PathSpec } from '../functions/src/engine/belief/capacityBelief'
import { allocateObligation, type RouterPath } from '../functions/src/engine/allocation/correlatedRouter'
import { defaultAccounts, type SimPath } from '../functions/src/engine/simulator/corridorSim'
import { policyB, policyBayesianUnrestricted, policyMpc } from '../functions/src/engine/control/policies'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const START = '2026-12-13'
const CYCLES = 8
const DEADLINE = 18

type DemandMode = 'fixed' | 'queued' | 'arriving'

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

function mean(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}
function sd(values: number[]) {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length))
}
function interval(values: number[]) {
  const m = mean(values)
  const half = 1.96 * (sd(values) / Math.sqrt(Math.max(1, values.length)))
  return `${m.toFixed(2)} [${(m - half).toFixed(2)}, ${(m + half).toFixed(2)}]`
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
    })
  }
  return invoices
}

function presentInvoices(mode: DemandMode, invoices: Invoice[], hour: number, acceptedBudget: number) {
  if (mode === 'fixed') {
    let taken = 0
    for (const invoice of invoices) {
      if (taken + invoice.amount <= acceptedBudget + 1e-9) {
        invoice.accepted = true
        taken += invoice.amount
      }
    }
    return invoices.filter((invoice) => invoice.accepted)
  }
  if (mode === 'queued') {
    for (const invoice of invoices) invoice.accepted = true
    return invoices
  }
  for (const invoice of invoices) {
    if (hour + 1e-9 >= invoice.arriveHour) invoice.accepted = true
  }
  return invoices.filter((invoice) => invoice.accepted)
}

type Policy = { name: string; choose: ReturnType<typeof policyB> extends infer T ? (view: Parameters<typeof policyB>[0]) => T : never; recoveryAware?: boolean }

const policies: Policy[] = [
  { name: 'heuristic B', choose: policyB },
  { name: 'Bayesian', choose: policyBayesianUnrestricted },
  { name: 'Bayesian recovery', choose: policyBayesianUnrestricted, recoveryAware: true },
  { name: 'MPC', choose: policyMpc },
]

type EpisodeScore = {
  presented: number
  accepted: number
  declinedCapacity: number
  onTime: number
  breaches: number
  capitalHours: number
  idleCapital: number
  contribution: number
  reuse: number
}

function runDemandEpisode(seed: number, mode: DemandMode, policy: Policy): EpisodeScore {
  const paths = conflictBanks()
  const accounts = defaultAccounts('tight')
  let liquid = accounts.find((account) => account.id === 'zar')!.opening
  const hold = accounts.find((account) => account.id === 'zar-hold')!.opening
  const observations: CapacityObservation[] = []
  const returns: Array<{ cycle: number; hour: number; amount: number }> = []
  const pending: Array<{ cycle: number; hour: number; invoiceId: string; amount: number }> = []
  let presented = 0
  let accepted = 0
  let declinedCapacity = 0
  let onTime = 0
  let breaches = 0
  let capitalHours = 0
  let idleCapital = 0
  let reuse = 0
  const xi = paths.map((path) => path.mu)
  let regime = 0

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
        if (hour > 0) reuse += item.amount
        item.amount = 0
      }
      for (const item of pending.filter((row) => row.cycle < cycle || (row.cycle === cycle && row.hour <= hour))) {
        const invoice = invoices.find((row) => row.id === item.invoiceId)
        if (invoice && item.amount > 0) {
          invoice.settled += item.amount
          onTime += item.amount
          item.amount = 0
        }
      }
      const visible = presentInvoices(mode, invoices, hour, acceptedBudget)
      const open = visible.filter((invoice) => invoice.funded + 1e-9 < invoice.amount && hour <= invoice.deadlineHour)
      const remaining = open.reduce((sum, invoice) => sum + (invoice.amount - invoice.funded), 0)
      idleCapital += Math.max(0, liquid)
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
      const action = policy.choose(view as Parameters<typeof policyB>[0])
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
        recoveryHoursByPath: policy.recoveryAware
          ? Object.fromEntries(paths.map((path) => [path.id, path.typicalHours]))
          : undefined,
        recoveryWeight: policy.recoveryAware ? Math.max(0.25, Math.min(2, remaining / Math.max(1, liquid))) : undefined,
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
          returns.push({ cycle: cycle + Math.floor((hour + recovery) / 24), hour: (hour + recovery) % 24, amount: take })
          if (hour + customer <= invoice.deadlineHour) {
            pending.push({ cycle, hour: hour + customer, invoiceId: invoice.id, amount: take })
          } else {
            invoice.breached = true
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
      if (mode === 'fixed' && !invoice.accepted) continue
      if (!invoice.accepted && mode === 'arriving') invoice.accepted = true
      const unfunded = Math.max(0, invoice.amount - invoice.funded)
      if (unfunded > 1e-9) {
        invoice.declinedCapacity = unfunded
        declinedCapacity += unfunded
        invoice.breached = true
      }
      if (invoice.breached || invoice.settled + 1e-9 < invoice.funded) breaches += Math.max(unfunded, invoice.funded - invoice.settled)
    }
  }

  const contribution = 0.03 * onTime - 0.25 * breaches
  return {
    presented,
    accepted,
    declinedCapacity,
    onTime,
    breaches,
    capitalHours,
    idleCapital: idleCapital / Math.max(1, CYCLES * (DEADLINE + 1)),
    contribution,
    reuse,
  }
}

write('Existing corridor simulator left unchanged. Demand environments use seeds 1000-1039, start 13 December 2026, 8 cycles, hybrid allocator.')
write('On-time is scored against presented funded demand, so refusing invoices cannot raise the delivery rate.')

for (const mode of ['fixed', 'queued', 'arriving'] as DemandMode[]) {
  write(`\nDemand mode ${mode}`)
  write('policy | presented | accepted | declined capacity | on-time | breaches | capital-h | idle | reuse | contribution | on-time/presented')
  for (const policy of policies) {
    process.stderr.write(`${mode} | ${policy.name}\n`)
    const rows = SEEDS.map((seed) => runDemandEpisode(seed, mode, policy))
    write(
      `${policy.name} | ${interval(rows.map((row) => row.presented))} | ${interval(rows.map((row) => row.accepted))} | ${interval(rows.map((row) => row.declinedCapacity))} | ${interval(rows.map((row) => row.onTime))} | ${interval(rows.map((row) => row.breaches))} | ${mean(rows.map((row) => row.capitalHours)).toFixed(1)} | ${mean(rows.map((row) => row.idleCapital)).toFixed(2)} | ${mean(rows.map((row) => row.reuse)).toFixed(1)} | ${interval(rows.map((row) => row.contribution))} | ${(mean(rows.map((row) => (row.presented > 0 ? row.onTime / row.presented : 0))) * 100).toFixed(1)}%`
    )
  }
}
