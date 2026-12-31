/**
 * Paired policy ablation: remainder correction versus path-budget caps.
 * Existing corridor simulator defaults stay unchanged.
 *
 *   pnpm exec tsx scripts/research-policy-ablation.ts
 */
import { runEpisode, type EpisodeResult, type SimPath } from '../functions/src/engine/simulator/corridorSim'
import { policyB, policyBayesianUnrestricted, policyMpc, policyC } from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const FINE_SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const START = '2026-12-13'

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

const policies = [
  { name: 'heuristic B', choose: policyB },
  { name: 'Bayesian', choose: policyBayesianUnrestricted },
  { name: 'MPC', choose: policyMpc },
  { name: 'SAC', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]

function run(
  policy: (typeof policies)[number],
  seed: number,
  extra: { residualMode?: 'last' | 'split' | 'hybrid'; enforcePathBudgets?: boolean; routerGrid?: number }
) {
  return runEpisode({
    seed,
    startDate: START,
    cycles: 8,
    floatRegime: 'tight',
    paired: true,
    routing: 'belief',
    clockMode: 'independent',
    paths: conflictBanks(),
    choose: policy.choose,
    ...extra,
  })
}

function railShare(episodes: EpisodeResult[]) {
  return mean(
    episodes.map((episode) => {
      const total = Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0)
      return total > 0 ? (episode.amountByPath.rail || 0) / total : 0
    })
  )
}

const conditions = [
  { name: 'last, no path-budget caps', residualMode: 'last' as const, enforcePathBudgets: false },
  { name: 'last, path-budget caps', residualMode: 'last' as const, enforcePathBudgets: true },
  { name: 'split, no path-budget caps', residualMode: 'split' as const, enforcePathBudgets: false },
  { name: 'split, path-budget caps', residualMode: 'split' as const, enforcePathBudgets: true },
  { name: 'hybrid, path-budget caps', residualMode: 'hybrid' as const, enforcePathBudgets: true },
]

write('Ablation on paired conflict seeds 1000-1039. Historical last-grid without caps is the first row.')

const stored: Record<string, Record<string, EpisodeResult[]>> = {}
for (const condition of conditions) {
  stored[condition.name] = {}
  write(`\n${condition.name}`)
  write('policy | on-time | vs SAC | rail share | capital-h')
  for (const policy of policies) {
    process.stderr.write(`${condition.name} | ${policy.name}\n`)
    stored[condition.name]![policy.name] = SEEDS.map((seed) => run(policy, seed, condition))
  }
  const sacEpisodes = stored[condition.name]!.SAC!
  for (const policy of policies) {
    const episodes = stored[condition.name]![policy.name]!
    const onTime = episodes.map((episode) => episode.settledOnTime)
    const vs = episodes.map((episode, index) => episode.settledOnTime - sacEpisodes[index]!.settledOnTime)
    write(`${policy.name} | ${interval(onTime)} | ${interval(vs)} | ${railShare(episodes).toFixed(3)} | ${mean(episodes.map((episode) => episode.capitalHours)).toFixed(1)}`)
  }
}

write('\nFine-grid split versus remainder-split and hybrid on the same seeds 1000-1039')
write('policy | split | hybrid | fine split | hybrid-split | hybrid-fine')
for (const policy of policies) {
  process.stderr.write(`fine compare | ${policy.name}\n`)
  const split = stored['split, path-budget caps']![policy.name]!
  const hybrid = stored['hybrid, path-budget caps']![policy.name]!
  const fine = FINE_SEEDS.map((seed) => run(policy, seed, { residualMode: 'split', enforcePathBudgets: true, routerGrid: 1 }))
  write(
    `${policy.name} | ${interval(split.map((episode) => episode.settledOnTime))} | ${interval(hybrid.map((episode) => episode.settledOnTime))} | ${interval(fine.map((episode) => episode.settledOnTime))} | ${interval(hybrid.map((episode, index) => episode.settledOnTime - split[index]!.settledOnTime))} | ${interval(hybrid.map((episode, index) => episode.settledOnTime - fine[index]!.settledOnTime))}`
  )
}

write('\nRemainder correction versus path-budget caps, Bayesian and SAC')
for (const policyName of ['Bayesian', 'SAC']) {
  const lastBare = stored['last, no path-budget caps']![policyName]!
  const lastCaps = stored['last, path-budget caps']![policyName]!
  const splitBare = stored['split, no path-budget caps']![policyName]!
  const splitCaps = stored['split, path-budget caps']![policyName]!
  write(
    `${policyName} caps effect on last ${interval(lastCaps.map((episode, index) => episode.settledOnTime - lastBare[index]!.settledOnTime))} | remainder effect without caps ${interval(splitBare.map((episode, index) => episode.settledOnTime - lastBare[index]!.settledOnTime))} | remainder effect with caps ${interval(splitCaps.map((episode, index) => episode.settledOnTime - lastCaps[index]!.settledOnTime))}`
  )
}
