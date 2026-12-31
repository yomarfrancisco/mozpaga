/**
 * Follow-up: leadership fill-order reconciliation, path-conflict clocks,
 * changing bank conditions, unfinished recovery, and decision-time selection.
 * Regression seeds 1000-1199. Untouched final evaluation set is not used.
 *
 *   pnpm exec tsx scripts/research-recovery-followup.ts
 */
import {
  runEpisode,
  type ClockMode,
  type EpisodeResult,
  type ObservableCycle,
  type SimAction,
  type SimPath,
} from '../functions/src/engine/simulator/corridorSim'
import {
  policyAdaptiveDump,
  policyAdaptiveSequential,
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

function leadershipBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 14, spreadHours: 3 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 6, spreadHours: 1.5 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(70), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, spreadHours: 2.5 },
  ]
}
function scarceBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(20), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 6, spreadHours: 1.5 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(17.5), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 14, spreadHours: 3 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(13.75), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, spreadHours: 2.5 },
  ]
}
function conflictBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 16, typicalCustomerHours: 6, spreadHours: 1.5 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 3 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, typicalCustomerHours: 10, spreadHours: 2.5 },
  ]
}

function leftoverAdaptive(view: ObservableCycle): SimAction {
  const order = [...view.belief.paths]
    .sort((a, b) => b.meanCapacity - a.meanCapacity || a.pathId.localeCompare(b.pathId))
    .map((path) => path.pathId)
  const budgets: Record<string, number> = {}
  let left = Math.max(0, view.demand)
  for (const pathId of order) {
    budgets[pathId] = Math.max(0, Math.min(left, view.freeZar))
    left -= budgets[pathId]!
  }
  return { replenish: [], reserve: {}, budgets, vaultUse: 0 }
}

type Policy = {
  name: string
  routing: 'belief' | 'sequential'
  choose: (view: ObservableCycle) => SimAction
  residualMode?: 'last' | 'symmetric'
  recoveryAware?: boolean
  sequentialOrder?: string[]
}

const conflictPolicies: Policy[] = [
  { name: 'adaptive dump', routing: 'sequential', choose: policyAdaptiveDump },
  { name: 'speed-aware', routing: 'sequential', choose: policySpeedAwareAdaptive },
  { name: 'recovery sequential', routing: 'sequential', choose: policyRecoveryAwareSequential },
  { name: 'Bayesian last-grid', routing: 'belief', choose: policyBayesianUnrestricted },
  { name: 'Bayesian corrected', routing: 'belief', choose: policyBayesianUnrestricted, residualMode: 'symmetric' },
  { name: 'Bayesian corrected + recovery', routing: 'belief', choose: policyBayesianUnrestricted, residualMode: 'symmetric', recoveryAware: true },
  { name: 'MPC', routing: 'belief', choose: policyMpc },
  { name: 'SAC', routing: 'belief', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]

function run(policy: Policy, extra: Partial<Parameters<typeof runEpisode>[0]>, seed: number): EpisodeResult {
  return runEpisode({
    seed,
    startDate: START,
    cycles: 8,
    floatRegime: 'tight',
    paired: true,
    routing: policy.routing,
    residualMode: policy.residualMode,
    recoveryAware: policy.recoveryAware,
    sequentialOrder: policy.sequentialOrder,
    choose: policy.choose,
    ...extra,
  })
}

function share(episodes: EpisodeResult[], pathId: string): number {
  return mean(
    episodes.map((episode) => {
      const total = Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0)
      return total > 0 ? (episode.amountByPath[pathId] || 0) / total : 0
    })
  )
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
    inflight: mean(episodes.map((episode) => mean(episode.unsettled.map((row) => row.inFlightAtDeadline)))),
  }
}

