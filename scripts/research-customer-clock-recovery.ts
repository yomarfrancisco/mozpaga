/**
 * Customer clock, replenishment, deadline-aware recovery, stochastic banks,
 * refined frontier, and reliability methodology. Development seeds 1000-1039 only.
 *
 *   pnpm exec tsx scripts/research-customer-clock-recovery.ts
 */
import {
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import {
  runValidatedEpisode,
  type BankCondition,
  type DeadlineMode,
  type PolicyFn,
  type RecoveryMode,
} from '../functions/src/engine/simulator/validatedDemand'
import {
  bootstrapInterval,
  episodeFailureBound,
  formatInterval,
  mean,
  pairedEquivalence,
  pairedInterval,
  pairedNonInferiority,
  wilsonInterval,
} from '../functions/src/engine/simulator/researchStats'
import type { SimAction } from '../functions/src/engine/simulator/corridorSim'
import type { ObservableCycle } from '../functions/src/engine/simulator/corridorSim'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const sac = policyC(LIVE_SAC_WEIGHTS, () => 0.3)

type NamedPolicy = {
  name: string
  choose: PolicyFn
  recoveryAware?: boolean
  recoveryMode?: RecoveryMode
}

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function withReplenish(choose: PolicyFn, replenish: (view: ObservableCycle) => SimAction['replenish']): PolicyFn {
  return (view) => ({ ...choose(view), replenish: replenish(view) })
}

const neverReplenish = (choose: PolicyFn) => withReplenish(choose, () => [])
const immediateReplenish = (choose: PolicyFn) =>
  withReplenish(choose, (view) => {
    const hold = view.books.assets.filter((asset) => asset.accountId === 'zar-hold').reduce((sum, asset) => sum + asset.amount, 0)
    return hold > 0 ? [{ from: 'zar-hold', to: 'zar', amount: hold }] : []
  })
const shortfallReplenish = (choose: PolicyFn) =>
  withReplenish(choose, (view) => {
    const shortfall = Math.max(0, view.demand - view.freeZar)
    return shortfall > 0 ? [{ from: 'zar-hold', to: 'zar', amount: Math.min(20, shortfall) }] : []
  })
const thresholdReplenish = (choose: PolicyFn) =>
  withReplenish(choose, (view) => (view.freeZar < 25 ? [{ from: 'zar-hold', to: 'zar', amount: 15 }] : []))

function run(policy: NamedPolicy, extra: Record<string, unknown> = {}) {
  return SEEDS.map((seed) =>
    runValidatedEpisode({
      seed,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'commitment-safe',
      choose: policy.choose,
      recoveryAware: policy.recoveryAware,
      recoveryMode: policy.recoveryMode,
      deadlineMode: 'rolling-18-instruct',
      openingZar: 30,
      openingHold: 0,
      ...extra,
    })
  )
}

function summarise(name: string, rows: ReturnType<typeof runValidatedEpisode>[]) {
  const invoices = rows.reduce((sum, row) => sum + row.acceptedCount, 0)
  const onTimeInvoices = rows.reduce((sum, row) => sum + Math.round(row.commercialCountReliability * row.acceptedCount), 0)
  const failedEpisodes = rows.filter((row) => row.commercialBreachCount > 0 || row.commercialUnfunded > 1e-9 || row.late > 1e-9).length
  const amount = bootstrapInterval(rows.map((row) => row.commercialAmountReliability))
  const count = wilsonInterval(onTimeInvoices, invoices)
  const episode = episodeFailureBound(failedEpisodes, rows.length)
  write(
    [
      name,
      formatInterval(pairedInterval(rows.map((row) => row.accepted))),
      formatInterval(pairedInterval(rows.map((row) => row.commercialOnTime))),
      formatInterval(amount, 3),
      `${count.p.toFixed(3)} [${count.lo.toFixed(3)}, ${count.hi.toFixed(3)}] n=${invoices}`,
      formatInterval(pairedInterval(rows.map((row) => row.commercialUnfunded)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.late)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.outstanding)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.refused)), 2),
      String(rows.reduce((sum, row) => sum + row.commercialBreachCount, 0)),
      `${failedEpisodes}/${rows.length}`,
      episode.upper.toFixed(3),
      formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
    ].join(' | ')
  )
}

