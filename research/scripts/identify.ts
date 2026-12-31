/**
 * Bounded identification pass after Phase 1.
 * Development seeds only. Version 3 and Phase 1 outputs are not rewritten.
 *
 *   pnpm research:identify
 *   pnpm research:identify --smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEVELOPMENT_SEEDS,
  expectedClocksAfterTake,
  matchedClockWorld,
  solveExactDay,
  type ClockScheduleName,
} from '../../functions/src/engine/simulator/withinBankWorld'
import {
  runWithinBankEpisode,
  type AllocatorRule,
  type EpisodeDiagnostics,
} from '../../functions/src/engine/simulator/withinBankEpisode'
import {
  bankClockAggregate,
  estimatePaths,
  type InfoMode,
  type PathObservation,
} from '../../functions/src/engine/simulator/withinBankLearn'
import { mean, pairedBootstrapInterval, pairedTInterval, sd } from '../../functions/src/engine/simulator/researchStats'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'identify')
mkdirSync(outDir, { recursive: true })

const smoke = process.argv.includes('--smoke')
const SEEDS = smoke ? DEVELOPMENT_SEEDS.slice(0, 2) : DEVELOPMENT_SEEDS
const STREAMS = smoke ? 1 : 24
const FOUR = ['a1', 'a2', 'b1', 'b2']
const SCHEDULES: ClockScheduleName[] = ['aligned', 'opposing']

type Policy = { key: string; info: InfoMode; rank: AllocatorRule }
const CORE: Policy[] = [
  { key: 'BC', info: 'bank', rank: 'customer-first' },
  { key: 'PC', info: 'path', rank: 'customer-first' },
  { key: 'BR', info: 'bank', rank: 'recovery-aware' },
  { key: 'PR', info: 'path', rank: 'recovery-aware' },
]
const LEARNERS: Policy[] = [
  ...CORE,
  { key: 'HC', info: 'hierarchical', rank: 'customer-first' },
  { key: 'HR', info: 'hierarchical', rank: 'recovery-aware' },
  { key: 'AC', info: 'hierarchical-adaptive', rank: 'customer-first' },
  { key: 'AR', info: 'hierarchical-adaptive', rank: 'recovery-aware' },
]
const ORACLES: Policy[] = [
  { key: 'SPC', info: 'oracle-structural-path', rank: 'customer-first' },
  { key: 'SPR', info: 'oracle-structural-path', rank: 'recovery-aware' },
  { key: 'SBC', info: 'oracle-structural-bank', rank: 'customer-first' },
  { key: 'SBR', info: 'oracle-structural-bank', rank: 'recovery-aware' },
  { key: 'CPC', info: 'oracle-conditional-path', rank: 'customer-first' },
  { key: 'CPR', info: 'oracle-conditional-path', rank: 'recovery-aware' },
  { key: 'CBC', info: 'oracle-conditional-bank', rank: 'customer-first' },
  { key: 'CBR', info: 'oracle-conditional-bank', rank: 'recovery-aware' },
  { key: 'CLC', info: 'clairvoyant-current', rank: 'customer-first' },
  { key: 'CLR', info: 'clairvoyant-current', rank: 'recovery-aware' },
  { key: 'MPC', info: 'oracle-path-mean', rank: 'customer-first' },
  { key: 'MPR', info: 'oracle-path-mean', rank: 'recovery-aware' },
  { key: 'MBC', info: 'oracle-bank-mean', rank: 'customer-first' },
  { key: 'MBR', info: 'oracle-bank-mean', rank: 'recovery-aware' },
]

type Cell = {
  key: string
  capacityEstimator: 'legacy' | 'shared'
  tieBreak: 'priority' | 'decision-random'
}

const CELLS: Cell[] = [
  { key: 'legacy-priority', capacityEstimator: 'legacy', tieBreak: 'priority' },
  { key: 'shared-priority', capacityEstimator: 'shared', tieBreak: 'priority' },
  { key: 'legacy-decision-random', capacityEstimator: 'legacy', tieBreak: 'decision-random' },
  { key: 'shared-decision-random', capacityEstimator: 'shared', tieBreak: 'decision-random' },
]

function permutations(ids: string[]): string[][] {
  if (ids.length <= 1) return [ids]
  const out: string[][] = []
  for (let i = 0; i < ids.length; i++) {
    const rest = ids.filter((_, index) => index !== i)
    for (const perm of permutations(rest)) out.push([ids[i]!, ...perm])
  }
  return out
}

const fourOrders = smoke ? [FOUR, ['b2', 'b1', 'a2', 'a1']] : permutations(FOUR)

function interval(values: number[]) {
  return { t: pairedTInterval(values), boot: pairedBootstrapInterval(values), sd: sd(values) }
}

function runEpisode(input: {
  seed: number
  info: InfoMode
  rank: AllocatorRule
  clockSchedule: ClockScheduleName
  capacityEstimator: 'legacy' | 'shared'
  tieBreak: 'priority' | 'decision-random' | 'identifier'
  order?: string[]
  tieSeed: number
  diagnostics?: boolean
}) {
  return runWithinBankEpisode({
    seed: input.seed,
    condition: 'strong-heterogeneity',
    mode: input.info,
    allocator: input.rank,
    explore: false,
    spec: 'manuscript-v2-ledger',
    capacityEstimator: input.capacityEstimator,
    openingZar: 30,
    admission: 'accept-all',
    clockSchedule: input.clockSchedule,
    tieBreak: input.tieBreak,
    priorityOrder: input.order,
    tieSeed: input.tieSeed,
    diagnostics: input.diagnostics,
  })
}

type MetricRow = {
  onTime: number
  accepted: number
  customerHours: number
  recoveryHours: number
  capitalHours: number
  reuse: number
  concentration: number
  observedPaths: number
  unobservedPaths: number
  pathsSampled: number
  tieRate: number
  firstObservation: Record<string, number>
  pathShares: Record<string, number>
}

function emptyMetrics(): MetricRow {
  return {
    onTime: 0,
    accepted: 0,
    customerHours: 0,
    recoveryHours: 0,
    capitalHours: 0,
    reuse: 0,
    concentration: 0,
    observedPaths: 0,
    unobservedPaths: 0,
    pathsSampled: 0,
    tieRate: 0,
    firstObservation: Object.fromEntries(FOUR.map((id) => [id, 0])),
    pathShares: Object.fromEntries(FOUR.map((id) => [id, 0])),
  }
}

function addEpisode(target: MetricRow, episode: ReturnType<typeof runWithinBankEpisode>, weight: number) {
  const diagnostics = episode.diagnostics
  target.onTime += episode.onTime * weight
  target.accepted += episode.accepted * weight
  target.customerHours += (diagnostics?.meanCustomerHours ?? 0) * weight
  target.recoveryHours += (diagnostics?.meanRecoveryHours ?? 0) * weight
  target.capitalHours += episode.capitalHours * weight
  target.reuse += episode.reuse * weight
  target.concentration += episode.concentrationPath * weight
  target.observedPaths += (diagnostics?.observedPaths ?? 0) * weight
  target.unobservedPaths += (diagnostics?.unobservedPaths ?? 0) * weight
  target.pathsSampled += (diagnostics?.pathsSampled ?? 0) * weight
  target.tieRate += (diagnostics && diagnostics.decisions > 0 ? diagnostics.tiedDecisions / diagnostics.decisions : 0) * weight
  for (const id of FOUR) {
    target.pathShares[id]! += (diagnostics?.pathShares[id] ?? 0) * weight
    const first = diagnostics?.firstObservationAt[id]
    target.firstObservation[id]! += (first == null ? 24 * 8 : first) * weight
  }
}

function collectCell(cell: Cell, schedule: ClockScheduleName, policies: Policy[], diagnostics: boolean) {
  const bySeed = SEEDS.map((seed) => {
    const row: Record<string, MetricRow> = {}
    for (const policy of policies) row[policy.key] = emptyMetrics()
    return { seed, policies: row }
  })
  const draws = cell.tieBreak === 'priority' ? fourOrders.length : STREAMS
  for (let draw = 0; draw < draws; draw++) {
    for (let index = 0; index < SEEDS.length; index++) {
      const seed = SEEDS[index]!
      for (const policy of policies) {
        const episode = runEpisode({
          seed,
          info: policy.info,
          rank: policy.rank,
          clockSchedule: schedule,
          capacityEstimator: cell.capacityEstimator,
          tieBreak: cell.tieBreak,
          order: cell.tieBreak === 'priority' ? fourOrders[draw] : undefined,
          tieSeed: seed + 17000 + draw * 97,
          diagnostics,
        })
        addEpisode(bySeed[index]!.policies[policy.key]!, episode, 1 / draws)
      }
    }
  }
  return bySeed
}

function summariseCore(rows: Array<{ seed: number; policies: Record<string, MetricRow> }>) {
  const onTime = (key: string) => rows.map((row) => row.policies[key]!.onTime)
  const C = rows.map((row) => row.policies.PC!.onTime - row.policies.BC!.onTime)
  const R = rows.map((row) => row.policies.PR!.onTime - row.policies.BR!.onTime)
  const I = rows.map((row) => row.policies.PR!.onTime - row.policies.BR!.onTime - (row.policies.PC!.onTime - row.policies.BC!.onTime))
  const means = Object.fromEntries(
    CORE.map((policy) => [
      policy.key,
      {
        onTime: mean(onTime(policy.key)),
        accepted: mean(rows.map((row) => row.policies[policy.key]!.accepted)),
        customerHours: mean(rows.map((row) => row.policies[policy.key]!.customerHours)),
        recoveryHours: mean(rows.map((row) => row.policies[policy.key]!.recoveryHours)),
        capitalHours: mean(rows.map((row) => row.policies[policy.key]!.capitalHours)),
        reuse: mean(rows.map((row) => row.policies[policy.key]!.reuse)),
        concentration: mean(rows.map((row) => row.policies[policy.key]!.concentration)),
        observedPaths: mean(rows.map((row) => row.policies[policy.key]!.observedPaths)),
        unobservedPaths: mean(rows.map((row) => row.policies[policy.key]!.unobservedPaths)),
        pathsSampled: mean(rows.map((row) => row.policies[policy.key]!.pathsSampled)),
        tieRate: mean(rows.map((row) => row.policies[policy.key]!.tieRate)),
        firstObservation: Object.fromEntries(FOUR.map((id) => [id, mean(rows.map((row) => row.policies[policy.key]!.firstObservation[id]!))])),
        pathShares: Object.fromEntries(FOUR.map((id) => [id, mean(rows.map((row) => row.policies[policy.key]!.pathShares[id]!))])),
      },
    ])
  )
  return { means, C: interval(C), R: interval(R), I: interval(I), seedI: I, seedOnTime: Object.fromEntries(CORE.map((policy) => [policy.key, onTime(policy.key)])) }
}

function policyMeans(rows: Array<{ seed: number; policies: Record<string, MetricRow> }>, policies: Policy[]) {
  return Object.fromEntries(
    policies.map((policy) => [
      policy.key,
      {
        onTime: mean(rows.map((row) => row.policies[policy.key]!.onTime)),
        accepted: mean(rows.map((row) => row.policies[policy.key]!.accepted)),
        customerHours: mean(rows.map((row) => row.policies[policy.key]!.customerHours)),
        recoveryHours: mean(rows.map((row) => row.policies[policy.key]!.recoveryHours)),
        capitalHours: mean(rows.map((row) => row.policies[policy.key]!.capitalHours)),
        reuse: mean(rows.map((row) => row.policies[policy.key]!.reuse)),
        concentration: mean(rows.map((row) => row.policies[policy.key]!.concentration)),
        observedPaths: mean(rows.map((row) => row.policies[policy.key]!.observedPaths)),
        unobservedPaths: mean(rows.map((row) => row.policies[policy.key]!.unobservedPaths)),
        pathsSampled: mean(rows.map((row) => row.policies[policy.key]!.pathsSampled)),
        tieRate: mean(rows.map((row) => row.policies[policy.key]!.tieRate)),
        pathShares: Object.fromEntries(FOUR.map((id) => [id, mean(rows.map((row) => row.policies[policy.key]!.pathShares[id]!))])),
      },
    ])
  )
}

function greedyDay(input: {
  invoices: Array<{ id: string; amount: number; arriveAt: number; deadlineAt: number }>
  paths: Array<{ id: string; bankId: string; access: number; customerHours: number; recoveryHours: number }>
  bankPool: Record<string, number>
  openingLiquid: number
  rank: 'customer-first' | 'recovery-aware'
}) {
  const invoices = [...input.invoices].sort((a, b) => a.arriveAt - b.arriveAt || (a.id < b.id ? -1 : 1))
  let liquid = input.openingLiquid
  const bankLeft = { ...input.bankPool }
  const pathLeft = Object.fromEntries(input.paths.map((path) => [path.id, path.access]))
  const recoveries: Array<{ at: number; amount: number }> = []
  const assignment: Record<string, string | null> = {}
  let onTime = 0
  for (const invoice of invoices) {
    const due = recoveries.filter((row) => row.at <= invoice.arriveAt + 1e-9)
    for (const row of due) liquid += row.amount
    for (let i = recoveries.length - 1; i >= 0; i--) if (recoveries[i]!.at <= invoice.arriveAt + 1e-9) recoveries.splice(i, 1)
    const ranked = [...input.paths].sort((a, b) => {
      const time =
        input.rank === 'recovery-aware'
          ? a.recoveryHours - b.recoveryHours || a.customerHours - b.customerHours
          : a.customerHours - b.customerHours || a.recoveryHours - b.recoveryHours
      return time || (a.id < b.id ? -1 : 1)
    })
    assignment[invoice.id] = null
    for (const path of ranked) {
      const take = Math.min(invoice.amount, liquid, bankLeft[path.bankId] ?? 0, pathLeft[path.id] ?? 0)
      if (take + 1e-9 < invoice.amount) continue
      if (invoice.arriveAt + path.customerHours > invoice.deadlineAt + 1e-9) continue
      liquid -= take
      bankLeft[path.bankId] = (bankLeft[path.bankId] ?? 0) - take
      pathLeft[path.id] = (pathLeft[path.id] ?? 0) - take
      recoveries.push({ at: invoice.arriveAt + path.recoveryHours, amount: take })
      assignment[invoice.id] = path.id
      onTime += take
      break
    }
  }
  return { onTime, assignment }
}

function replayHistory(input: {
  seed: number
  schedule: ClockScheduleName
  history: NonNullable<EpisodeDiagnostics['history']>
}) {
  const world = matchedClockWorld(input.schedule)
  const modes: InfoMode[] = ['bank', 'path', 'hierarchical', 'hierarchical-adaptive', 'oracle-structural-path', 'oracle-structural-bank', 'oracle-conditional-path', 'oracle-conditional-bank']
  const stats = Object.fromEntries(modes.map((mode) => [mode, { n: 0, customerMae: 0, recoveryMae: 0, agreeConditionalPath: 0 }]))
  for (const snap of input.history) {
    const truth = Object.fromEntries(
      world.paths.map((path) => {
        const bank = world.banks.find((row) => row.id === path.bankId)!
        const clocks = expectedClocksAfterTake({
          path,
          bank,
          remaining: snap.remaining,
          take: Math.min(snap.amount, snap.liquid),
          contracted: false,
        })
        return [path.id, clocks]
      })
    )
    const rankedChoice = (estimates: ReturnType<typeof estimatePaths>) =>
      [...estimates].sort((a, b) => a.recoveryHours - b.recoveryHours || a.customerHours - b.customerHours || (a.pathId < b.pathId ? -1 : 1))[0]?.pathId
    const conditional = estimatePaths({
      mode: 'oracle-conditional-path',
      paths: world.paths,
      observations: snap.observations,
      capacityEstimator: 'shared',
      now: snap.now,
    }).map((estimate) => {
      const path = world.paths.find((row) => row.id === estimate.pathId)!
      const bank = world.banks.find((row) => row.id === path.bankId)!
      const clocks = expectedClocksAfterTake({
        path,
        bank,
        remaining: snap.remaining,
        take: Math.min(snap.amount, snap.liquid, estimate.access, estimate.bankPool),
        contracted: false,
      })
      return { ...estimate, customerHours: clocks.customer, recoveryHours: clocks.recovery }
    })
    const conditionalChoice = rankedChoice(conditional)
    for (const mode of modes) {
      let estimates = estimatePaths({
        mode,
        paths: world.paths,
        observations: snap.observations as PathObservation[],
        capacityEstimator: 'shared',
        now: snap.now,
      })
      if (mode === 'oracle-conditional-path' || mode === 'oracle-conditional-bank') {
        estimates = estimates.map((estimate) => {
          const path = world.paths.find((row) => row.id === estimate.pathId)!
          const bank = world.banks.find((row) => row.id === path.bankId)!
          const clocks = expectedClocksAfterTake({
            path,
            bank,
            remaining: snap.remaining,
            take: Math.min(snap.amount, snap.liquid, estimate.access, estimate.bankPool),
            contracted: false,
            aggregate: mode === 'oracle-conditional-bank' ? bankClockAggregate(world.paths, bank.id) : undefined,
          })
          return { ...estimate, customerHours: clocks.customer, recoveryHours: clocks.recovery }
        })
      }
      const row = stats[mode]!
      for (const estimate of estimates) {
        row.n += 1
        row.customerMae += Math.abs(estimate.customerHours - truth[estimate.pathId]!.customer)
        row.recoveryMae += Math.abs(estimate.recoveryHours - truth[estimate.pathId]!.recovery)
      }
      if (rankedChoice(estimates) === conditionalChoice) row.agreeConditionalPath += 1
    }
  }
  return Object.fromEntries(
    modes.map((mode) => {
      const row = stats[mode]!
      const decisions = Math.max(1, input.history.length)
      return [
        mode,
        {
          customerMae: row.n ? row.customerMae / row.n : 0,
          recoveryMae: row.n ? row.recoveryMae / row.n : 0,
          agreeConditionalPath: row.agreeConditionalPath / decisions,
        },
      ]
    })
  )
}

const started = Date.now()
console.log(`Identification pass. seeds=${SEEDS[0]}-${SEEDS[SEEDS.length - 1]} smoke=${smoke}`)

const crossed: Record<string, Record<string, ReturnType<typeof summariseCore>>> = {}
let capacityMismatches = 0
let capacityCompared = 0
for (const cell of CELLS) {
  crossed[cell.key] = {}
  for (const schedule of SCHEDULES) {
    console.log(`crossed ${cell.key} ${schedule}`)
    const rows = collectCell(cell, schedule, CORE, true)
    crossed[cell.key]![schedule] = summariseCore(rows)
  }
}

for (const schedule of SCHEDULES) {
  const legacy = crossed['legacy-priority']![schedule]!
  const shared = crossed['shared-priority']![schedule]!
  for (const policy of CORE) {
    for (let i = 0; i < SEEDS.length; i++) {
      capacityCompared += 1
      if (Math.abs(legacy.seedOnTime[policy.key]![i]! - shared.seedOnTime[policy.key]![i]!) > 1e-9) capacityMismatches += 1
    }
  }
}

const crossedHeadline = Object.fromEntries(
  CELLS.map((cell) => {
    const aligned = crossed[cell.key]!.aligned!.seedI
    const opposing = crossed[cell.key]!.opposing!.seedI
    return [cell.key, interval(opposing.map((value, index) => value - aligned[index]!))]
  })
)

console.log('online learners and oracles')
const online: Record<string, { learners: ReturnType<typeof policyMeans>; oracles: ReturnType<typeof policyMeans>; learnerRows: ReturnType<typeof collectCell>; oracleRows: ReturnType<typeof collectCell> }> = {}
const onlineCell: Cell = { key: 'shared-decision-random', capacityEstimator: 'shared', tieBreak: 'decision-random' }
for (const schedule of SCHEDULES) {
  const learnerRows = collectCell(onlineCell, schedule, LEARNERS, true)
  const oracleRows = collectCell(onlineCell, schedule, ORACLES, true)
  online[schedule] = {
    learners: policyMeans(learnerRows, LEARNERS),
    oracles: policyMeans(oracleRows, ORACLES),
    learnerRows,
    oracleRows,
  }
}

const investigation = Object.fromEntries(
  SCHEDULES.map((schedule) => {
    const learners = online[schedule]!.learners
    const oracles = online[schedule]!.oracles
    return [
      schedule,
      {
        pathLearnerMinusConditionalPathRecovery: learners.PR!.onTime - oracles.CPR!.onTime,
        pathLearnerMinusStructuralPathRecovery: learners.PR!.onTime - oracles.SPR!.onTime,
        pathLearnerMinusClairvoyantRecovery: learners.PR!.onTime - oracles.CLR!.onTime,
        bankLearnerMinusConditionalBankRecovery: learners.BR!.onTime - oracles.CBR!.onTime,
        poolingMinusPathRecovery: learners.HR!.onTime - learners.PR!.onTime,
        adaptiveMinusPathRecovery: learners.AR!.onTime - learners.PR!.onTime,
        pathLearnerCoverage: learners.PR!.pathsSampled,
        conditionalPathCoverage: oracles.CPR!.pathsSampled,
        pathLearnerTieRate: learners.PR!.tieRate,
        bankLearnerTieRate: learners.BR!.tieRate,
        conditionalPathRecoveryHours: oracles.CPR!.recoveryHours,
        pathLearnerRecoveryHours: learners.PR!.recoveryHours,
        conditionalPathConcentration: oracles.CPR!.concentration,
        pathLearnerConcentration: learners.PR!.concentration,
      },
    ]
  })
)

console.log('small exact instance')
const smallWorld = matchedClockWorld('opposing')
const smallInvoices = [
  { id: 'i0', amount: 8, arriveAt: 0, deadlineAt: 18 },
  { id: 'i1', amount: 8, arriveAt: 1, deadlineAt: 19 },
  { id: 'i2', amount: 8, arriveAt: 8, deadlineAt: 26 },
  { id: 'i3', amount: 8, arriveAt: 9, deadlineAt: 27 },
]
const pathExact = smallWorld.paths.map((path) => ({
  id: path.id,
  bankId: path.bankId,
  access: 16,
  customerHours: path.customerHours,
  recoveryHours: path.recoveryHours,
}))
const bankExact = smallWorld.paths.map((path) => {
  const aggregate = bankClockAggregate(smallWorld.paths, path.bankId)
  return {
    id: path.id,
    bankId: path.bankId,
    access: 16,
    customerHours: aggregate.customerHours,
    recoveryHours: aggregate.recoveryHours,
  }
})
const smallPools = { 'bank-a': 16, 'bank-b': 16 }
const exactPath = solveExactDay({ invoices: smallInvoices, paths: pathExact, bankPool: smallPools, openingLiquid: 12 })
const exactBank = solveExactDay({ invoices: smallInvoices, paths: bankExact, bankPool: smallPools, openingLiquid: 12 })
const greedyPathC = greedyDay({ invoices: smallInvoices, paths: pathExact, bankPool: smallPools, openingLiquid: 12, rank: 'customer-first' })
const greedyPathR = greedyDay({ invoices: smallInvoices, paths: pathExact, bankPool: smallPools, openingLiquid: 12, rank: 'recovery-aware' })
const greedyBankC = greedyDay({ invoices: smallInvoices, paths: bankExact, bankPool: smallPools, openingLiquid: 12, rank: 'customer-first' })
const greedyBankR = greedyDay({ invoices: smallInvoices, paths: bankExact, bankPool: smallPools, openingLiquid: 12, rank: 'recovery-aware' })
const smallInstance = {
  note: 'Restricted one-window instance with declared clocks, no congestion, and exhaustive feasible assignment. Information value is the exact path-clock optimum minus the exact bank-clock optimum. Heuristic gaps compare greedy ranking with the exact policy under the same clocks.',
  exactPath: exactPath.onTime,
  exactBank: exactBank.onTime,
  informationValue: exactPath.onTime - exactBank.onTime,
  greedyPathCustomer: greedyPathC.onTime,
  greedyPathRecovery: greedyPathR.onTime,
  greedyBankCustomer: greedyBankC.onTime,
  greedyBankRecovery: greedyBankR.onTime,
  pathRecoveryHeuristicGap: exactPath.onTime - greedyPathR.onTime,
  pathCustomerHeuristicGap: exactPath.onTime - greedyPathC.onTime,
  bankRecoveryHeuristicGap: exactBank.onTime - greedyBankR.onTime,
  assignments: {
    exactPath: exactPath.assignment,
    exactBank: exactBank.assignment,
    greedyPathRecovery: greedyPathR.assignment,
    greedyBankRecovery: greedyBankR.assignment,
  },
}

console.log('matched history')
const matched: Record<string, unknown> = {}
for (const schedule of SCHEDULES) {
  const seedRows = SEEDS.map((seed) => {
    const generated = runWithinBankEpisode({
      seed,
      condition: 'strong-heterogeneity',
      mode: 'none',
      allocator: 'round-robin',
      explore: false,
      spec: 'manuscript-v2-ledger',
      capacityEstimator: 'shared',
      openingZar: 30,
      admission: 'accept-all',
      clockSchedule: schedule,
      tieBreak: 'identifier',
      diagnostics: true,
    })
    const onlinePath = runWithinBankEpisode({
      seed,
      condition: 'strong-heterogeneity',
      mode: 'path',
      allocator: 'recovery-aware',
      explore: false,
      spec: 'manuscript-v2-ledger',
      capacityEstimator: 'shared',
      openingZar: 30,
      admission: 'accept-all',
      clockSchedule: schedule,
      tieBreak: 'decision-random',
      tieSeed: seed + 17000,
      diagnostics: true,
    })
    const onlineBank = runWithinBankEpisode({
      seed,
      condition: 'strong-heterogeneity',
      mode: 'bank',
      allocator: 'recovery-aware',
      explore: false,
      spec: 'manuscript-v2-ledger',
      capacityEstimator: 'shared',
      openingZar: 30,
      admission: 'accept-all',
      clockSchedule: schedule,
      tieBreak: 'decision-random',
      tieSeed: seed + 17000,
      diagnostics: true,
    })
    return {
      seed,
      generatedCoverage: generated.diagnostics?.pathsSampled ?? 0,
      generatedObserved: generated.diagnostics?.observedPaths ?? 0,
      replay: replayHistory({ seed, schedule, history: generated.diagnostics?.history ?? [] }),
      onlinePathMae: onlinePath.learningMae,
      onlineBankMae: onlineBank.learningMae,
      onlinePathCoverage: onlinePath.diagnostics?.pathsSampled ?? 0,
      onlineBankCoverage: onlineBank.diagnostics?.pathsSampled ?? 0,
    }
  })
  const modes = ['bank', 'path', 'hierarchical', 'hierarchical-adaptive', 'oracle-structural-path', 'oracle-structural-bank', 'oracle-conditional-path', 'oracle-conditional-bank']
  matched[schedule] = {
    generatedCoverage: mean(seedRows.map((row) => row.generatedCoverage)),
    generatedObserved: mean(seedRows.map((row) => row.generatedObserved)),
    onlinePathCoverage: mean(seedRows.map((row) => row.onlinePathCoverage)),
    onlineBankCoverage: mean(seedRows.map((row) => row.onlineBankCoverage)),
    onlinePathMae: mean(seedRows.map((row) => row.onlinePathMae)),
    onlineBankMae: mean(seedRows.map((row) => row.onlineBankMae)),
    replay: Object.fromEntries(
      modes.map((mode) => [
        mode,
        {
          customerMae: mean(seedRows.map((row) => (row.replay[mode] as { customerMae: number }).customerMae)),
          recoveryMae: mean(seedRows.map((row) => (row.replay[mode] as { recoveryMae: number }).recoveryMae)),
          agreeConditionalPath: mean(seedRows.map((row) => (row.replay[mode] as { agreeConditionalPath: number }).agreeConditionalPath)),
        },
      ])
    ),
  }
}

const report = {
  smoke,
  seeds: `${SEEDS[0]}-${SEEDS[SEEDS.length - 1]}`,
  evaluationSeedsClosed: true,
  specification: 'manuscript-v2-ledger',
  version3FrozenAt: 'b0a7d049',
  phase1Commit: '81baa8ee',
  streams: STREAMS,
  orders: fourOrders.length,
  note: 'Version 3 paper outputs and Phase 1 results are unchanged. This pass explains the 80.88 interaction, repairs informed benchmarks, and separates information from policy quality on development seeds only.',
  oracleDefinitions: {
    structuralPath: 'Declared path customer and recovery parameters before congestion. No queue delay, no future draws.',
    structuralBank: 'Unweighted mean of sibling declared clocks. Queue parameters are also bank-averaged. Siblings receive identical clocks.',
    conditionalPath: 'True expected clocks given current remaining capacity, proposed amount, path identity and post-allocation congestion. No future draws, demand or realised outcomes.',
    conditionalBank: 'Same permissible state and timing mechanism as the conditional path oracle, using the predeclared bank aggregate. Path identity cannot be recovered from clocks.',
    clairvoyantCurrent: 'Current-state clairvoyant benchmark. Sees current congestion before the proposed take, true remaining capacity, and path clocks. It does not recompute delay for the proposed amount and does not see future demand or draws.',
    phase1MeanOracles: 'Preserved Phase 1 declared-mean oracles. They omit queue delay and are not the repaired conditional benchmarks.',
  },
  bankAggregationRule: 'Before any comparison, each bank clock is the unweighted mean of sibling customer hours, recovery hours, queueNormal and queueCongested. Every sibling then receives that same aggregate.',
  crossed: Object.fromEntries(
    CELLS.map((cell) => [
      cell.key,
      {
        aligned: crossed[cell.key]!.aligned,
        opposing: crossed[cell.key]!.opposing,
        opposingMinusAligned: crossedHeadline[cell.key],
      },
    ])
  ),
  capacityRepair: {
    comparedSeedPolicySchedule: capacityCompared,
    mismatches: capacityMismatches,
    nonBinding: capacityMismatches === 0,
  },
  online: Object.fromEntries(SCHEDULES.map((schedule) => [schedule, { learners: online[schedule]!.learners, oracles: online[schedule]!.oracles }])),
  investigation,
  smallInstance,
  matchedHistory: matched,
  elapsedSec: (Date.now() - started) / 1000,
}

writeFileSync(join(outDir, smoke ? 'smoke.json' : 'checkpoint.json'), JSON.stringify(report, null, 2))
writeFileSync(
  join(outDir, smoke ? 'smoke-crossed.json' : 'crossed.json'),
  JSON.stringify(
    Object.fromEntries(
      CELLS.map((cell) => [
        cell.key,
        {
          aligned: { means: crossed[cell.key]!.aligned!.means, I: crossed[cell.key]!.aligned!.I },
          opposing: { means: crossed[cell.key]!.opposing!.means, I: crossed[cell.key]!.opposing!.I },
          opposingMinusAligned: crossedHeadline[cell.key],
        },
      ])
    ),
    null,
    2
  )
)

console.log(
  JSON.stringify(
    {
      smoke,
      crossedHeadline: Object.fromEntries(CELLS.map((cell) => [cell.key, crossedHeadline[cell.key]!.t.mean])),
      capacityMismatches,
      opposingPathLearner: online.opposing!.learners.PR!.onTime,
      opposingConditionalPath: online.opposing!.oracles.CPR!.onTime,
      smallInformationValue: smallInstance.informationValue,
      elapsedSec: report.elapsedSec,
    },
    null,
    2
  )
)