function printTable(title: string, runs: Array<{ policy: Policy; episodes: EpisodeResult[] }>) {
  write(`\n${title}`)
  write('policy | on-time | vs strongest | capital-hours | customer h | recovery h | failed | refunds | idle | outstanding | in-flight | bank-a | bank-b | rail')
  const strongest = runs.reduce((best, row) =>
    mean(row.episodes.map((episode) => episode.settledOnTime)) > mean(best.episodes.map((episode) => episode.settledOnTime)) ? row : best
  )
  for (const row of runs) {
    const diag = diagnostics(row.episodes)
    const vs = row.episodes.map((episode, index) => episode.settledOnTime - strongest.episodes[index]!.settledOnTime)
    write(
      `${row.policy.name} | ${interval(diag.onTime)} | ${interval(vs)} | ${diag.capitalHours.toFixed(1)} | ${diag.customer.toFixed(2)} | ${diag.recovery.toFixed(2)} | ${diag.failed.toFixed(2)} | ${diag.refunds.toFixed(2)} | ${diag.idle.toFixed(2)} | ${diag.outstanding.toFixed(2)} | ${diag.inflight.toFixed(2)} | ${share(row.episodes, 'bank-a').toFixed(3)} | ${share(row.episodes, 'bank-b').toFixed(3)} | ${share(row.episodes, 'rail').toFixed(3)}`
    )
  }
}

write('Leadership fill-order reconciliation')
const leadershipCases: Array<{ name: string; policy: Policy }> = [
  { name: 'diagnosis leftover + paths order', policy: { name: 'old', routing: 'sequential', choose: leftoverAdaptive, sequentialOrder: ['bank-a', 'bank-b', 'rail'] } },
  { name: 'ranking-faithful dump', policy: { name: 'dump', routing: 'sequential', choose: policyAdaptiveDump } },
  { name: 'current split', policy: { name: 'split', routing: 'sequential', choose: policyAdaptiveSequential } },
  { name: 'speed-aware', policy: { name: 'speed', routing: 'sequential', choose: policySpeedAwareAdaptive } },
]
for (const row of leadershipCases) {
  const episodes = SEEDS.map((seed) => run(row.policy, { paths: leadershipBanks() }, seed))
  write(
    `${row.name} | ${interval(episodes.map((episode) => episode.settledOnTime))} | bank-b ${share(episodes, 'bank-b').toFixed(3)} | rail ${share(episodes, 'rail').toFixed(3)} | bank-a ${share(episodes, 'bank-a').toFixed(3)}`
  )
}

const conflictRuns = conflictPolicies.map((policy) => {
  process.stderr.write(`path conflict | ${policy.name}\n`)
  return {
    policy,
    episodes: SEEDS.map((seed) => run(policy, { paths: conflictBanks(), clockMode: 'independent' as ClockMode }, seed)),
  }
})
printTable('Path conflict: Bank A pays customer fast and recovers slowly; Bank B the reverse', conflictRuns)

const squeezeRuns = conflictPolicies.map((policy) => {
  process.stderr.write(`squeeze independent | ${policy.name}\n`)
  return {
    policy,
    episodes: SEEDS.map((seed) => run(policy, { forceRegime: 2, clockMode: 'independent' as ClockMode }, seed)),
  }
})
printTable('Forced squeeze with independent clocks', squeezeRuns)

write('\nDecision-time identification')
type Scenario = { name: string; extra: Partial<Parameters<typeof runEpisode>[0]> }
const scenarios: Scenario[] = [
  { name: 'scarce abundant', extra: {} },
  { name: 'leadership', extra: { paths: leadershipBanks() } },
  { name: 'scarce banks', extra: { paths: scarceBanks() } },
  { name: 'varied delivery', extra: { deliveryHours: 'varied' } },
  { name: 'path conflict', extra: { paths: conflictBanks(), clockMode: 'independent' } },
  { name: 'squeeze independent', extra: { forceRegime: 2, clockMode: 'independent' } },
]
const selectorPolicies: Record<string, Policy> = {
  dump: { name: 'adaptive dump', routing: 'sequential', choose: policyAdaptiveDump },
  speed: { name: 'speed-aware', routing: 'sequential', choose: policySpeedAwareAdaptive },
  recovery: { name: 'recovery sequential', routing: 'sequential', choose: policyRecoveryAwareSequential },
  mpc: { name: 'MPC', routing: 'belief', choose: policyMpc },
  bayes: { name: 'Bayesian corrected', routing: 'belief', choose: policyBayesianUnrestricted, residualMode: 'symmetric' },
}

