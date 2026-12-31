/**
 * Recovery-clock, corrected-allocator and policy-selection research.
 * Regression seeds 1000-1199. Untouched final evaluation set is not used.
 *
 *   pnpm exec tsx scripts/research-recovery-clocks.ts
 */
import {
  defaultPaths,
  runEpisode,
  type ClockMode,
  type EpisodeResult,
  type FloatRegime,
  type SimPath,
} from '../functions/src/engine/simulator/corridorSim'
import {
  policyAdaptiveDump,
  policyAdaptiveSequential,
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policyRecoveryAwareSequential,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'

const SEEDS = Array.from({ length: 200 }, (_, index) => 1000 + index)
const START = '2026-12-13'

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}
function sd(values: number[]): number {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length))
}
function interval(values: number[]): string {
  const m = mean(values)
  const half = 1.96 * (sd(values) / Math.sqrt(Math.max(1, values.length)))
  return `${m.toFixed(2)} [${(m - half).toFixed(2)}, ${(m + half).toFixed(2)}]`
}
function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function scarceBanks(): SimPath[] {
  return defaultPaths().map((path) => ({ ...path, mu: path.mu - Math.log(4) }))
}
function leadershipBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 14, spreadHours: 3 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 6, spreadHours: 1.5 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(70), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, spreadHours: 2.5 },
  ]
}

type Policy = {
  name: string
  routing: 'belief' | 'sequential'
  choose: Parameters<typeof runEpisode>[0]['choose']
  residualMode?: 'last' | 'symmetric'
  recoveryAware?: boolean
  speedUse?: 'none' | 'router'
}

const policies: Policy[] = [
  { name: 'adaptive dump', routing: 'sequential', choose: policyAdaptiveDump },
  { name: 'adaptive split', routing: 'sequential', choose: policyAdaptiveSequential },
  { name: 'speed-aware', routing: 'sequential', choose: policySpeedAwareAdaptive },
  { name: 'recovery sequential', routing: 'sequential', choose: policyRecoveryAwareSequential },
  { name: 'Bayesian last-grid', routing: 'belief', choose: policyBayesianUnrestricted },
  { name: 'Bayesian corrected', routing: 'belief', choose: policyBayesianUnrestricted, residualMode: 'symmetric' },
  { name: 'Bayesian corrected + recovery', routing: 'belief', choose: policyBayesianUnrestricted, residualMode: 'symmetric', recoveryAware: true },
  { name: 'Bayesian corrected + 80% gate', routing: 'belief', choose: policyBayesianUnrestricted, residualMode: 'symmetric', speedUse: 'router' },
  { name: 'heuristic B', routing: 'belief', choose: policyB },
  { name: 'MPC', routing: 'belief', choose: policyMpc },
  { name: 'SAC', routing: 'belief', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]

type Scenario = {
  name: string
  floatRegime?: FloatRegime
  paths?: SimPath[]
  forceRegime?: number
  deliveryHours?: 'varied'
  clockMode?: ClockMode
}

const scenarios: Scenario[] = [
  { name: 'scarce abundant' },
  { name: 'leadership', paths: leadershipBanks() },
  { name: 'scarce banks', paths: scarceBanks() },
  { name: 'varied delivery', deliveryHours: 'varied' },
  { name: 'fast customer slow recovery', clockMode: 'fast-customer-slow-recovery' },
  { name: 'slow customer fast recovery', clockMode: 'slow-customer-fast-recovery' },
  { name: 'independent clocks', clockMode: 'independent' },
]

function run(policy: Policy, scenario: Scenario, seed: number): EpisodeResult {
  return runEpisode({
    seed,
    startDate: START,
    cycles: 8,
    floatRegime: scenario.floatRegime || 'tight',
    paths: scenario.paths,
    forceRegime: scenario.forceRegime,
    deliveryHours: scenario.deliveryHours,
    clockMode: scenario.clockMode,
    paired: true,
    routing: policy.routing,
    residualMode: policy.residualMode,
    recoveryAware: policy.recoveryAware,
    speedUse: policy.speedUse,
    choose: policy.choose,
  })
}

function diagnostics(episodes: EpisodeResult[]) {
  const sent = episodes.map((episode) => Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0))
  return {
    onTime: episodes.map((episode) => episode.settledOnTime),
    capitalHours: mean(episodes.map((episode) => episode.capitalHours)),
    customer: mean(episodes.map((episode, index) => (sent[index]! > 0 ? episode.customerHours / sent[index]! : 0))),
    recovery: mean(episodes.map((episode, index) => (sent[index]! > 0 ? episode.recoveryHours / sent[index]! : 0))),
    failed: mean(episodes.map((episode) => episode.failedAttempts)),
    refunds: mean(episodes.map((episode) => episode.refunds)),
    idle: mean(episodes.map((episode) => mean(episode.unsettled.map((row) => row.unusedFreeAtDeadline)))),
    outstanding: mean(episodes.map((episode) => mean(episode.unsettled.map((row) => row.unsettled)))),
  }
}