const recovery: NamedPolicy = { name: 'recovery-aware Bayesian', choose: policyBayesianUnrestricted, recoveryAware: true, recoveryMode: 'current' }
const deadlineAware: NamedPolicy = { name: 'deadline-aware recovery', choose: policyBayesianUnrestricted, recoveryMode: 'deadline-aware' }
const usefulRecovery: NamedPolicy = { name: 'useful-recovery Bayesian', choose: policyBayesianUnrestricted, recoveryMode: 'useful-recovery' }
const mpc: NamedPolicy = { name: 'MPC', choose: policyMpc }
const sacPolicy: NamedPolicy = { name: 'SAC', choose: sac }
const speed: NamedPolicy = { name: 'speed-aware sequential', choose: policySpeedAwareAdaptive }
const heuristicB: NamedPolicy = { name: 'heuristic B', choose: policyB }

write('Customer clock, replenishment, recovery, stochastic banks. Seeds 1000-1039. Evaluation set closed.')
write('commercial metrics count accepted-unfunded past deadline as reliability failures.')

write('\n1. Customer clocks at zar 30 hold 0')
write('clock | policy | accepted | commercial on-time | amount rel | count Wilson | unfunded | late | outstanding | refused | breaches | failed episodes | episode fail upper | capital-h')
for (const clock of [
  { name: 'instruction', extra: { deadlineMode: 'rolling-18-instruct' as DeadlineMode } },
  { name: 'acceptance', extra: { deadlineMode: 'rolling-18-accept' as DeadlineMode } },
  { name: 'presentation', extra: { deadlineMode: 'rolling-18-present' as DeadlineMode } },
  { name: 'instruction instruct+2', extra: { deadlineMode: 'rolling-18-instruct' as DeadlineMode, instructDelayHours: 2 } },
  { name: 'acceptance instruct+2', extra: { deadlineMode: 'rolling-18-accept' as DeadlineMode, instructDelayHours: 2 } },
  { name: 'presentation accept+2 instruct+2', extra: { deadlineMode: 'rolling-18-present' as DeadlineMode, acceptDelayHours: 2, instructDelayHours: 2 } },
]) {
  for (const policy of [recovery, mpc, sacPolicy, speed]) {
    process.stderr.write(`clock | ${clock.name} | ${policy.name}\n`)
    summarise(`${clock.name} | ${policy.name}`, run(policy, clock.extra))
  }
}

write('\n1b. Decision traces, seed 1000, cycle 2, instruction clock')
for (const delay of [0, 2]) {
  for (const policy of [recovery, sacPolicy]) {
    const row = runValidatedEpisode({
      seed: 1000,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'commitment-safe',
      choose: policy.choose,
      recoveryAware: policy.recoveryAware,
      recoveryMode: policy.recoveryMode,
      deadlineMode: 'rolling-18-instruct',
      openingZar: 30,
      openingHold: 0,
      instructDelayHours: delay,
      trace: true,
      decisionTrace: true,
    })
    write(`trace ${policy.name} delay=${delay} accepted=${row.accepted} commercialOnTime=${row.commercialOnTime}`)
    for (const item of row.decisionTraces.filter((entry) => entry.now >= 48 && entry.now < 56)) {
      write(`  t=${item.now} ${item.invoiceId} amt=${item.amount} ${item.accepted ? 'ACCEPT' : 'REFUSE'} ${item.reason} liquid=${item.liquid.toFixed(2)} open=${item.openNeed.toFixed(2)}`)
    }
    for (const invoice of row.traces.filter((entry) => entry.arriveAt >= 48 && entry.arriveAt < 56 && entry.acceptedAt != null)) {
      write(`  funded ${invoice.id} path=${invoice.pathId} acc=${invoice.acceptedAt} fund=${invoice.fundedAt} paid=${invoice.customerPaidAt} rec=${invoice.recoveredAt} dl=${invoice.deadlineAt}`)
    }
  }
}