function pickFromView(view: ObservableCycle, afterLearning: boolean): string {
  const caps = view.belief.paths.map((path) => path.meanCapacity)
  const maxCap = Math.max(...caps)
  const bankA = view.belief.paths.find((path) => path.pathId === 'bank-a')?.meanCapacity || 0
  const bankB = view.belief.paths.find((path) => path.pathId === 'bank-b')?.meanCapacity || 0
  if (maxCap < 30) return 'mpc'
  const customerA = view.speedBeliefs?.find((row) => row.pathId === 'bank-a')?.meanHours ?? 12
  const recoveryA = view.recoveryBeliefs?.find((row) => row.pathId === 'bank-a')?.meanHours ?? 12
  const recoveryB = view.recoveryBeliefs?.find((row) => row.pathId === 'bank-b')?.meanHours ?? 12
  if (afterLearning && recoveryA > customerA + 3 && recoveryB + 3 < recoveryA) return 'recovery'
  if (bankB > bankA + 5) return 'speed'
  if (view.freeZar + 1e-9 < view.demand) return 'dump'
  return 'bayes'
}

const scored: Record<string, Record<string, EpisodeResult[]>> = {}
for (const scenario of scenarios) {
  scored[scenario.name] = {}
  for (const [key, policy] of Object.entries(selectorPolicies)) {
    process.stderr.write(`selector ${scenario.name} | ${policy.name}\n`)
    scored[scenario.name]![key] = SEEDS.map((seed) => run(policy, scenario.extra, seed))
  }
}

const fixedMeans = Object.keys(selectorPolicies).map((key) => ({
  key,
  mean: mean(scenarios.flatMap((scenario) => scored[scenario.name]![key]!.map((episode) => episode.settledOnTime))),
}))
const bestFixed = fixedMeans.reduce((best, row) => (row.mean > best.mean ? row : best))
write(`best fixed ${selectorPolicies[bestFixed.key]!.name} ${bestFixed.mean.toFixed(2)}`)

let hindsight = 0
for (const scenario of scenarios) {
  const winner = Object.keys(selectorPolicies)
    .map((key) => ({
      key,
      mean: mean(scored[scenario.name]![key]!.map((episode) => episode.settledOnTime)),
    }))
    .reduce((best, row) => (row.mean > best.mean ? row : best))
  hindsight += winner.mean
  write(`hindsight ${scenario.name} ${selectorPolicies[winner.key]!.name} ${winner.mean.toFixed(2)}`)
}
hindsight /= scenarios.length
write(`hindsight mean ${hindsight.toFixed(2)} gain ${(hindsight - bestFixed.mean).toFixed(2)}`)

for (const afterLearning of [false, true]) {
  let selected = 0
  const picks: Record<string, number> = {}
  for (let i = 0; i < SEEDS.length; i++) {
    for (const scenario of scenarios) {
      let chosen = 'dump'
      let decided = false
      run(selectorPolicies.dump!, {
        ...scenario.extra,
        onCycle: (view) => {
          if (!view.bankingDay || !(view.demand > 0) || decided) return
          if (!afterLearning) {
            chosen = pickFromView(view, false)
            decided = true
          } else if (view.cycle >= 2) {
            chosen = pickFromView(view, true)
            decided = true
          }
        },
      }, SEEDS[i]!)
      picks[chosen] = (picks[chosen] || 0) + 1
      selected += scored[scenario.name]![chosen]![i]!.settledOnTime
    }
  }
  selected /= SEEDS.length * scenarios.length
  write(`${afterLearning ? 'after two cycles' : 'first banking day'} rule mean ${selected.toFixed(2)} picks ${JSON.stringify(picks)}`)
}
write(`best fixed mean ${bestFixed.mean.toFixed(2)}`)
