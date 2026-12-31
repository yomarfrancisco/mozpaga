/**
 * Allocation and capital-control research.
 * Regression seeds 1000-1199. Paired exogenous draws.
 * Oracle results are a theoretical upper benchmark, not a deployable policy.
 *
 *   pnpm exec tsx scripts/research-allocation.ts
 */
import {
  defaultAccounts,
  defaultPaths,
  runEpisode,
  type FloatRegime,
  type SimPath,
} from '../functions/src/engine/simulator/corridorSim'
import {
  policyAdaptiveSequential,
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policyOracle,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'

const SEEDS = Array.from({ length: 200 }, (_, index) => 1000 + index)
const START = '2026-12-13'
const CYCLES = 8

type Choose = Parameters<typeof runEpisode>[0]['choose']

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

function scarceBanks(): SimPath[] {
  return defaultPaths().map((path) => ({ ...path, mu: path.mu - Math.log(4) }))
}

function fragmentedBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(16), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 6, spreadHours: 1.5 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(14), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 14, spreadHours: 3 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(12), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, spreadHours: 2.5 },
    { id: 'bank-c', groupId: 'bank-c', accountId: 'zar', capGroup: null, mu: Math.log(12), rho: 0.82, sigma: 0.06, zeta: [0, -0.08, -0.16], typicalHours: 8, spreadHours: 2 },
  ]
}

function leadershipBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 14, spreadHours: 3 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 6, spreadHours: 1.5 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(70), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, spreadHours: 2.5 },
  ]
}

type Scenario = {
  name: string
  label: string
  floatRegime?: FloatRegime
  paths?: SimPath[]
  forceRegime?: number
  deliveryHours?: number | 'varied'
}

const scenarios: Scenario[] = [
  { name: 'scarce-float abundant-banks', label: 'assumption: current scarce working capital, default bank priors', floatRegime: 'tight' },
  { name: 'abundant-float abundant-banks', label: 'assumption: plenty working capital, default bank priors', floatRegime: 'plenty' },
  { name: 'scarce-float scarce-banks', label: 'synthetic stress: bank capacities divided by 4', floatRegime: 'tight', paths: scarceBanks() },
  { name: 'abundant-float scarce-banks', label: 'synthetic stress: plenty float, bank capacities divided by 4', floatRegime: 'plenty', paths: scarceBanks() },
  { name: 'fragmented liquidity', label: 'synthetic stress: no path can usually take the full daily demand alone', floatRegime: 'tight', paths: fragmentedBanks() },
  { name: 'correlated contraction', label: 'synthetic stress: forced squeeze regime', floatRegime: 'tight', forceRegime: 2 },
  { name: 'shifted leadership', label: 'synthetic stress: Bank B becomes largest and fastest', floatRegime: 'tight', paths: leadershipBanks() },
  { name: 'varied delivery', label: 'synthetic stress: delivery hours drawn independently of bank identity', floatRegime: 'tight', deliveryHours: 'varied' },
]

const policies: Array<{ name: string; routing: 'belief' | 'sequential'; choose: Choose; oracle?: boolean }> = [
  { name: 'adaptive capacity', routing: 'sequential', choose: policyAdaptiveSequential },
  { name: 'speed-aware adaptive', routing: 'sequential', choose: policySpeedAwareAdaptive },
  { name: 'Bayesian multipath', routing: 'belief', choose: policyBayesianUnrestricted },
  { name: 'heuristic B', routing: 'belief', choose: policyB },
  { name: 'MPC', routing: 'belief', choose: policyMpc },
  { name: 'SAC', routing: 'belief', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
  { name: 'oracle', routing: 'sequential', choose: policyOracle, oracle: true },
]

function run(policy: (typeof policies)[number], scenario: Scenario, seed: number) {
  return runEpisode({
    seed,
    startDate: START,
    cycles: CYCLES,
    floatRegime: scenario.floatRegime,
    paths: scenario.paths,
    forceRegime: scenario.forceRegime,
    deliveryHours: scenario.deliveryHours,
    paired: true,
    routing: policy.routing,
    exposeOracle: policy.oracle === true,
    choose: policy.choose,
  })
}

function write(line: string) {
  process.stdout.write(line.endsWith('\n') ? line : `${line}\n`)
}

write(
  [
    'Grounding',
    'Observed production characteristics used only as context: banks supply executable liquidity; proprietary float supports concurrent settlement; the customer deadline is 18 hours; reported commercial operations settled a large volume on a small working float.',
    'Simulator path capacities, hours and the scenarios below are experimental constructions. Synthetic stress is labelled.',
    `Working-capital openings: tight ${JSON.stringify(defaultAccounts('tight').map((row) => [row.id, row.opening]))}; plenty ${JSON.stringify(defaultAccounts('plenty').map((row) => [row.id, row.opening]))}`,
    '',
  ].join('\n')
)

for (const scenario of scenarios) {
  process.stdout.write(`\n${scenario.name}\n${scenario.label}\n`)
  const runs = policies.map((policy) => {
    process.stderr.write(`${scenario.name} | ${policy.name}\n`)
    return {
      policy,
      episodes: SEEDS.map((seed) => run(policy, scenario, seed)),
    }
  })
  const deployable = runs.filter((row) => row.policy.name !== 'oracle')
  const strongest = deployable.reduce((best, row) =>
    mean(row.episodes.map((episode) => episode.settledOnTime)) > mean(best.episodes.map((episode) => episode.settledOnTime))
      ? row
      : best
  )
  write('policy | on-time | vs strongest deployable | capital-hours | hours/settled | reuse | remain-cap | unused-free | in-flight | slow-path share | failed | refunds')
  for (const row of runs) {
    const onTime = row.episodes.map((episode) => episode.settledOnTime)
    const vs = row.episodes.map((episode, index) => episode.settledOnTime - strongest.episodes[index]!.settledOnTime)
    const slowShare = mean(
      row.episodes.map((episode) => {
        const total = Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0)
        const slow = Object.entries(episode.amountByPath)
          .filter(([pathId]) => pathId !== 'bank-a')
          .reduce((sum, [, amount]) => sum + amount, 0)
        return total > 0 ? slow / total : 0
      })
    )
    const remainCap = mean(row.episodes.map((episode) => mean(episode.unsettled.map((item) => item.remainingCapacityAtDeadline))))
    const unusedFree = mean(row.episodes.map((episode) => mean(episode.unsettled.map((item) => item.unusedFreeAtDeadline))))
    const inFlight = mean(row.episodes.map((episode) => mean(episode.unsettled.map((item) => item.inFlightAtDeadline))))
    const hoursPerSettled = mean(
      row.episodes.map((episode) => (episode.settledOnTime > 0 ? episode.capitalHours / episode.settledOnTime : 0))
    )
    write(
      `${row.policy.name} | ${interval(onTime)} | ${row.policy.name === 'oracle' ? 'oracle' : interval(vs)} | ${mean(row.episodes.map((episode) => episode.capitalHours)).toFixed(1)} | ${hoursPerSettled.toFixed(2)} | ${mean(row.episodes.map((episode) => episode.sameDayReuse)).toFixed(2)} | ${remainCap.toFixed(1)} | ${unusedFree.toFixed(2)} | ${inFlight.toFixed(2)} | ${(slowShare * 100).toFixed(1)}% | ${mean(row.episodes.map((episode) => episode.failedAttempts)).toFixed(2)} | ${mean(row.episodes.map((episode) => episode.refunds)).toFixed(2)}`
    )
  }
}