const table: Record<string, Record<string, EpisodeResult[]>> = {}

write('Leadership reconciliation')
for (const name of ['adaptive dump', 'adaptive split', 'speed-aware', 'SAC']) {
  const policy = policies.find((row) => row.name === name)!
  const episodes = SEEDS.map((seed) => run(policy, scenarios[1]!, seed))
  write(`${name} | ${interval(episodes.map((episode) => episode.settledOnTime))}`)
}

for (const scenario of scenarios) {
  write(`\n${scenario.name}`)
  write('policy | on-time | vs strongest | capital-hours | customer h | recovery h | failed | refunds | idle | outstanding')
  table[scenario.name] = {}
  const runs = policies.map((policy) => {
    process.stderr.write(`${scenario.name} | ${policy.name}\n`)
    const episodes = SEEDS.map((seed) => run(policy, scenario, seed))
    table[scenario.name]![policy.name] = episodes
    return { policy, episodes, diag: diagnostics(episodes) }
  })
  const strongest = runs.reduce((best, row) => (mean(row.diag.onTime) > mean(best.diag.onTime) ? row : best))
  for (const row of runs) {
    const vs = row.episodes.map((episode, index) => episode.settledOnTime - strongest.episodes[index]!.settledOnTime)
    write(
      `${row.policy.name} | ${interval(row.diag.onTime)} | ${interval(vs)} | ${row.diag.capitalHours.toFixed(1)} | ${row.diag.customer.toFixed(2)} | ${row.diag.recovery.toFixed(2)} | ${row.diag.failed.toFixed(2)} | ${row.diag.refunds.toFixed(2)} | ${row.diag.idle.toFixed(2)} | ${row.diag.outstanding.toFixed(2)}`
    )
  }
}

write('\nPolicy selection')
const fixedScores = policies.map((policy) => ({
  name: policy.name,
  mean: mean(scenarios.flatMap((scenario) => table[scenario.name]![policy.name]!.map((episode) => episode.settledOnTime))),
}))
const bestFixed = fixedScores.reduce((best, row) => (row.mean > best.mean ? row : best))
write(`best fixed ${bestFixed.name} ${bestFixed.mean.toFixed(2)}`)
let hindsight = 0
let identifiable = 0
for (const scenario of scenarios) {
  const winner = policies
    .map((policy) => ({
      name: policy.name,
      mean: mean(table[scenario.name]![policy.name]!.map((episode) => episode.settledOnTime)),
    }))
    .reduce((best, row) => (row.mean > best.mean ? row : best))
  hindsight += winner.mean
  write(`hindsight ${scenario.name} ${winner.name} ${winner.mean.toFixed(2)}`)
}
hindsight /= scenarios.length
write(`hindsight mean ${hindsight.toFixed(2)} gain ${(hindsight - bestFixed.mean).toFixed(2)}`)

for (let i = 0; i < SEEDS.length; i++) {
  for (const scenario of scenarios) {
    const first = table[scenario.name]![policies[0]!.name]![i]!
    const floatScarce = mean(first.unsettled.map((row) => row.freeAtDecision)) < 40
    const pick = floatScarce ? 'adaptive dump' : 'heuristic B'
    identifiable += table[scenario.name]![pick]![i]!.settledOnTime
  }
}
identifiable /= SEEDS.length * scenarios.length
write(`decision-time rule mean ${identifiable.toFixed(2)}`)
write(`best fixed mean ${bestFixed.mean.toFixed(2)}`)