write('\n2. Replenishment alternatives')
write('regime | rule | on-time | replenished | mean owned | mean deployable | mean restricted | mean in-flight | reuse deployed | amount rel')
const replenishRules: Array<{ name: string; wrap: (choose: PolicyFn) => PolicyFn }> = [
  { name: 'never', wrap: neverReplenish },
  { name: 'immediate', wrap: immediateReplenish },
  { name: 'shortfall', wrap: shortfallReplenish },
  { name: 'threshold-25', wrap: thresholdReplenish },
  { name: 'native', wrap: (choose) => choose },
]
for (const regime of [
  { name: 'hold-8 zar-22', extra: { openingZar: 22, openingHold: 8 } },
  { name: 'hold-0 zar-30', extra: { openingZar: 30, openingHold: 0 } },
  { name: 'hold unavailable zar-22', extra: { openingZar: 22, openingHold: 0 } },
  { name: 'hold-8 delayed-2 cost-0.004', extra: { openingZar: 22, openingHold: 8, replenishDelayHours: 2, replenishCost: 0.004 } },
]) {
  for (const rule of replenishRules) {
    for (const base of [
      { name: 'Bayesian', choose: policyBayesianUnrestricted },
      { name: 'SAC', choose: sac },
      { name: 'MPC', choose: policyMpc },
    ]) {
      process.stderr.write(`replenish | ${regime.name} | ${rule.name} | ${base.name}\n`)
      const rows = run({ name: base.name, choose: rule.wrap(base.choose) }, regime.extra)
      write(
        [
          regime.name,
          `${base.name} ${rule.name}`,
          formatInterval(pairedInterval(rows.map((row) => row.commercialOnTime))),
          formatInterval(pairedInterval(rows.map((row) => row.replenished)), 2),
          formatInterval(pairedInterval(rows.map((row) => row.meanOwned)), 2),
          formatInterval(pairedInterval(rows.map((row) => row.meanDeployable)), 2),
          formatInterval(pairedInterval(rows.map((row) => row.meanRestricted)), 2),
          formatInterval(pairedInterval(rows.map((row) => row.meanInFlight)), 2),
          formatInterval(pairedInterval(rows.map((row) => row.reuseDeployed)), 2),
          formatInterval(bootstrapInterval(rows.map((row) => row.commercialAmountReliability)), 3),
        ].join(' | ')
      )
    }
  }
}

write('\n3. Customer-deadline-aware recovery')
write('condition | policy | accepted | commercial on-time | amount rel | count Wilson | unfunded | late | outstanding | refused | breaches | failed episodes | episode fail upper | capital-h')
for (const condition of [
  { name: 'instruction no delay', extra: { deadlineMode: 'rolling-18-instruct' as DeadlineMode } },
  { name: 'acceptance no delay', extra: { deadlineMode: 'rolling-18-accept' as DeadlineMode } },
  { name: 'acceptance instruct+2', extra: { deadlineMode: 'rolling-18-accept' as DeadlineMode, instructDelayHours: 2 } },
  { name: 'presentation delay 4', extra: { deadlineMode: 'rolling-18-present' as DeadlineMode, acceptDelayHours: 2, instructDelayHours: 2 } },
]) {
  for (const policy of [recovery, deadlineAware, usefulRecovery, sacPolicy, mpc, speed, heuristicB]) {
    process.stderr.write(`recovery | ${condition.name} | ${policy.name}\n`)
    summarise(`${condition.name} | ${policy.name}`, run(policy, condition.extra))
  }
}

write('\n4. Stochastic and changing bank conditions. Instruction clock unless noted.')
write('condition | policy | accepted | commercial on-time | amount rel | count Wilson | unfunded | late | outstanding | refused | breaches | failed episodes | episode fail upper | capital-h')
const stochastic: Array<{ name: string; extra: Record<string, unknown> }> = [
  { name: 'deterministic baseline', extra: {} },
  { name: 'stochastic clocks', extra: { stochasticClocks: true } },
  { name: 'correlated clocks', extra: { stochasticClocks: true, clockCorrelation: 0.8 } },
  { name: 'random-like delay 2', extra: { instructDelayHours: 2 } },
  { name: 'liquidity contraction cycle 4', extra: { liquidityShockAt: 4, liquidityShockScale: 0.5 } },
  { name: 'leadership shift cycle 4', extra: { leadershipShiftAt: 4 } },
  { name: 'fragmented liquidity', extra: { condition: 'fragmented-liquidity' as BankCondition } },
  { name: 'sparse observations 40%', extra: { observationKeep: 0.4 } },
  { name: 'stochastic + acceptance clock', extra: { stochasticClocks: true, deadlineMode: 'rolling-18-accept' as DeadlineMode } },
]
for (const condition of stochastic) {
  for (const policy of [recovery, deadlineAware, usefulRecovery, sacPolicy, mpc, speed]) {
    process.stderr.write(`stoch | ${condition.name} | ${policy.name}\n`)
    summarise(`${condition.name} | ${policy.name}`, run(policy, condition.extra))
  }
}

write('\n5. Refined capital-throughput frontier. Hold 0. Instruction clock.')
write('capital | policy | commercial on-time | accepted | amount rel | episode fail upper | mean deployable | mean in-flight | reuse deployed | idle liquid-hours')
const GRID = [20, 22, 24, 26, 28, 30, 36, 45, 60, 90]
const frontier: Record<string, Array<{ capital: number; onTime: number; failUpper: number }>> = {}
for (const capital of GRID) {
  for (const policy of [recovery, deadlineAware, usefulRecovery, sacPolicy, mpc, speed]) {
    process.stderr.write(`frontier | ${capital} | ${policy.name}\n`)
    const rows = run(policy, { openingZar: capital, openingHold: 0 })
    const failed = rows.filter((row) => row.commercialBreachCount > 0).length
    const onTime = mean(rows.map((row) => row.commercialOnTime))
    frontier[policy.name] = frontier[policy.name] || []
    frontier[policy.name]!.push({ capital, onTime, failUpper: episodeFailureBound(failed, rows.length).upper })
    write(
      [
        String(capital),
        policy.name,
        formatInterval(pairedInterval(rows.map((row) => row.commercialOnTime))),
        formatInterval(pairedInterval(rows.map((row) => row.accepted))),
        formatInterval(bootstrapInterval(rows.map((row) => row.commercialAmountReliability)), 3),
        episodeFailureBound(failed, rows.length).upper.toFixed(3),
        formatInterval(pairedInterval(rows.map((row) => row.meanDeployable)), 2),
        formatInterval(pairedInterval(rows.map((row) => row.meanInFlight)), 2),
        formatInterval(pairedInterval(rows.map((row) => row.reuseDeployed)), 2),
        formatInterval(pairedInterval(rows.map((row) => row.idleCapital)), 1),
      ].join(' | ')
    )
  }
}

write('\nCapital required for commercial on-time >= 120 with zero failed episodes')
for (const policy of [recovery, deadlineAware, usefulRecovery, sacPolicy, mpc, speed]) {
  const hit = (frontier[policy.name] || []).find((row) => row.onTime >= 120)
  write(`${policy.name} | ${hit ? hit.capital : 'not reached'}`)
}

write('\n6. Reliability comparisons at zar 30, instruction clock')
{
  const recRows = run(recovery)
  const sacRows = run(sacPolicy)
  const mpcRows = run(mpc)
  const deadlineRows = run(deadlineAware)
  const recDiff = recRows.map((row, index) => row.commercialAmountReliability - sacRows[index]!.commercialAmountReliability)
  const mpcDiff = mpcRows.map((row, index) => row.commercialAmountReliability - sacRows[index]!.commercialAmountReliability)
  const deadDiff = deadlineRows.map((row, index) => row.commercialAmountReliability - sacRows[index]!.commercialAmountReliability)
  write(`recovery vs SAC amount-rel ${formatInterval(pairedEquivalence(recDiff, 0.01), 3)} equivalent=${pairedEquivalence(recDiff, 0.01).equivalent} nonInferior=${pairedNonInferiority(recDiff, 0.01).nonInferior}`)
  write(`MPC vs SAC amount-rel ${formatInterval(pairedEquivalence(mpcDiff, 0.01), 3)} equivalent=${pairedEquivalence(mpcDiff, 0.01).equivalent} nonInferior=${pairedNonInferiority(mpcDiff, 0.01).nonInferior}`)
  write(`deadline-aware vs SAC amount-rel ${formatInterval(pairedEquivalence(deadDiff, 0.01), 3)} equivalent=${pairedEquivalence(deadDiff, 0.01).equivalent} nonInferior=${pairedNonInferiority(deadDiff, 0.01).nonInferior}`)
  write(`recovery on-time minus SAC ${formatInterval(pairedInterval(recRows.map((row, index) => row.commercialOnTime - sacRows[index]!.commercialOnTime)))}`)
  write(`deadline-aware on-time minus recovery ${formatInterval(pairedInterval(deadlineRows.map((row, index) => row.commercialOnTime - recRows[index]!.commercialOnTime)))}`)
}

write('\n7. Seed audit inputs')
write('development seeds 1000-1039')
write('previously used 1000-1199 in allocator/recovery scripts')
write('previously used 2000-2019 as unseen check')
write('training-order selection used 2000-2099')
write('proposed untouched evaluation seeds 7000-7099, not opened')
